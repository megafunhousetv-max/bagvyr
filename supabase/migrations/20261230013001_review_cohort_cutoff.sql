create or replace function public.ri_sd_record_market(p_rows jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare v_count integer:=0;
begin
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>500 then raise exception 'Invalid discovery batch'; end if;
 with input as (
  select distinct on (r.contract) r.contract,r.sample_at,r.mc,left(coalesce(r.source,'Unknown'),100) source,
    case when jsonb_typeof(r.features)='array' and jsonb_array_length(r.features)=11 then r.features else null end features
  from jsonb_to_recordset(p_rows) r(contract text,sample_at timestamptz,mc numeric,source text,features jsonb)
  where r.contract ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' and r.mc>=0 and r.mc<100000000000 and r.sample_at between now()-interval '10 minutes' and now()+interval '1 minute'
  order by r.contract,r.sample_at desc
 )
 insert into public.ri_sd_observations(contract,cohort_day,first_at,first_mc,first_source,last_at,last_mc,high_mc,low_mc,entry_at,entry_mc,entry_features)
 select contract,((sample_at at time zone 'Europe/Bratislava')+interval '1 hour')::date,sample_at,mc,source,sample_at,mc,mc,mc,
 case when features is not null then sample_at end,case when features is not null then mc end,features
 from input where mc between 10000 and 25000
 on conflict(contract,cohort_day) do nothing;
 get diagnostics v_count=row_count;
 with input as (
  select distinct on (r.contract) r.contract,r.sample_at,r.mc,
  case when jsonb_typeof(r.features)='array' and jsonb_array_length(r.features)=11 then r.features else null end features
  from jsonb_to_recordset(p_rows) r(contract text,sample_at timestamptz,mc numeric,source text,features jsonb)
  where r.contract ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' and r.mc>=0 and r.mc<100000000000 and r.sample_at between now()-interval '10 minutes' and now()+interval '1 minute'
  order by r.contract,r.sample_at desc
 )
 update public.ri_sd_observations o set
 last_at=greatest(o.last_at,i.sample_at),
 last_mc=case when i.sample_at>o.last_at then i.mc else o.last_mc end,
 high_mc=case when o.cohort_day=((i.sample_at at time zone 'Europe/Bratislava')+interval '1 hour')::date then greatest(o.high_mc,i.mc) else o.high_mc end,
 low_mc=case when o.cohort_day=((i.sample_at at time zone 'Europe/Bratislava')+interval '1 hour')::date then least(o.low_mc,i.mc) else o.low_mc end,
 samples=o.samples+case when i.sample_at>o.last_at then 1 else 0 end,
 entry_at=case when o.entry_at is null and o.cohort_day=((i.sample_at at time zone 'Europe/Bratislava')+interval '1 hour')::date and i.mc between 10000 and 25000 and i.features is not null then i.sample_at else o.entry_at end,
 entry_mc=case when o.entry_at is null and o.cohort_day=((i.sample_at at time zone 'Europe/Bratislava')+interval '1 hour')::date and i.mc between 10000 and 25000 and i.features is not null then i.mc else o.entry_mc end,
 entry_features=case when o.entry_at is null and o.cohort_day=((i.sample_at at time zone 'Europe/Bratislava')+interval '1 hour')::date and i.mc between 10000 and 25000 and i.features is not null then i.features else o.entry_features end,
 horizon_at=case when o.horizon_at is null and i.sample_at between o.entry_at+interval '24 hours' and o.entry_at+interval '26 hours' then i.sample_at else o.horizon_at end,
 horizon_mc=case when o.horizon_at is null and i.sample_at between o.entry_at+interval '24 hours' and o.entry_at+interval '26 hours' then i.mc else o.horizon_mc end
 from input i where o.contract=i.contract and o.cohort_day between (((now() at time zone 'Europe/Bratislava')+interval '1 hour')::date-2) and ((now() at time zone 'Europe/Bratislava')+interval '1 hour')::date
 and (i.sample_at>o.last_at or (o.entry_at is null and i.features is not null and i.mc between 10000 and 25000 and o.cohort_day=((i.sample_at at time zone 'Europe/Bratislava')+interval '1 hour')::date));
 return v_count;
end $$;
revoke all on function public.ri_sd_record_market(jsonb) from public,anon,authenticated;
grant execute on function public.ri_sd_record_market(jsonb) to service_role;
create or replace function public.ri_sd_daily_summary(p_day date) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'day',p_day,'observed',count(*),'reviewed',count(*) filter(where reviewed_at is not null),
 'measured',count(*) filter(where review_status='measured'),'unavailable',count(*) filter(where review_status='unavailable'),
 'up',count(*) filter(where review_status='measured' and review_mc>first_mc),
 'down',count(*) filter(where review_status='measured' and review_mc<first_mc),
 'flat',count(*) filter(where review_status='measured' and review_mc=first_mc),
 'ever_up',count(*) filter(where high_mc>first_mc),'ever_up_20',count(*) filter(where high_mc>=first_mc*1.2),
 'median_peak_gain_pct',round((percentile_cont(.5) within group(order by ((high_mc/first_mc-1)*100)::double precision))::numeric,2),
 'median_change_pct',round((percentile_cont(.5) within group(order by ((review_mc/first_mc-1)*100)::double precision) filter(where review_status='measured'))::numeric,2),
 'features_ready',count(*) filter(where entry_features is not null),
 'horizon_ready',count(*) filter(where horizon_mc is not null)
 ) from public.ri_sd_observations where cohort_day=p_day;
$$;
revoke all on function public.ri_sd_daily_summary(date) from public,anon,authenticated;
grant execute on function public.ri_sd_daily_summary(date) to service_role;
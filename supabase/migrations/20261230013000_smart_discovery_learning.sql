create table public.ri_sd_observations (
 contract text not null check(contract ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
 cohort_day date not null,
 first_at timestamptz not null,
 first_mc numeric not null check(first_mc between 10000 and 25000),
 first_source text not null,
 last_at timestamptz not null,
 last_mc numeric not null check(last_mc>=0),
 high_mc numeric not null check(high_mc>=0),
 low_mc numeric not null check(low_mc>=0),
 samples integer not null default 1 check(samples>0),
 entry_at timestamptz,
 entry_mc numeric check(entry_mc between 10000 and 25000),
 entry_features jsonb,
 horizon_at timestamptz,
 horizon_mc numeric check(horizon_mc>=0),
 reviewed_at timestamptz,
 review_mc numeric check(review_mc>=0),
 review_status text check(review_status in ('measured','unavailable')),
 review_source text,
 primary key(contract,cohort_day),
 check((entry_at is null and entry_mc is null and entry_features is null) or (entry_at is not null and entry_mc is not null and jsonb_typeof(entry_features)='array')),
 check((horizon_at is null and horizon_mc is null) or (horizon_at is not null and horizon_mc is not null)),
 check((reviewed_at is null and review_status is null and review_mc is null) or (reviewed_at is not null and review_status='unavailable' and review_mc is null) or (reviewed_at is not null and review_status='measured' and review_mc is not null))
);
create index ri_sd_obs_day_review on public.ri_sd_observations(cohort_day,reviewed_at,first_at);
create index ri_sd_obs_entry_horizon on public.ri_sd_observations(entry_at) where horizon_mc is not null;
alter table public.ri_sd_observations enable row level security;
revoke all on public.ri_sd_observations from public,anon,authenticated;
grant all on public.ri_sd_observations to service_role;
create table public.ri_sd_learning_state (
 id boolean primary key default true check(id),
 model jsonb not null default '{"status":"collecting","samples":0,"version":1}'::jsonb,
 summary jsonb not null default '{"status":"collecting","observed_today":0}'::jsonb,
 updated_at timestamptz,
 last_review_day date
);
insert into public.ri_sd_learning_state(id) values(true);
alter table public.ri_sd_learning_state enable row level security;
revoke all on public.ri_sd_learning_state from public,anon,authenticated;
grant select(summary,updated_at,last_review_day) on public.ri_sd_learning_state to authenticated;
grant all on public.ri_sd_learning_state to service_role;
create policy ri_sd_learning_admin_read on public.ri_sd_learning_state for select to authenticated using ((select public.ri_premium_is_admin()));
create table public.ri_sd_daily_reviews (
 review_day date primary key,
 status text not null default 'running' check(status in ('running','complete','retry')),
 lease_until timestamptz,
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 report jsonb not null default '{}'::jsonb
);
alter table public.ri_sd_daily_reviews enable row level security;
revoke all on public.ri_sd_daily_reviews from public,anon,authenticated;
grant select(review_day,status,started_at,finished_at,report) on public.ri_sd_daily_reviews to authenticated;
grant all on public.ri_sd_daily_reviews to service_role;
create policy ri_sd_review_admin_read on public.ri_sd_daily_reviews for select to authenticated using ((select public.ri_premium_is_admin()));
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
 select contract,(sample_at at time zone 'Europe/Bratislava')::date,sample_at,mc,source,sample_at,mc,mc,mc,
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
 high_mc=greatest(o.high_mc,i.mc),low_mc=least(o.low_mc,i.mc),
 samples=o.samples+case when i.sample_at>o.last_at then 1 else 0 end,
 entry_at=case when o.entry_at is null and o.cohort_day=(i.sample_at at time zone 'Europe/Bratislava')::date and i.mc between 10000 and 25000 and i.features is not null then i.sample_at else o.entry_at end,
 entry_mc=case when o.entry_at is null and o.cohort_day=(i.sample_at at time zone 'Europe/Bratislava')::date and i.mc between 10000 and 25000 and i.features is not null then i.mc else o.entry_mc end,
 entry_features=case when o.entry_at is null and o.cohort_day=(i.sample_at at time zone 'Europe/Bratislava')::date and i.mc between 10000 and 25000 and i.features is not null then i.features else o.entry_features end,
 horizon_at=case when o.horizon_at is null and i.sample_at between o.entry_at+interval '24 hours' and o.entry_at+interval '26 hours' then i.sample_at else o.horizon_at end,
 horizon_mc=case when o.horizon_at is null and i.sample_at between o.entry_at+interval '24 hours' and o.entry_at+interval '26 hours' then i.mc else o.horizon_mc end
 from input i where o.contract=i.contract and o.cohort_day between ((now() at time zone 'Europe/Bratislava')::date-2) and (now() at time zone 'Europe/Bratislava')::date
 and (i.sample_at>o.last_at or (o.entry_at is null and i.features is not null and i.mc between 10000 and 25000 and o.cohort_day=(i.sample_at at time zone 'Europe/Bratislava')::date));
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
 'median_change_pct',round((percentile_cont(.5) within group(order by ((review_mc/first_mc-1)*100)::double precision) filter(where review_status='measured'))::numeric,2),
 'features_ready',count(*) filter(where entry_features is not null),
 'horizon_ready',count(*) filter(where horizon_mc is not null)
 ) from public.ri_sd_observations where cohort_day=p_day;
$$;
revoke all on function public.ri_sd_daily_summary(date) from public,anon,authenticated;
grant execute on function public.ri_sd_daily_summary(date) to service_role;
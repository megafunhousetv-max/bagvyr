create or replace function public.ri_sd_record_review(p_day date,p_rows jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>180 then raise exception 'Invalid review batch'; end if;
 with input as (
  select distinct on (x.contract) x.contract,x.reviewed_at,x.review_mc,x.review_status,left(coalesce(x.review_source,'Unknown'),120) source
  from jsonb_to_recordset(p_rows) x(contract text,reviewed_at timestamptz,review_mc numeric,review_status text,review_source text)
  where x.contract ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' and x.reviewed_at between now()-interval '10 minutes' and now()+interval '1 minute'
  and ((x.review_status='measured' and x.review_mc>=0 and x.review_mc<100000000000) or (x.review_status='unavailable' and x.review_mc is null))
  order by x.contract,x.reviewed_at desc
 )
 update public.ri_sd_observations o set reviewed_at=i.reviewed_at,review_mc=i.review_mc,review_status=i.review_status,review_source=i.source
 from input i where o.contract=i.contract and o.cohort_day=p_day and o.reviewed_at is null;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function public.ri_sd_record_review(date,jsonb) from public,anon,authenticated;
grant execute on function public.ri_sd_record_review(date,jsonb) to service_role;
select cron.schedule('ri-smart-discovery-learning','*/5 * * * *',$job$
select net.http_post(
 url:='https://lnqljbvadkydjwjtgdqz.supabase.co/functions/v1/smart-discovery-learning',
 headers:=jsonb_build_object('Content-Type','application/json','x-discovery-secret',(select token from public.ri_smart_discovery_secret where id)),
 body:='{"scheduled":true}'::jsonb,
 timeout_milliseconds:=110000)
where (select collection_enabled from public.ri_smart_discovery_config where id)
and extract(hour from now() at time zone 'Europe/Bratislava') in (23,0)
and not exists (select 1 from public.ri_sd_daily_reviews where status='complete' and review_day=case when extract(hour from now() at time zone 'Europe/Bratislava')=0 then (now() at time zone 'Europe/Bratislava')::date-1 else (now() at time zone 'Europe/Bratislava')::date end);
$job$);
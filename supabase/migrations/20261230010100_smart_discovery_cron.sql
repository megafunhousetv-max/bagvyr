select cron.schedule('ri-smart-discovery-refresh','*/2 * * * *',$job$
select net.http_post(
 url:='https://lnqljbvadkydjwjtgdqz.supabase.co/functions/v1/smart-discovery-refresh',
 headers:=jsonb_build_object('Content-Type','application/json','x-discovery-secret',(select token from public.ri_smart_discovery_secret where id)),
 body:='{"scheduled":true}'::jsonb,
 timeout_milliseconds:=110000
) where (select collection_enabled from public.ri_smart_discovery_config where id);
$job$);
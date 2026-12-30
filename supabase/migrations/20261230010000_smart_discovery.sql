create table public.ri_smart_discovery_config (
 id boolean primary key default true check(id),
 premium_enabled boolean not null default false,
 collection_enabled boolean not null default true,
 updated_at timestamptz not null default now()
);
insert into public.ri_smart_discovery_config(id) values(true);
alter table public.ri_smart_discovery_config enable row level security;
revoke all on public.ri_smart_discovery_config from anon,authenticated,public;
grant select on public.ri_smart_discovery_config to authenticated;
grant update(premium_enabled,collection_enabled) on public.ri_smart_discovery_config to authenticated;
grant all on public.ri_smart_discovery_config to service_role;
create policy sd_config_read on public.ri_smart_discovery_config for select to authenticated using (true);
create policy sd_config_update on public.ri_smart_discovery_config for update to authenticated using ((select public.ri_premium_is_admin())) with check ((select public.ri_premium_is_admin()));
create table public.ri_smart_discovery_cache (
 id boolean primary key default true check(id),
 snapshot jsonb not null default '{"items":[],"sources":[],"candidates":0}'::jsonb,
 updated_at timestamptz,
 lease_until timestamptz
);
insert into public.ri_smart_discovery_cache(id) values(true);
alter table public.ri_smart_discovery_cache enable row level security;
revoke all on public.ri_smart_discovery_cache from public,anon,authenticated;
grant select(id,snapshot,updated_at) on public.ri_smart_discovery_cache to authenticated;
grant all on public.ri_smart_discovery_cache to service_role;
create policy sd_cache_read on public.ri_smart_discovery_cache for select to authenticated using (
 (select public.ri_premium_is_admin()) or
 ((select premium_enabled from public.ri_smart_discovery_config where id) and 
 coalesce(((select public.ri_premium_access())->>'premium_active')::boolean,false))
);
create table public.ri_smart_discovery_risk (
 contract text primary key check(contract ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
 checked_at timestamptz not null default now(),
 data jsonb not null default '{}'::jsonb
);
alter table public.ri_smart_discovery_risk enable row level security;
revoke all on public.ri_smart_discovery_risk from public,anon,authenticated;
grant all on public.ri_smart_discovery_risk to service_role;
create table public.ri_smart_discovery_secret (
 id boolean primary key default true check(id),
 token text not null
);
insert into public.ri_smart_discovery_secret(id,token) values(true,gen_random_uuid()::text || gen_random_uuid()::text);
alter table public.ri_smart_discovery_secret enable row level security;
revoke all on public.ri_smart_discovery_secret from public,anon,authenticated;
grant select on public.ri_smart_discovery_secret to service_role;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
revoke all on net.http_request_queue from public,anon,authenticated;
revoke all on net._http_response from public,anon,authenticated;
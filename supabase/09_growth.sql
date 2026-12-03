-- Kivora patch 17: job alerts (saved searches), candidate invitations, employer response statistics. Safe to re-run. Only adds objects.
create table if not exists kv_saved_searches (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, name text not null check (char_length(name) between 1 and 80), params jsonb not null default '{}'::jsonb,
  last_seen_at timestamptz not null default now(), created_at timestamptz not null default now());
create index if not exists kv_saved_searches_user on kv_saved_searches(user_id);
create table if not exists kv_invites (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references kv_organisations(id), job_id uuid not null references kv_jobs(id), candidate_id uuid not null,
  invited_by uuid not null, message text, created_at timestamptz not null default now(), unique (job_id, candidate_id));
create index if not exists kv_invites_cand on kv_invites(candidate_id, created_at desc);
alter table kv_saved_searches enable row level security; alter table kv_invites enable row level security;
drop policy if exists kv_p_ss on kv_saved_searches; create policy kv_p_ss on kv_saved_searches for select to authenticated using (user_id = auth.uid());
drop policy if exists kv_p_inv on kv_invites; create policy kv_p_inv on kv_invites for select to authenticated using (candidate_id = auth.uid() or exists (select 1 from kv_org_members m where m.org_id = kv_invites.org_id and m.user_id = auth.uid()));
-- Share of applications (older than 7 days) that received any employer action within 7 days. Shown only with enough data.
create or replace function kv_org_response_stats(p_org uuid) returns table (total bigint, responded bigint) language sql stable security definer set search_path = public as $$
  select count(*), count(*) filter (where exists (select 1 from kv_application_events e where e.application_id = a.id and e.actor_role = 'employer' and e.created_at <= a.created_at + interval '7 days'))
  from kv_applications a join kv_jobs j on j.id = a.job_id where j.org_id = p_org and a.created_at < now() - interval '7 days' $$;
revoke all on function kv_org_response_stats(uuid) from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename); execute format('grant select on public.%I to authenticated', t.tablename); end loop;
  grant usage, select on all sequences in schema public to service_role; revoke all on kv_saved_searches, kv_invites from anon;
  grant execute on function kv_org_response_stats(uuid) to service_role;
end $$;
notify pgrst, 'reload schema';

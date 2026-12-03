-- Kivora patch 16: application messages and interview scheduling. Safe to re-run. Only adds tables.
create table if not exists kv_messages (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references kv_applications(id) on delete cascade, sender_id uuid not null,
  sender_side text not null check (sender_side in ('employer','candidate')), body text not null check (char_length(body) between 1 and 1000), created_at timestamptz not null default now());
create index if not exists kv_messages_app on kv_messages(application_id, created_at);
create table if not exists kv_interviews (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references kv_applications(id) on delete cascade, proposed_by uuid not null,
  starts_at timestamptz not null, tz text not null default 'Asia/Kolkata', duration_min int not null default 30 check (duration_min between 10 and 480),
  mode text not null check (mode in ('video','phone','onsite')), location text, note text,
  status text not null default 'proposed' check (status in ('proposed','confirmed','declined','cancelled')), responded_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists kv_interviews_app on kv_interviews(application_id, starts_at);
alter table kv_messages enable row level security; alter table kv_interviews enable row level security;
create or replace function kv_can_see_app(p_app uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from kv_applications a join kv_jobs j on j.id = a.job_id where a.id = p_app and (a.candidate_id = auth.uid() or exists (select 1 from kv_org_members m where m.org_id = j.org_id and m.user_id = auth.uid()))) $$;
drop policy if exists kv_p_msg on kv_messages; create policy kv_p_msg on kv_messages for select to authenticated using (kv_can_see_app(application_id));
drop policy if exists kv_p_intv on kv_interviews; create policy kv_p_intv on kv_interviews for select to authenticated using (kv_can_see_app(application_id));
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename); execute format('grant select on public.%I to authenticated', t.tablename); end loop;
  grant usage, select on all sequences in schema public to service_role; revoke all on kv_messages, kv_interviews from anon;
end $$;
notify pgrst, 'reload schema';

-- Kivora patch 18: agency clients, mandates, candidate representation (consent) and submissions with duplicate protection. Safe to re-run. Only adds objects.
create table if not exists kv_agency_clients (
  id uuid primary key default gen_random_uuid(), agency_org_id uuid not null references kv_organisations(id), name text not null check (char_length(name) between 2 and 120),
  client_key text not null, contact_name text, contact_email text, notes text, created_at timestamptz not null default now(), unique (agency_org_id, client_key));
create table if not exists kv_mandates (
  id uuid primary key default gen_random_uuid(), agency_org_id uuid not null references kv_organisations(id), client_id uuid not null references kv_agency_clients(id), title text not null check (char_length(title) between 3 and 120),
  status text not null default 'active' check (status in ('active','paused','ended')), starts_on date, ends_on date, exclusive boolean not null default false, terms_note text,
  created_by uuid not null, created_at timestamptz not null default now());
create index if not exists kv_mandates_agency on kv_mandates(agency_org_id, created_at desc);
create table if not exists kv_representations (
  id uuid primary key default gen_random_uuid(), agency_org_id uuid not null references kv_organisations(id), candidate_id uuid not null, status text not null default 'pending' check (status in ('pending','accepted','declined','revoked')),
  requested_by uuid not null, requested_at timestamptz not null default now(), responded_at timestamptz, unique (agency_org_id, candidate_id));
create index if not exists kv_repr_cand on kv_representations(candidate_id);
create table if not exists kv_submissions (
  id uuid primary key default gen_random_uuid(), mandate_id uuid not null references kv_mandates(id), agency_org_id uuid not null, client_id uuid not null, client_key text not null, candidate_id uuid not null,
  submitted_by uuid not null, note text, status text not null default 'submitted' check (status in ('submitted','interviewing','placed','rejected','withdrawn')),
  submitted_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists kv_subs_agency on kv_submissions(agency_org_id, submitted_at desc); create index if not exists kv_subs_cand on kv_submissions(candidate_id);
-- Duplicate protection: for one client (by normalised name), a candidate can have only ONE live submission across all agencies.
create unique index if not exists kv_subs_one_live on kv_submissions(client_key, candidate_id) where status in ('submitted','interviewing','placed');
alter table kv_agency_clients enable row level security; alter table kv_mandates enable row level security; alter table kv_representations enable row level security; alter table kv_submissions enable row level security;
create or replace function kv_is_org_member(p_org uuid) returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from kv_org_members where org_id = p_org and user_id = auth.uid()) $$;
drop policy if exists kv_p_ac on kv_agency_clients; create policy kv_p_ac on kv_agency_clients for select to authenticated using (kv_is_org_member(agency_org_id));
drop policy if exists kv_p_mn on kv_mandates; create policy kv_p_mn on kv_mandates for select to authenticated using (kv_is_org_member(agency_org_id));
drop policy if exists kv_p_rp on kv_representations; create policy kv_p_rp on kv_representations for select to authenticated using (candidate_id = auth.uid() or kv_is_org_member(agency_org_id));
drop policy if exists kv_p_sb on kv_submissions; create policy kv_p_sb on kv_submissions for select to authenticated using (candidate_id = auth.uid() or kv_is_org_member(agency_org_id));
-- Atomic submit: needs accepted consent, active mandate owned by the agency, and no other live submission of this candidate to this client.
create or replace function kv_submit_candidate(p_mandate uuid, p_candidate uuid, p_user uuid, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare m kv_mandates; c kv_agency_clients; sid uuid; other uuid;
begin
  select * into m from kv_mandates where id = p_mandate for update; if not found then return jsonb_build_object('ok', false, 'error', 'no_mandate'); end if;
  if not exists (select 1 from kv_org_members where org_id = m.agency_org_id and user_id = p_user) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if m.status <> 'active' or (m.ends_on is not null and m.ends_on < current_date) or (m.starts_on is not null and m.starts_on > current_date) then return jsonb_build_object('ok', false, 'error', 'mandate_inactive'); end if;
  if not exists (select 1 from kv_representations where agency_org_id = m.agency_org_id and candidate_id = p_candidate and status = 'accepted') then return jsonb_build_object('ok', false, 'error', 'no_consent'); end if;
  select * into c from kv_agency_clients where id = m.client_id;
  select agency_org_id into other from kv_submissions where client_key = c.client_key and candidate_id = p_candidate and status in ('submitted','interviewing','placed') limit 1;
  if found then return jsonb_build_object('ok', false, 'error', case when other = m.agency_org_id then 'already_submitted' else 'duplicate_other_agency' end); end if;
  insert into kv_submissions(mandate_id, agency_org_id, client_id, client_key, candidate_id, submitted_by, note) values (m.id, m.agency_org_id, c.id, c.client_key, p_candidate, p_user, nullif(trim(p_note), '')) returning kv_submissions.id into sid;
  return jsonb_build_object('ok', true, 'id', sid);
exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'duplicate_other_agency');
end $$;
revoke all on function kv_submit_candidate(uuid,uuid,uuid,text) from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename); execute format('grant select on public.%I to authenticated', t.tablename); end loop;
  grant usage, select on all sequences in schema public to service_role; revoke all on kv_agency_clients, kv_mandates, kv_representations, kv_submissions from anon;
  grant execute on function kv_submit_candidate(uuid,uuid,uuid,text) to service_role;
end $$;
notify pgrst, 'reload schema';

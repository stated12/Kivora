-- Kivora patch 21: claim flow for imported employers and job view statistics. Safe to re-run. Only adds objects.
create table if not exists kv_org_claims (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references kv_organisations(id), user_id uuid not null, work_email text not null, role_title text not null, note text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')), review_note text, reviewed_by uuid, reviewed_at timestamptz, created_at timestamptz not null default now());
create unique index if not exists kv_org_claims_one_pending on kv_org_claims(org_id, user_id) where status = 'pending';
create table if not exists kv_job_views (job_id uuid not null references kv_jobs(id) on delete cascade, visitor text not null, day date not null default current_date, primary key (job_id, visitor, day));
create index if not exists kv_job_views_day on kv_job_views(job_id, day);
alter table kv_org_claims enable row level security; alter table kv_job_views enable row level security;
drop policy if exists kv_p_claims on kv_org_claims; create policy kv_p_claims on kv_org_claims for select to authenticated using (user_id = auth.uid());
create or replace function kv_job_view_record(p_job uuid, p_visitor text) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from kv_jobs where id = p_job and status = 'published') then return false; end if;
  insert into kv_job_views(job_id, visitor) values (p_job, p_visitor) on conflict do nothing; get diagnostics n = row_count; return n > 0;
end $$;
create or replace function kv_job_stats(p_job uuid) returns table (views_7d bigint, views_30d bigint, views_total bigint, applications bigint) language sql stable security definer set search_path = public as $$
  select count(*) filter (where v.day > current_date - 7), count(*) filter (where v.day > current_date - 30), count(*), (select count(*) from kv_applications a where a.job_id = p_job) from kv_job_views v where v.job_id = p_job $$;
-- Approving a claim hands an unclaimed (imported) organisation to the claimant. Verification is NOT granted: it still has to be done separately.
create or replace function kv_approve_claim(p_claim uuid, p_admin uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare c kv_org_claims; o kv_organisations;
begin
  select * into c from kv_org_claims where id = p_claim for update; if not found or c.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
  select * into o from kv_organisations where id = c.org_id for update; if o.claimed then return jsonb_build_object('ok', false, 'error', 'already_claimed'); end if;
  update kv_organisations set claimed = true, owner_id = c.user_id, verification_status = 'unverified' where id = o.id;
  insert into kv_org_members(org_id, user_id, role) values (o.id, c.user_id, 'owner') on conflict do nothing;
  update kv_org_claims set status = 'approved', reviewed_by = p_admin, reviewed_at = now() where id = c.id;
  update kv_org_claims set status = 'rejected', review_note = 'Another claim was approved', reviewed_by = p_admin, reviewed_at = now() where org_id = o.id and status = 'pending';
  insert into kv_audit_logs(actor_id, action, target, detail) values (p_admin, 'claim_approved', o.id::text, jsonb_build_object('user', c.user_id));
  return jsonb_build_object('ok', true, 'user_id', c.user_id, 'org', o.name);
end $$;
revoke all on function kv_job_view_record(uuid,text), kv_job_stats(uuid), kv_approve_claim(uuid,uuid) from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename); execute format('grant select on public.%I to authenticated', t.tablename); end loop;
  grant usage, select on all sequences in schema public to service_role; revoke all on kv_org_claims, kv_job_views from anon; revoke select on kv_job_views from authenticated;
  grant execute on function kv_job_view_record(uuid,text), kv_job_stats(uuid), kv_approve_claim(uuid,uuid) to service_role;
end $$;
notify pgrst, 'reload schema';

-- KIVORA foundation. Run once in the Supabase SQL editor. All tables are prefixed kv_ so this can share a Supabase project with other apps.
-- Everything is deny-by-default (RLS on). The app talks to the database from the server only, after checking permissions.
create extension if not exists pgcrypto;
do $$ begin create extension if not exists pg_trgm; exception when others then raise notice 'pg_trgm not available: %', sqlerrm; end $$;

create table if not exists kv_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
insert into kv_settings(key, value) values
 ('trial.agency',   '{"enabled":true,"days":15,"posts":5}'),
 ('trial.employer', '{"enabled":true,"days":15,"posts":1}'),
 ('starter',        '{"employer_active_limit":1,"agency_active_limit":0}'),
 ('moderation',     '{"require_verification":true,"require_job_review":false,"job_days":30}'),
 ('plans',          '[{"id":"starter","name":"Starter","price_paise":0,"period":"","active_jobs":1,"note":"Basic job posting and applicant pipeline"},{"id":"single","name":"Single Job","price_paise":19900,"period":"30 days","active_jobs":1,"note":"One additional vacancy"},{"id":"growth","name":"Growth","price_paise":69900,"period":"month","active_jobs":5,"note":"Advanced filters, interviews, analytics"},{"id":"business","name":"Business","price_paise":149900,"period":"month","active_jobs":20,"note":"Team access, reporting, multi-role hiring"},{"id":"enterprise","name":"Enterprise","price_paise":null,"period":"","active_jobs":null,"note":"Multi-location, API and integrations"}]')
on conflict (key) do nothing;

create table if not exists kv_profiles (
  id uuid primary key, email text, full_name text, phone text, role text not null default 'candidate' check (role in ('candidate','employer','agency','admin')),
  created_at timestamptz not null default now());

alter table kv_profiles add column if not exists email text;
create index if not exists kv_profiles_email on kv_profiles(lower(email));

create table if not exists kv_organisations (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('employer','agency')),
  name text not null, slug text not null unique, owner_id uuid not null,
  about text, website text, logo_url text, city text, state text, country text not null default 'IN', address text, postal_code text,
  registration_no text, identity_key text, contact_phone text,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','pending','verified','rejected')),
  verification_note text, verification_doc text, verified_at timestamptz,
  trial_started_at timestamptz not null default now(), trial_ends_at timestamptz, trial_posts_total int not null default 0, trial_posts_used int not null default 0,
  created_at timestamptz not null default now(),
  check (trial_posts_used >= 0 and trial_posts_used <= trial_posts_total));
create unique index if not exists kv_org_identity on kv_organisations(identity_key) where identity_key is not null and trial_posts_total > 0;
create table if not exists kv_org_members (org_id uuid not null references kv_organisations(id) on delete cascade, user_id uuid not null,
  role text not null default 'recruiter' check (role in ('owner','admin','recruiter','hiring_manager')), created_at timestamptz not null default now(), primary key (org_id, user_id));
create index if not exists kv_org_members_user on kv_org_members(user_id);

create table if not exists kv_categories (id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, parent_id uuid references kv_categories(id),
  regulated boolean not null default false, fields jsonb not null default '[]', sort int not null default 100, active boolean not null default true);

create table if not exists kv_jobs (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references kv_organisations(id), posted_by uuid not null, slug text not null unique,
  title text not null, category_id uuid references kv_categories(id), description text,
  employment_type text check (employment_type in ('full_time','part_time','contract','temporary','freelance','internship','apprenticeship')),
  work_mode text check (work_mode in ('onsite','remote','hybrid')), openings int not null default 1 check (openings > 0),
  exp_min int, exp_max int, education text, skills text[] not null default '{}', desirable_skills text[] not null default '{}',
  salary_min_paise bigint, salary_max_paise bigint, salary_period text check (salary_period in ('hour','day','week','month','year')), currency text not null default 'INR',
  shifts text, workdays text, deadline date,
  address text, locality text, city text, state text, country text not null default 'IN', postal_code text, lat double precision, lng double precision,
  transport text, accommodation boolean not null default false, relocation_support boolean not null default false,
  category_fields jsonb not null default '{}', client_name text, represents_client boolean not null default false,
  status text not null default 'draft' check (status in ('draft','submitted','approved','published','paused','expired','closed','filled','rejected')),
  consumed_at timestamptz, consumption_source text, published_at timestamptz, expires_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  search tsvector,
  check (salary_max_paise is null or salary_min_paise is null or salary_max_paise >= salary_min_paise));
create or replace function kv_jobs_search_fill() returns trigger language plpgsql as $$ begin
  new.search := to_tsvector('simple', coalesce(new.title,'') || ' ' || coalesce(new.description,'') || ' ' || coalesce(new.locality,'') || ' ' || coalesce(new.city,'') || ' ' || coalesce(array_to_string(new.skills,' '),''));
  return new; end $$;
drop trigger if exists kv_jobs_search_t on kv_jobs;
create trigger kv_jobs_search_t before insert or update on kv_jobs for each row execute function kv_jobs_search_fill();
create index if not exists kv_jobs_status on kv_jobs(status, published_at desc);
create index if not exists kv_jobs_org on kv_jobs(org_id);
create index if not exists kv_jobs_city on kv_jobs(lower(city));
create index if not exists kv_jobs_search on kv_jobs using gin(search);
create table if not exists kv_job_questions (id uuid primary key default gen_random_uuid(), job_id uuid not null references kv_jobs(id) on delete cascade, question text not null,
  kind text not null default 'text' check (kind in ('text','yesno','choice')), options text[] not null default '{}', required boolean not null default true, sort int not null default 0);

create table if not exists kv_candidates (
  user_id uuid primary key, headline text, summary text, current_city text, current_locality text, postal_code text, lat double precision, lng double precision,
  max_commute_km int, relocation boolean not null default false, work_modes text[] not null default '{}', employment_types text[] not null default '{}', preferred_localities text[] not null default '{}',
  expected_salary_paise bigint, salary_period text check (salary_period in ('hour','day','week','month','year')), languages text[] not null default '{}',
  availability text not null default 'open' check (availability in ('active','open','interviewing','offer','not_looking','from_date')), available_from date, availability_confirmed_at timestamptz,
  experience_years numeric, skills text[] not null default '{}', education jsonb not null default '[]', experience jsonb not null default '[]', certifications jsonb not null default '[]',
  category_ids uuid[] not null default '{}', visible boolean not null default true, share_contact boolean not null default false, cv_path text, updated_at timestamptz not null default now());

create table if not exists kv_applications (
  id uuid primary key default gen_random_uuid(), job_id uuid not null references kv_jobs(id), candidate_id uuid not null,
  status text not null default 'applied' check (status in ('applied','under_review','shortlisted','interview_scheduled','interview_completed','selected','offer_made','offer_accepted','joined','rejected','withdrawn','no_show','offer_declined')),
  cover_note text, match_score int, match_detail jsonb, match_version text, internal_note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (job_id, candidate_id));
create index if not exists kv_applications_cand on kv_applications(candidate_id);
create table if not exists kv_application_answers (application_id uuid not null references kv_applications(id) on delete cascade, question_id uuid not null references kv_job_questions(id), answer text, primary key (application_id, question_id));
create table if not exists kv_application_events (id bigserial primary key, application_id uuid not null references kv_applications(id), actor_id uuid, actor_role text, from_status text, to_status text not null, note text, created_at timestamptz not null default now());
create index if not exists kv_app_events_app on kv_application_events(application_id);
create or replace function kv_events_immutable() returns trigger language plpgsql as $$ begin raise exception 'application history is append-only'; end $$;
drop trigger if exists kv_events_no_change on kv_application_events;
create trigger kv_events_no_change before update or delete on kv_application_events for each row execute function kv_events_immutable();

create table if not exists kv_saved_jobs (user_id uuid not null, job_id uuid not null references kv_jobs(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, job_id));
create table if not exists kv_notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null, title text not null, body text, href text, read_at timestamptz, created_at timestamptz not null default now());
create index if not exists kv_notif_user on kv_notifications(user_id, created_at desc);
create table if not exists kv_consents (id bigserial primary key, user_id uuid not null, kind text not null, granted boolean not null, meta jsonb, created_at timestamptz not null default now());
create table if not exists kv_usage_ledger (id bigserial primary key, org_id uuid not null, job_id uuid, source text not null, delta int not null, reason text, actor_id uuid, created_at timestamptz not null default now());
create unique index if not exists kv_usage_one_publish on kv_usage_ledger(job_id) where reason = 'publish';
create table if not exists kv_entitlements (id uuid primary key default gen_random_uuid(), org_id uuid not null references kv_organisations(id), kind text not null, quantity int not null check (quantity > 0), used int not null default 0, expires_at timestamptz, order_ref text unique, created_at timestamptz not null default now(), check (used <= quantity));
create table if not exists kv_audit_logs (id bigserial primary key, actor_id uuid, action text not null, target text, detail jsonb, created_at timestamptz not null default now());
create table if not exists kv_fraud_signals (id bigserial primary key, org_id uuid, kind text not null, detail jsonb, created_at timestamptz not null default now());
create table if not exists kv_rate (key text primary key, hits int not null default 0, window_start timestamptz not null default now());
create table if not exists kv_job_reports (id uuid primary key default gen_random_uuid(), job_id uuid not null references kv_jobs(id), reporter_id uuid, reason text not null, detail text, status text not null default 'open', created_at timestamptz not null default now());

create or replace function kv_rate_hit(p_key text, p_window int, p_max int) returns boolean language plpgsql security definer set search_path = public as $$
declare r kv_rate; begin
  insert into kv_rate(key,hits,window_start) values (p_key,1,now()) on conflict (key) do update set hits = case when kv_rate.window_start < now() - make_interval(secs => p_window) then 1 else kv_rate.hits + 1 end,
    window_start = case when kv_rate.window_start < now() - make_interval(secs => p_window) then now() else kv_rate.window_start end returning * into r;
  return r.hits <= p_max; end $$;

-- Registers an organisation and starts its introductory pass at the SERVER time of registration.
create or replace function kv_register_org(p_user uuid, p_kind text, p_name text, p_slug text, p_city text, p_state text, p_reg_no text, p_phone text) returns uuid language plpgsql security definer set search_path = public as $$
declare cfg jsonb; id uuid; ik text; grant_trial boolean := true; n int; d int;
begin
  if p_kind not in ('employer','agency') then raise exception 'bad kind'; end if;
  select value into cfg from kv_settings where key = 'trial.' || p_kind;
  ik := nullif(lower(regexp_replace(coalesce(p_reg_no,''), '[^a-zA-Z0-9]', '', 'g')), '');
  if coalesce((cfg->>'enabled')::boolean, false) = false then grant_trial := false; end if;
  if ik is not null and exists (select 1 from kv_organisations where identity_key = ik and trial_posts_total > 0) then grant_trial := false; end if;
  n := case when grant_trial then coalesce((cfg->>'posts')::int, 0) else 0 end; d := coalesce((cfg->>'days')::int, 15);
  insert into kv_organisations(kind, name, slug, owner_id, city, state, registration_no, identity_key, contact_phone, trial_started_at, trial_ends_at, trial_posts_total)
    values (p_kind, p_name, p_slug, p_user, p_city, p_state, nullif(p_reg_no,''), case when grant_trial then ik else null end, p_phone, now(), case when grant_trial then now() + make_interval(days => d) else null end, n) returning kv_organisations.id into id;
  insert into kv_org_members(org_id, user_id, role) values (id, p_user, 'owner');
  update kv_profiles set role = p_kind where kv_profiles.id = p_user and role = 'candidate';
  if not grant_trial and ik is not null then insert into kv_fraud_signals(org_id, kind, detail) values (id, 'duplicate_identity', jsonb_build_object('identity_key', ik)); end if;
  return id;
end $$;

-- Atomic publish. Locks the organisation row, so two people publishing at once can never both take the last post.
-- Drafts, failures and rejections never consume. A job that already consumed (paused then resumed) is not charged again. Editing never calls this.
create or replace function kv_publish_job(p_job uuid, p_user uuid, p_admin boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare j kv_jobs; o kv_organisations; mod jsonb; src text; lim int; ent kv_entitlements; mem boolean; days int;
begin
  select * into j from kv_jobs where id = p_job;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into o from kv_organisations where id = j.org_id for update;
  select * into j from kv_jobs where id = p_job for update;
  if not p_admin then
    select exists (select 1 from kv_org_members where org_id = j.org_id and user_id = p_user and role in ('owner','admin','recruiter','hiring_manager')) into mem;
    if not mem then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  end if;
  if j.status = 'published' then return jsonb_build_object('ok', true, 'status', 'published', 'consumed', false); end if;
  if j.status not in ('draft','submitted','approved','paused') then return jsonb_build_object('ok', false, 'error', 'bad_state'); end if;
  if coalesce(trim(j.title),'') = '' or coalesce(trim(j.description),'') = '' or j.employment_type is null or j.work_mode is null or j.category_id is null
     or (j.work_mode <> 'remote' and (coalesce(trim(j.city),'') = '' or coalesce(trim(j.address),'') = '')) then
    return jsonb_build_object('ok', false, 'error', 'incomplete');
  end if;
  select value into mod from kv_settings where key = 'moderation';
  if coalesce((mod->>'require_verification')::boolean, true) and o.verification_status <> 'verified' then return jsonb_build_object('ok', false, 'error', 'unverified'); end if;
  days := coalesce((mod->>'job_days')::int, 30);
  if j.consumed_at is not null then   -- resuming a paused vacancy: already paid for
    update kv_jobs set status = 'published', updated_at = now() where id = j.id;
    return jsonb_build_object('ok', true, 'status', 'published', 'consumed', false);
  end if;
  if coalesce((mod->>'require_job_review')::boolean, false) and j.status = 'draft' and not p_admin then
    update kv_jobs set status = 'submitted', updated_at = now() where id = j.id;
    return jsonb_build_object('ok', true, 'status', 'submitted', 'consumed', false);
  end if;
  if o.trial_ends_at is not null and now() <= o.trial_ends_at and o.trial_posts_used < o.trial_posts_total then
    src := 'trial'; update kv_organisations set trial_posts_used = trial_posts_used + 1 where id = o.id;
  else
    select coalesce((value->>(o.kind || '_active_limit'))::int, 0) into lim from kv_settings where key = 'starter';
    if (select count(*) from kv_jobs where org_id = o.id and consumption_source = 'starter' and status = 'published') < coalesce(lim, 0) then src := 'starter';
    else
      select * into ent from kv_entitlements where org_id = o.id and used < quantity and (expires_at is null or expires_at > now()) order by created_at limit 1 for update;
      if found then src := 'purchased'; update kv_entitlements set used = used + 1 where id = ent.id;
      else return jsonb_build_object('ok', false, 'error', 'no_entitlement'); end if;
    end if;
  end if;
  update kv_jobs set status = 'published', published_at = now(), expires_at = now() + make_interval(days => days), consumed_at = now(), consumption_source = src, updated_at = now() where id = j.id;
  insert into kv_usage_ledger(org_id, job_id, source, delta, reason, actor_id) values (o.id, j.id, src, -1, 'publish', p_user);
  return jsonb_build_object('ok', true, 'status', 'published', 'consumed', true, 'source', src);
end $$;

-- Admin-only change to a trial. A reason is mandatory and the change is audited.
create or replace function kv_adjust_trial(p_admin uuid, p_org uuid, p_add_posts int, p_add_days int, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_reason),'') = '' then raise exception 'reason required'; end if;
  update kv_organisations set trial_posts_total = greatest(trial_posts_used, trial_posts_total + coalesce(p_add_posts,0)),
    trial_ends_at = coalesce(trial_ends_at, now()) + make_interval(days => coalesce(p_add_days,0)) where id = p_org;
  insert into kv_audit_logs(actor_id, action, target, detail) values (p_admin, 'trial_adjust', p_org::text, jsonb_build_object('posts', p_add_posts, 'days', p_add_days, 'reason', p_reason));
end $$;

-- Application status changes: validated transition, permitted actor, append-only history, all in one transaction.
create or replace function kv_set_application_status(p_app uuid, p_actor uuid, p_to text, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare a kv_applications; j kv_jobs; is_cand boolean; is_org boolean; ok boolean := false; emp_to text[] := array['under_review','shortlisted','interview_scheduled','interview_completed','selected','offer_made','rejected','no_show'];
begin
  select * into a from kv_applications where id = p_app for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into j from kv_jobs where id = a.job_id;
  is_cand := (a.candidate_id = p_actor);
  is_org := exists (select 1 from kv_org_members where org_id = j.org_id and user_id = p_actor and role in ('owner','admin','recruiter','hiring_manager'));
  if not (is_cand or is_org) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if a.status = p_to then return jsonb_build_object('ok', true, 'unchanged', true); end if;
  if is_org and p_to = any(emp_to) then
    ok := case a.status
      when 'applied' then p_to in ('under_review','shortlisted','rejected')
      when 'under_review' then p_to in ('shortlisted','rejected')
      when 'shortlisted' then p_to in ('interview_scheduled','rejected')
      when 'interview_scheduled' then p_to in ('interview_completed','no_show','rejected')
      when 'interview_completed' then p_to in ('selected','rejected')
      when 'selected' then p_to in ('offer_made','rejected')
      when 'offer_accepted' then p_to in ('no_show')
      else false end;
  elsif is_cand then
    ok := (p_to = 'withdrawn' and a.status not in ('rejected','withdrawn','joined','no_show','offer_declined'))
       or (p_to in ('offer_accepted','offer_declined') and a.status = 'offer_made')
       or (p_to = 'joined' and a.status = 'offer_accepted');
  end if;
  if not ok then return jsonb_build_object('ok', false, 'error', 'bad_transition'); end if;
  update kv_applications set status = p_to, updated_at = now() where id = a.id;
  insert into kv_application_events(application_id, actor_id, actor_role, from_status, to_status, note) values (a.id, p_actor, case when is_cand then 'candidate' else 'employer' end, a.status, p_to, nullif(p_note,''));
  return jsonb_build_object('ok', true, 'from', a.status, 'to', p_to, 'candidate_id', a.candidate_id, 'job_id', j.id, 'org_id', j.org_id, 'by', case when is_cand then 'candidate' else 'employer' end);
end $$;

-- Row level security. Everything is blocked by default; these let a signed-in person read only their own or their organisation's rows.
create or replace function kv_is_member(p_org uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from kv_org_members where org_id = p_org and user_id = auth.uid()) $$;
do $$ declare t text; begin
  foreach t in array array['settings','profiles','organisations','org_members','categories','jobs','job_questions','candidates','applications','application_answers','application_events','saved_jobs','notifications','consents','usage_ledger','entitlements','audit_logs','fraud_signals','rate','job_reports'] loop
    execute format('alter table kv_%s enable row level security', t); end loop; end $$;
drop policy if exists kv_p_profiles on kv_profiles; create policy kv_p_profiles on kv_profiles for select to authenticated using (id = auth.uid());
drop policy if exists kv_p_cand on kv_candidates; create policy kv_p_cand on kv_candidates for select to authenticated using (user_id = auth.uid());
drop policy if exists kv_p_orgs on kv_organisations; create policy kv_p_orgs on kv_organisations for select to authenticated using (kv_is_member(id));
drop policy if exists kv_p_members on kv_org_members; create policy kv_p_members on kv_org_members for select to authenticated using (user_id = auth.uid() or kv_is_member(org_id));
drop policy if exists kv_p_cats on kv_categories; create policy kv_p_cats on kv_categories for select to anon, authenticated using (active);
drop policy if exists kv_p_jobs on kv_jobs; create policy kv_p_jobs on kv_jobs for select to anon, authenticated using (status = 'published' or kv_is_member(org_id));
drop policy if exists kv_p_jq on kv_job_questions; create policy kv_p_jq on kv_job_questions for select to anon, authenticated using (exists (select 1 from kv_jobs j where j.id = job_id and (j.status = 'published' or kv_is_member(j.org_id))));
drop policy if exists kv_p_apps on kv_applications; create policy kv_p_apps on kv_applications for select to authenticated using (candidate_id = auth.uid() or exists (select 1 from kv_jobs j where j.id = job_id and kv_is_member(j.org_id)));
drop policy if exists kv_p_ans on kv_application_answers; create policy kv_p_ans on kv_application_answers for select to authenticated using (exists (select 1 from kv_applications a join kv_jobs j on j.id = a.job_id where a.id = application_id and (a.candidate_id = auth.uid() or kv_is_member(j.org_id))));
drop policy if exists kv_p_evt on kv_application_events; create policy kv_p_evt on kv_application_events for select to authenticated using (exists (select 1 from kv_applications a join kv_jobs j on j.id = a.job_id where a.id = application_id and (a.candidate_id = auth.uid() or kv_is_member(j.org_id))));
drop policy if exists kv_p_saved on kv_saved_jobs; alter table kv_saved_jobs enable row level security; create policy kv_p_saved on kv_saved_jobs for select to authenticated using (user_id = auth.uid());
drop policy if exists kv_p_notif on kv_notifications; create policy kv_p_notif on kv_notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists kv_p_ledger on kv_usage_ledger; create policy kv_p_ledger on kv_usage_ledger for select to authenticated using (kv_is_member(org_id));
revoke all on function kv_rate_hit(text,int,int), kv_register_org(uuid,text,text,text,text,text,text,text), kv_publish_job(uuid,uuid,boolean), kv_adjust_trial(uuid,uuid,int,int,text), kv_set_application_status(uuid,uuid,text,text) from public, anon, authenticated;

-- Private bucket for verification documents and CVs. Never public.
do $$ begin
  insert into storage.buckets (id, name, public) values ('kv-private', 'kv-private', false) on conflict (id) do update set public = false;
exception when others then raise notice 'storage bucket step skipped: %', sqlerrm; end $$;

-- Category taxonomy (configurable in the database). "fields" drives the category-specific part of the job form.
insert into kv_categories(slug, name, regulated, sort, fields) values
 ('driving-logistics','Driving and logistics',false,10,'[{"key":"licence_class","label":"Licence class required","type":"select","options":["LMV","HMV","Two-wheeler","Not required"]},{"key":"own_vehicle","label":"Own vehicle required","type":"yesno"}]'),
 ('retail-sales','Retail and sales',false,20,'[{"key":"sales_target","label":"Sales target or incentive","type":"text"},{"key":"language_needed","label":"Languages needed","type":"text"}]'),
 ('hospitality-food','Hospitality, restaurants and food',false,30,'[{"key":"cuisine_skill","label":"Cuisine or station","type":"text"},{"key":"food_provided","label":"Meals provided","type":"yesno"}]'),
 ('manufacturing-production','Manufacturing and production',false,40,'[{"key":"machine_skill","label":"Machine or process skill","type":"text"},{"key":"safety_gear","label":"Safety gear provided","type":"yesno"}]'),
 ('construction-trades','Construction and skilled trades',false,50,'[{"key":"trade","label":"Trade (electrician, plumber, mason...)","type":"text"},{"key":"own_tools","label":"Own tools required","type":"yesno"}]'),
 ('healthcare','Healthcare',true,60,'[{"key":"registration_body","label":"Professional registration body","type":"text"},{"key":"registration_required","label":"Registration required","type":"yesno"}]'),
 ('education-training','Education and training',false,70,'[{"key":"subjects","label":"Subjects or level","type":"text"},{"key":"certification","label":"Teaching certification required","type":"yesno"}]'),
 ('finance-accounting','Finance and accounting',false,80,'[{"key":"software","label":"Accounting software","type":"text"},{"key":"certification","label":"CA / CMA / other qualification","type":"text"}]'),
 ('administration-office','Administration and office',false,90,'[{"key":"typing_speed","label":"Typing speed (wpm)","type":"text"},{"key":"software","label":"Tools (Excel, Tally...)","type":"text"}]'),
 ('it-software','IT and software',false,100,'[{"key":"tech_stack","label":"Tech stack","type":"text"},{"key":"seniority","label":"Seniority","type":"select","options":["Junior","Mid","Senior","Lead"]}]'),
 ('engineering','Engineering',false,110,'[{"key":"discipline","label":"Discipline","type":"text"},{"key":"site_travel","label":"Site travel required","type":"yesno"}]'),
 ('management-leadership','Management and leadership',false,120,'[{"key":"team_size","label":"Team size","type":"text"},{"key":"reports_to","label":"Reports to","type":"text"}]'),
 ('marketing-media','Marketing, media and design',false,130,'[{"key":"portfolio_required","label":"Portfolio required","type":"yesno"},{"key":"tools","label":"Tools","type":"text"}]'),
 ('customer-support','Customer support and BPO',false,140,'[{"key":"language_needed","label":"Languages needed","type":"text"},{"key":"night_shift","label":"Night shifts","type":"yesno"}]'),
 ('security-housekeeping','Security, housekeeping and facilities',false,150,'[{"key":"uniform_provided","label":"Uniform provided","type":"yesno"},{"key":"psara_or_licence","label":"Security licence or training","type":"text"}]'),
 ('beauty-wellness','Beauty, fitness and wellness',false,160,'[{"key":"certification","label":"Certification","type":"text"}]'),
 ('agriculture','Agriculture and allied',false,170,'[{"key":"seasonal","label":"Seasonal work","type":"yesno"}]'),
 ('public-sector','Public sector (advertised opportunities)',true,180,'[{"key":"notification_ref","label":"Official notification reference","type":"text"},{"key":"apply_by","label":"Official last date","type":"text"}]'),
 ('legal-compliance','Legal and compliance',true,190,'[{"key":"bar_registration","label":"Bar or professional registration","type":"text"}]'),
 ('other','Other',false,999,'[]')
on conflict (slug) do nothing;
notify pgrst, 'reload schema';
-- Kivora patch 2: global operation, source records for imported jobs, demo isolation. Safe to re-run.
-- Money columns named *_paise hold MINOR UNITS of the job's own currency (cents, paise, pence...). Never mix currencies.

alter table kv_organisations alter column country drop default;
alter table kv_organisations add column if not exists claimed boolean not null default true;
alter table kv_organisations add column if not exists timezone text;
alter table kv_jobs alter column country drop default;
alter table kv_jobs alter column country drop not null;
alter table kv_organisations alter column country drop not null;
alter table kv_jobs alter column currency drop default;
alter table kv_jobs alter column currency drop not null;
alter table kv_jobs add column if not exists timezone text;
alter table kv_jobs add column if not exists language text;
alter table kv_jobs add column if not exists experience_level text;
alter table kv_jobs add column if not exists requirements text;
alter table kv_jobs add column if not exists source_type text not null default 'direct';
alter table kv_jobs add column if not exists source_name text;
alter table kv_jobs add column if not exists source_url text;
alter table kv_jobs add column if not exists source_verified_at timestamptz;
alter table kv_jobs add column if not exists source_verified_by uuid;
alter table kv_jobs add column if not exists original_published_at timestamptz;
alter table kv_jobs add column if not exists apply_mode text not null default 'kivora';
alter table kv_jobs add column if not exists apply_url text;
alter table kv_jobs add column if not exists is_demo boolean not null default false;
alter table kv_jobs add column if not exists imported_at timestamptz;
alter table kv_jobs add column if not exists import_batch text;
do $$ begin
  alter table kv_jobs add constraint kv_jobs_source_type check (source_type in ('direct','imported','demo'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table kv_jobs add constraint kv_jobs_apply_mode check (apply_mode in ('kivora','external'));
exception when duplicate_object then null; end $$;
do $$ begin
  -- every imported listing must carry a source record and send applicants to the real source
  alter table kv_jobs add constraint kv_jobs_import_src check (source_type <> 'imported' or (source_name is not null and source_url is not null and apply_mode = 'external' and apply_url is not null and original_published_at is not null));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table kv_jobs add constraint kv_jobs_demo_flag check ((source_type = 'demo') = is_demo);
exception when duplicate_object then null; end $$;
create unique index if not exists kv_jobs_source_url_uq on kv_jobs(lower(source_url)) where source_url is not null;
create index if not exists kv_jobs_country on kv_jobs(country) where status = 'published';
create index if not exists kv_jobs_live on kv_jobs(status, is_demo, expires_at);

alter table kv_candidates add column if not exists country text;
alter table kv_candidates add column if not exists timezone text;
alter table kv_candidates add column if not exists salary_currency text;
alter table kv_profiles add column if not exists country text;

-- public can only ever read live, non-demo jobs (members keep seeing their own, including drafts)
drop policy if exists kv_p_jobs on kv_jobs;
create policy kv_p_jobs on kv_jobs for select to anon, authenticated using ((status = 'published' and not is_demo) or kv_is_member(org_id));
drop policy if exists kv_p_jq on kv_job_questions;
create policy kv_p_jq on kv_job_questions for select to anon, authenticated using (exists (select 1 from kv_jobs j where j.id = job_id and ((j.status = 'published' and not j.is_demo) or kv_is_member(j.org_id))));

-- registration now records the country, and the one-pass-per-business key is per country
drop function if exists kv_register_org(uuid, text, text, text, text, text, text, text);
create or replace function kv_register_org(p_user uuid, p_kind text, p_name text, p_slug text, p_city text, p_state text, p_reg_no text, p_phone text, p_country text default null, p_tz text default null) returns uuid language plpgsql security definer set search_path = public as $$
declare cfg jsonb; id uuid; ik text; grant_trial boolean := true; n int; d int;
begin
  if p_kind not in ('employer','agency') then raise exception 'bad kind'; end if;
  if p_country is null or p_country !~ '^[A-Z]{2}$' then raise exception 'country required'; end if;
  select value into cfg from kv_settings where key = 'trial.' || p_kind;
  ik := nullif(lower(regexp_replace(coalesce(p_reg_no,''), '[^a-zA-Z0-9]', '', 'g')), '');
  if ik is not null then ik := lower(p_country) || ':' || ik; end if;
  if coalesce((cfg->>'enabled')::boolean, false) = false then grant_trial := false; end if;
  if ik is not null and exists (select 1 from kv_organisations where identity_key = ik and trial_posts_total > 0) then grant_trial := false; end if;
  n := case when grant_trial then coalesce((cfg->>'posts')::int, 0) else 0 end; d := coalesce((cfg->>'days')::int, 15);
  insert into kv_organisations(kind, name, slug, owner_id, city, state, country, timezone, registration_no, identity_key, contact_phone, trial_started_at, trial_ends_at, trial_posts_total)
    values (p_kind, p_name, p_slug, p_user, p_city, p_state, p_country, p_tz, nullif(p_reg_no,''), case when grant_trial then ik else null end, p_phone, now(), case when grant_trial then now() + make_interval(days => d) else null end, n) returning kv_organisations.id into id;
  insert into kv_org_members(org_id, user_id, role) values (id, p_user, 'owner');
  update kv_profiles set role = p_kind where kv_profiles.id = p_user and role = 'candidate';
  if not grant_trial and ik is not null then insert into kv_fraud_signals(org_id, kind, detail) values (id, 'duplicate_identity', jsonb_build_object('identity_key', ik)); end if;
  return id;
end $$;

-- publishing now also requires a country (and a currency if pay is shown); imported rows are never published through this function
create or replace function kv_publish_guard() returns trigger language plpgsql as $$
begin
  if new.status = 'published' and new.source_type = 'direct' then
    if new.country is null or new.country !~ '^[A-Z]{2}$' then raise exception 'country required'; end if;
    if (new.salary_min_paise is not null or new.salary_max_paise is not null) and (new.currency is null or new.currency !~ '^[A-Z]{3}$') then raise exception 'currency required'; end if;
  end if;
  return new;
end $$;
drop trigger if exists kv_jobs_publish_guard on kv_jobs;
create trigger kv_jobs_publish_guard before insert or update on kv_jobs for each row execute function kv_publish_guard();

insert into kv_settings(key, value) values ('launch', '{"target_live_jobs": 1000}') on conflict (key) do nothing;
-- Kivora patch 8: explicit Data API privileges (newer Supabase projects no longer grant them automatically) + lock the registration function. Safe to re-run.
grant usage on schema public to anon, authenticated, service_role;
do $$ declare t record; f record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename);
    execute format('grant select on public.%I to anon, authenticated', t.tablename);  -- row-level security still decides which rows are visible
  end loop;
  for t in select sequencename from pg_sequences where schemaname = 'public' and sequencename like 'kv\_%' loop
    execute format('grant usage, select on sequence public.%I to service_role', t.sequencename);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'kv\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
  -- kv_is_member is used inside row-level-security policies, so signed-in users and anon must be able to call it
  begin execute 'grant execute on function public.kv_is_member(uuid) to anon, authenticated, service_role'; exception when undefined_function then null; end;
end $$;
-- Patch 10: exact counts for the homepage and admin (the API returns at most 1000 rows per request, so counting is done in the database). Safe to re-run.
create or replace function kv_browse_stats(p_source text default null) returns jsonb language sql stable security definer set search_path = public as $$
  with live as (
    select j.country, j.city, j.category_id, j.work_mode, j.source_type, j.source_name, j.original_published_at, j.source_verified_at
    from kv_jobs j
    where j.status = 'published' and not j.is_demo and j.expires_at > now() and (j.deadline is null or j.deadline >= current_date)
      and (p_source is null or j.source_type = p_source))
  select jsonb_build_object(
    'total', (select count(*) from live),
    'remote', (select count(*) from live where work_mode = 'remote'),
    'checked', (select count(*) from live where source_verified_at is not null),
    'countries', coalesce((select jsonb_agg(jsonb_build_array(country, n) order by n desc) from (select country, count(*) n from live where country is not null group by 1) t), '[]'::jsonb),
    'cities', coalesce((select jsonb_agg(jsonb_build_array(city, country, n) order by n desc) from (select city, country, count(*) n from live where city is not null and country is not null group by 1, 2 order by 3 desc limit 40) t), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_array(category_id, n) order by n desc) from (select category_id, count(*) n from live where category_id is not null group by 1) t), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_array(source_name, n) order by n desc) from (select source_name, count(*) n from live where source_name is not null group by 1) t), '[]'::jsonb),
    'months', coalesce((select jsonb_agg(jsonb_build_array(m, n) order by m desc) from (select to_char(original_published_at, 'YYYY-MM') m, count(*) n from live where original_published_at is not null group by 1) t), '[]'::jsonb),
    'direct', (select count(*) from live where source_type = 'direct'),
    'imported', (select count(*) from live where source_type = 'imported'));
$$;
revoke all on function kv_browse_stats(text) from public, anon, authenticated;
grant execute on function kv_browse_stats(text) to service_role;
-- Kivora patch 11: payments (Razorpay). Money is stored as integer minor units (paise). Safe to re-run.
create table if not exists kv_orders (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references kv_organisations(id), user_id uuid not null,
  product_id text not null, product_name text not null, posts int not null check (posts > 0), valid_days int not null check (valid_days > 0),
  amount_paise bigint not null check (amount_paise > 0), currency text not null default 'INR',
  tax jsonb, status text not null default 'created' check (status in ('created','paid','failed','refunded')),
  rzp_order_id text unique, rzp_payment_id text unique, receipt text unique, invoice_no text unique,
  created_at timestamptz not null default now(), paid_at timestamptz, refunded_at timestamptz, meta jsonb);
create index if not exists kv_orders_org on kv_orders(org_id, created_at desc);
create table if not exists kv_webhook_events (id text primary key, type text not null, payload jsonb, received_at timestamptz not null default now(), processed_at timestamptz, result text);
create sequence if not exists kv_invoice_seq;
alter table kv_orders enable row level security; alter table kv_webhook_events enable row level security;
drop policy if exists kv_p_orders on kv_orders; create policy kv_p_orders on kv_orders for select to authenticated using (kv_is_member(org_id));

-- Mark an order paid and grant the purchased posts, exactly once, only if Razorpay's amount and currency match our order.
create or replace function kv_fulfil_order(p_rzp_order text, p_payment text, p_amount bigint, p_currency text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o kv_orders; inv text;
begin
  select * into o from kv_orders where rzp_order_id = p_rzp_order for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_order'); end if;
  if o.status = 'paid' then return jsonb_build_object('ok', true, 'already', true, 'order_id', o.id); end if;
  if o.status = 'refunded' then return jsonb_build_object('ok', false, 'error', 'refunded'); end if;
  if o.amount_paise <> p_amount or o.currency <> upper(coalesce(p_currency, 'INR')) then
    update kv_orders set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('mismatch', jsonb_build_object('amount', p_amount, 'currency', p_currency, 'payment', p_payment)) where id = o.id;
    insert into kv_fraud_signals(org_id, kind, detail) values (o.org_id, 'payment_amount_mismatch', jsonb_build_object('order', o.id, 'paid', p_amount, 'expected', o.amount_paise));
    return jsonb_build_object('ok', false, 'error', 'amount_mismatch'); end if;
  inv := 'KV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('kv_invoice_seq')::text, 6, '0');
  update kv_orders set status = 'paid', rzp_payment_id = p_payment, paid_at = now(), invoice_no = inv where id = o.id;
  insert into kv_entitlements(org_id, kind, quantity, expires_at, order_ref) values (o.org_id, 'purchased', o.posts, now() + make_interval(days => o.valid_days), o.id::text) on conflict (order_ref) do nothing;
  insert into kv_audit_logs(actor_id, action, target, detail) values (o.user_id, 'payment_received', o.id::text, jsonb_build_object('amount_paise', p_amount, 'product', o.product_id));
  return jsonb_build_object('ok', true, 'order_id', o.id, 'invoice_no', inv);
end $$;

-- A refund removes the posts that have not been used yet.
create or replace function kv_refund_order(p_payment text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o kv_orders; e kv_entitlements;
begin
  select * into o from kv_orders where rzp_payment_id = p_payment for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_payment'); end if;
  if o.status = 'refunded' then return jsonb_build_object('ok', true, 'already', true); end if;
  update kv_orders set status = 'refunded', refunded_at = now() where id = o.id;
  select * into e from kv_entitlements where order_ref = o.id::text for update;
  if found then if e.used = 0 then delete from kv_entitlements where id = e.id; else update kv_entitlements set quantity = e.used where id = e.id; end if; end if;
  insert into kv_audit_logs(actor_id, action, target, detail) values (o.user_id, 'payment_refunded', o.id::text, jsonb_build_object('payment', p_payment));
  return jsonb_build_object('ok', true, 'order_id', o.id);
end $$;
revoke all on function kv_fulfil_order(text,text,bigint,text), kv_refund_order(text) from public, anon, authenticated;

-- Plans: whole-pack purchases of publishing credits. Only what is built today is listed. Nothing renews automatically.
insert into kv_settings(key, value) values
 ('plans', '[{"id":"single","name":"Single Job","price_paise":19900,"posts":1,"valid_days":30,"kinds":["employer","agency"],"note":"One vacancy, live for 30 days."},{"id":"growth","name":"Growth pack","price_paise":69900,"posts":5,"valid_days":60,"kinds":["employer","agency"],"note":"5 vacancies. Use them within 60 days."},{"id":"business","name":"Business pack","price_paise":149900,"posts":20,"valid_days":90,"kinds":["employer","agency"],"note":"20 vacancies. Use them within 90 days."},{"id":"agency","name":"Agency pack","price_paise":299900,"posts":60,"valid_days":90,"kinds":["agency"],"note":"60 vacancies for agencies and recruiters. Use them within 90 days."}]'),
 ('tax', '{"enabled": false, "rate_percent": 18, "inclusive": true, "legal_name": "", "gstin": "", "address": ""}')
on conflict (key) do update set value = excluded.value where kv_settings.key = 'plans' and kv_settings.value::text like '%"enterprise"%' or kv_settings.key = 'plans' and kv_settings.value::text like '%"Growth","price_paise":69900,"period"%';

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename); execute format('grant select on public.%I to anon, authenticated', t.tablename); end loop;
  grant usage, select on sequence kv_invoice_seq to service_role;
  grant execute on function kv_fulfil_order(text,text,bigint,text), kv_refund_order(text) to service_role;
end $$;

-- Kivora patch 13: Kivora Promote (advertising). Safe to re-run. Money in integer paise.
-- Rollback note: this patch only ADDS tables/columns/functions. To roll back, drop the kv_ad_* / kv_campaign* / kv_advertisers objects; kv_orders keeps working for job packs.
alter table kv_profiles drop constraint if exists kv_profiles_role_check;
alter table kv_profiles add constraint kv_profiles_role_check check (role in ('candidate','employer','agency','advertiser','admin'));

create table if not exists kv_advertisers (
  id uuid primary key default gen_random_uuid(), user_id uuid not null unique, kind text not null default 'business' check (kind in ('individual','business')),
  business_name text not null, contact_name text not null, country text not null, city text, address text, tax_id text, website text,
  status text not null default 'active' check (status in ('active','suspended')), verified boolean not null default false, status_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table if not exists kv_ad_placements (
  id text primary key, name text not null, description text, model text not null default 'fixed_daily' check (model in ('fixed_daily')),
  price_per_day_paise bigint not null check (price_per_day_paise > 0), min_days int not null default 3 check (min_days >= 1), max_days int not null default 30,
  max_concurrent int not null default 3 check (max_concurrent >= 1), enabled boolean not null default true, sort int not null default 0, updated_at timestamptz not null default now());
insert into kv_ad_placements(id, name, description, price_per_day_paise, min_days, max_days, max_concurrent, sort) values
 ('jobs_top', 'Sponsored card in job search', 'One clearly labelled "Sponsored" card shown above job search results. It never changes the order of organic results.', 14900, 3, 30, 4, 1),
 ('home_banner', 'Homepage sponsored strip', 'A clearly labelled "Sponsored" strip on the homepage, below the browse sections.', 24900, 3, 30, 3, 2)
on conflict (id) do nothing;
insert into kv_settings(key, value) values ('ads', '{"enabled": true, "discount_pct": 0, "discount_label": "", "policy_url": "/advertising-policy"}') on conflict (key) do nothing;

create table if not exists kv_campaigns (
  id uuid primary key default gen_random_uuid(), advertiser_id uuid not null references kv_advertisers(id),
  name text not null, objective text not null default 'awareness' check (objective in ('awareness','traffic','hiring_brand')), description text,
  placement_id text not null references kv_ad_placements(id), headline text not null, body text, cta_label text not null default 'Learn more',
  dest_url text not null, creative_path text, start_date date not null, days int not null check (days > 0), end_date date not null, tz text not null default 'Asia/Kolkata',
  targeting jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','pending_payment','payment_failed','pending_approval','changes_requested','approved','paused','rejected','cancelled','refunded')),
  paused_by text, paid boolean not null default false, price jsonb, amount_paise bigint, currency text not null default 'INR', current_order_id uuid,
  review_note text, reviewed_by uuid, reviewed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists kv_campaigns_adv on kv_campaigns(advertiser_id, created_at desc);
create index if not exists kv_campaigns_serve on kv_campaigns(placement_id, status, start_date, end_date);
create table if not exists kv_campaign_events (id bigserial primary key, campaign_id uuid not null references kv_campaigns(id), actor_id uuid, actor_kind text, from_status text, to_status text, note text, created_at timestamptz not null default now());
create index if not exists kv_campaign_events_c on kv_campaign_events(campaign_id, created_at);
create table if not exists kv_ad_events (
  id bigserial primary key, campaign_id uuid not null references kv_campaigns(id), kind text not null check (kind in ('impression','click')), visitor text not null, bucket bigint not null,
  created_at timestamptz not null default now(), unique (campaign_id, kind, visitor, bucket));
create index if not exists kv_ad_events_c on kv_ad_events(campaign_id, kind, created_at);

-- Orders become generic: a job-post pack (org) or a campaign (advertiser).
alter table kv_orders alter column org_id drop not null;
alter table kv_orders add column if not exists kind text not null default 'posts';
alter table kv_orders add column if not exists campaign_id uuid references kv_campaigns(id);
alter table kv_orders add column if not exists advertiser_id uuid references kv_advertisers(id);
alter table kv_orders drop constraint if exists kv_orders_posts_check; alter table kv_orders add constraint kv_orders_posts_check check (posts >= 0);
alter table kv_orders drop constraint if exists kv_orders_valid_days_check; alter table kv_orders add constraint kv_orders_valid_days_check check (valid_days >= 0);
create index if not exists kv_orders_adv on kv_orders(advertiser_id, created_at desc);

create or replace function kv_is_advertiser(p_adv uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from kv_advertisers where id = p_adv and user_id = auth.uid()) $$;
alter table kv_advertisers enable row level security; alter table kv_ad_placements enable row level security; alter table kv_campaigns enable row level security; alter table kv_campaign_events enable row level security; alter table kv_ad_events enable row level security;
drop policy if exists kv_p_adv on kv_advertisers; create policy kv_p_adv on kv_advertisers for select to authenticated using (user_id = auth.uid());
drop policy if exists kv_p_plc on kv_ad_placements; create policy kv_p_plc on kv_ad_placements for select to anon, authenticated using (enabled);
drop policy if exists kv_p_camp on kv_campaigns; create policy kv_p_camp on kv_campaigns for select to authenticated using (kv_is_advertiser(advertiser_id));
drop policy if exists kv_p_campev on kv_campaign_events; create policy kv_p_campev on kv_campaign_events for select to authenticated using (exists (select 1 from kv_campaigns c where c.id = campaign_id and kv_is_advertiser(c.advertiser_id)));
drop policy if exists kv_p_adev on kv_ad_events; create policy kv_p_adev on kv_ad_events for select to authenticated using (exists (select 1 from kv_campaigns c where c.id = campaign_id and kv_is_advertiser(c.advertiser_id)));
drop policy if exists kv_p_orders_adv on kv_orders; create policy kv_p_orders_adv on kv_orders for select to authenticated using (advertiser_id is not null and kv_is_advertiser(advertiser_id));

create or replace function kv_ad_local_today(p_tz text) returns date language sql stable as $$ select (now() at time zone coalesce(p_tz, 'UTC'))::date $$;

-- Status changes happen only here, only along allowed edges, each one recorded.
create or replace function kv_campaign_set_status(p_campaign uuid, p_to text, p_actor uuid, p_kind text, p_note text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare c kv_campaigns; ok boolean := false;
begin
  select * into c from kv_campaigns where id = p_campaign for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_kind = 'advertiser' then
    ok := (c.status in ('draft','pending_payment','payment_failed','changes_requested') and p_to in ('cancelled'))
       or (c.status in ('pending_payment','payment_failed') and p_to = 'draft')
       or (c.status = 'approved' and p_to = 'paused')
       or (c.status = 'paused' and c.paused_by = 'advertiser' and p_to = 'approved')
       or (c.status in ('approved','paused','pending_approval') and p_to = 'cancelled');
  elsif p_kind = 'admin' then
    ok := (c.status = 'pending_approval' and p_to in ('approved','rejected','changes_requested'))
       or (c.status = 'approved' and p_to in ('paused','cancelled'))
       or (c.status = 'paused' and p_to in ('approved','cancelled'));
    if p_to in ('rejected','changes_requested','paused') and coalesce(trim(p_note), '') = '' then return jsonb_build_object('ok', false, 'error', 'note_required'); end if;
  elsif p_kind = 'system' then
    ok := (c.status = 'pending_payment' and p_to in ('pending_approval','payment_failed')) or (c.status in ('approved','paused','pending_approval') and p_to = 'refunded');
  end if;
  if not ok then return jsonb_build_object('ok', false, 'error', 'bad_transition', 'from', c.status, 'to', p_to); end if;
  update kv_campaigns set status = p_to, updated_at = now(),
    paused_by = case when p_to = 'paused' then p_kind else null end,
    review_note = case when p_kind = 'admin' then p_note else review_note end,
    reviewed_by = case when p_kind = 'admin' then p_actor else reviewed_by end, reviewed_at = case when p_kind = 'admin' then now() else reviewed_at end
  where id = c.id;
  insert into kv_campaign_events(campaign_id, actor_id, actor_kind, from_status, to_status, note) values (c.id, p_actor, p_kind, c.status, p_to, p_note);
  return jsonb_build_object('ok', true, 'from', c.status, 'to', p_to);
end $$;

-- Draft -> checkout. Validates everything again on the server, checks capacity and freezes the price.
create or replace function kv_campaign_submit(p_campaign uuid, p_user uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare c kv_campaigns; a kv_advertisers; pl kv_ad_placements; busy int; base bigint; disc bigint := 0; cfg jsonb; pct numeric; nstat text;
begin
  select * into c from kv_campaigns where id = p_campaign for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into a from kv_advertisers where id = c.advertiser_id;
  if a.user_id <> p_user then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if a.status <> 'active' then return jsonb_build_object('ok', false, 'error', 'suspended'); end if;
  if c.status not in ('draft','changes_requested','payment_failed') then return jsonb_build_object('ok', false, 'error', 'bad_state'); end if;
  select * into pl from kv_ad_placements where id = c.placement_id and enabled;
  if not found then return jsonb_build_object('ok', false, 'error', 'placement_off'); end if;
  if c.days < pl.min_days or c.days > pl.max_days then return jsonb_build_object('ok', false, 'error', 'days_range', 'min', pl.min_days, 'max', pl.max_days); end if;
  if c.start_date < kv_ad_local_today(c.tz) then return jsonb_build_object('ok', false, 'error', 'start_past'); end if;
  if c.dest_url !~* '^https://[^\s/]+\.[^\s/]+' then return jsonb_build_object('ok', false, 'error', 'bad_url'); end if;
  if c.creative_path is null then return jsonb_build_object('ok', false, 'error', 'no_creative'); end if;
  if length(trim(c.headline)) < 5 then return jsonb_build_object('ok', false, 'error', 'headline'); end if;
  select count(*) into busy from kv_campaigns x where x.placement_id = c.placement_id and x.id <> c.id and x.start_date <= c.end_date and x.end_date >= c.start_date
    and (x.status in ('pending_approval','approved') or (x.status = 'pending_payment' and x.updated_at > now() - interval '2 hours'));
  if busy >= pl.max_concurrent then return jsonb_build_object('ok', false, 'error', 'no_capacity'); end if;
  base := pl.price_per_day_paise * c.days;
  select value into cfg from kv_settings where key = 'ads'; pct := greatest(0, least(90, coalesce((cfg->>'discount_pct')::numeric, 0)));
  disc := round(base * pct / 100);
  nstat := case when c.paid then 'pending_approval' else 'pending_payment' end;
  update kv_campaigns set status = nstat, updated_at = now(), price = jsonb_build_object('placement', pl.id, 'model', pl.model, 'price_per_day_paise', pl.price_per_day_paise, 'days', c.days, 'base_paise', base, 'discount_pct', pct, 'discount_paise', disc, 'net_paise', base - disc, 'label', coalesce(cfg->>'discount_label', '')),
    amount_paise = base - disc, review_note = case when c.paid then null else review_note end where id = c.id;
  insert into kv_campaign_events(campaign_id, actor_id, actor_kind, from_status, to_status) values (c.id, p_user, 'advertiser', c.status, nstat);
  return jsonb_build_object('ok', true, 'status', nstat);
end $$;

-- Payments: extend fulfilment and refund for campaign orders.
create or replace function kv_fulfil_order(p_rzp_order text, p_payment text, p_amount bigint, p_currency text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o kv_orders; inv text; c kv_campaigns;
begin
  select * into o from kv_orders where rzp_order_id = p_rzp_order for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_order'); end if;
  if o.status = 'paid' then return jsonb_build_object('ok', true, 'already', true, 'order_id', o.id); end if;
  if o.status = 'refunded' then return jsonb_build_object('ok', false, 'error', 'refunded'); end if;
  if o.amount_paise <> p_amount or o.currency <> upper(coalesce(p_currency, 'INR')) then
    update kv_orders set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('mismatch', jsonb_build_object('amount', p_amount, 'currency', p_currency, 'payment', p_payment)) where id = o.id;
    insert into kv_fraud_signals(org_id, kind, detail) values (o.org_id, 'payment_amount_mismatch', jsonb_build_object('order', o.id, 'paid', p_amount, 'expected', o.amount_paise));
    return jsonb_build_object('ok', false, 'error', 'amount_mismatch'); end if;
  inv := 'KV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('kv_invoice_seq')::text, 6, '0');
  update kv_orders set status = 'paid', rzp_payment_id = p_payment, paid_at = now(), invoice_no = inv where id = o.id;
  if o.kind = 'campaign' then
    select * into c from kv_campaigns where id = o.campaign_id for update;
    if found and c.status = 'pending_payment' and c.current_order_id = o.id then
      update kv_campaigns set paid = true where id = c.id;
      perform kv_campaign_set_status(c.id, 'pending_approval', o.user_id, 'system', 'Payment verified');
      insert into kv_notifications(user_id, title, body, href) values (o.user_id, 'Payment verified', 'Your campaign is now in review. It cannot run before approval.', '/advertise/campaigns/' || c.id);
    else
      insert into kv_fraud_signals(org_id, kind, detail) values (null, 'paid_stale_campaign_order', jsonb_build_object('order', o.id, 'campaign', o.campaign_id));
      update kv_orders set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('needs_attention', 'paid but campaign changed or cancelled; review for refund') where id = o.id;
    end if;
  else
    insert into kv_entitlements(org_id, kind, quantity, expires_at, order_ref) values (o.org_id, 'purchased', o.posts, now() + make_interval(days => o.valid_days), o.id::text) on conflict (order_ref) do nothing;
  end if;
  insert into kv_audit_logs(actor_id, action, target, detail) values (o.user_id, 'payment_received', o.id::text, jsonb_build_object('amount_paise', p_amount, 'product', o.product_id, 'kind', o.kind));
  return jsonb_build_object('ok', true, 'order_id', o.id, 'invoice_no', inv, 'kind', o.kind);
end $$;

create or replace function kv_refund_order(p_payment text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o kv_orders; e kv_entitlements;
begin
  select * into o from kv_orders where rzp_payment_id = p_payment for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_payment'); end if;
  if o.status = 'refunded' then return jsonb_build_object('ok', true, 'already', true); end if;
  update kv_orders set status = 'refunded', refunded_at = now() where id = o.id;
  if o.kind = 'campaign' then
    update kv_campaigns set paid = false where id = o.campaign_id;
    perform kv_campaign_set_status(o.campaign_id, 'refunded', o.user_id, 'system', 'Payment refunded');
    insert into kv_notifications(user_id, title, body, href) values (o.user_id, 'Refund processed', 'Your campaign payment was refunded and the campaign stopped.', '/advertise/campaigns/' || o.campaign_id);
    update kv_campaigns set status = 'refunded', updated_at = now() where id = o.campaign_id and status in ('cancelled','rejected','changes_requested','payment_failed');
  else
    select * into e from kv_entitlements where order_ref = o.id::text for update;
    if found then if e.used = 0 then delete from kv_entitlements where id = e.id; else update kv_entitlements set quantity = e.used where id = e.id; end if; end if;
  end if;
  insert into kv_audit_logs(actor_id, action, target, detail) values (o.user_id, 'payment_refunded', o.id::text, jsonb_build_object('payment', p_payment, 'kind', o.kind));
  return jsonb_build_object('ok', true, 'order_id', o.id);
end $$;

-- Serving: only paid, approved, in-schedule, unpaused campaigns for the placement; fair random rotation.
create or replace function kv_serve_ads(p_placement text, p_country text, p_category text, p_limit int default 1) returns table (id uuid, headline text, body text, cta_label text, creative_path text, advertiser text)
language sql stable security definer set search_path = public as $$
  select c.id, c.headline, c.body, c.cta_label, c.creative_path, a.business_name
  from kv_campaigns c join kv_advertisers a on a.id = c.advertiser_id
  where c.placement_id = p_placement and c.status = 'approved' and c.paid and a.status = 'active'
    and kv_ad_local_today(c.tz) between c.start_date and c.end_date
    and (coalesce(jsonb_array_length(c.targeting->'countries'), 0) = 0 or c.targeting->'countries' ? upper(coalesce(p_country, '')))
    and (coalesce(jsonb_array_length(c.targeting->'categories'), 0) = 0 or c.targeting->'categories' ? coalesce(p_category, ''))
  order by random() limit greatest(1, least(p_limit, 5)) $$;
create or replace function kv_ad_eligible(p_campaign uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from kv_campaigns c join kv_advertisers a on a.id = c.advertiser_id where c.id = p_campaign and c.status = 'approved' and c.paid and a.status = 'active' and kv_ad_local_today(c.tz) between c.start_date and c.end_date) $$;
create or replace function kv_ad_record(p_campaign uuid, p_kind text, p_visitor text, p_bucket bigint) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_kind not in ('impression','click') or not kv_ad_eligible(p_campaign) then return false; end if;
  insert into kv_ad_events(campaign_id, kind, visitor, bucket) values (p_campaign, p_kind, p_visitor, p_bucket) on conflict do nothing;
  get diagnostics n = row_count; return n > 0;
end $$;
create or replace function kv_ad_stats(p_ids uuid[]) returns table (campaign_id uuid, impressions bigint, clicks bigint) language sql stable security definer set search_path = public as $$
  select c, count(*) filter (where e.kind = 'impression'), count(*) filter (where e.kind = 'click') from unnest(p_ids) c left join kv_ad_events e on e.campaign_id = c group by c $$;
create or replace function kv_ad_daily(p_campaign uuid, p_days int default 30) returns table (day date, impressions bigint, clicks bigint) language sql stable security definer set search_path = public as $$
  select created_at::date, count(*) filter (where kind = 'impression'), count(*) filter (where kind = 'click') from kv_ad_events where campaign_id = p_campaign and created_at > now() - make_interval(days => least(p_days, 120)) group by 1 order by 1 desc $$;

revoke all on function kv_campaign_set_status(uuid,text,uuid,text,text), kv_campaign_submit(uuid,uuid), kv_serve_ads(text,text,text,int), kv_ad_eligible(uuid), kv_ad_record(uuid,text,text,bigint), kv_ad_stats(uuid[]), kv_ad_daily(uuid,int), kv_fulfil_order(text,text,bigint,text), kv_refund_order(text) from public, anon, authenticated;

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename); execute format('grant select on public.%I to anon, authenticated', t.tablename); end loop;
  grant usage, select on all sequences in schema public to service_role;
  grant execute on function kv_campaign_set_status(uuid,text,uuid,text,text), kv_campaign_submit(uuid,uuid), kv_serve_ads(text,text,text,int), kv_ad_eligible(uuid), kv_ad_record(uuid,text,text,bigint), kv_ad_stats(uuid[]), kv_ad_daily(uuid,int), kv_fulfil_order(text,text,bigint,text), kv_refund_order(text), kv_ad_local_today(text) to service_role;
  revoke select on kv_ad_events from anon;
end $$;
-- Public bucket for approved ad images only (advertisers upload through the server).
do $$ begin insert into storage.buckets (id, name, public) values ('kv-ads', 'kv-ads', true) on conflict (id) do update set public = true;
exception when others then raise notice 'ads bucket step skipped: %', sqlerrm; end $$;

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

-- Kivora patch 19: email notifications. Safe to re-run. Only adds objects.
alter table kv_profiles add column if not exists email_optout boolean not null default false;
alter table kv_saved_searches add column if not exists last_emailed_at timestamptz not null default now();
create table if not exists kv_email_log (id bigserial primary key, user_id uuid, kind text not null, ok boolean not null default true, detail text, created_at timestamptz not null default now());
create index if not exists kv_email_log_day on kv_email_log(created_at); create index if not exists kv_email_log_user on kv_email_log(user_id, created_at);
alter table kv_email_log enable row level security;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop execute format('grant all on public.%I to service_role', t.tablename); end loop;
  grant usage, select on all sequences in schema public to service_role; revoke all on kv_email_log from anon, authenticated;
end $$;
notify pgrst, 'reload schema';

-- ===== 12_claims_stats.sql =====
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

-- ===== 13_local_press.sql =====
-- Kivora patch 22: Local Services (free marketplace), Press & Announcements (database-driven plans, coupons), advertiser categories, local ad placements.
-- Safe to re-run. Only adds objects (and one constraint on kv_orders.kind).

-- ===== Advertiser categories (institutions, brands, course creators, etc.) =====
alter table kv_advertisers add column if not exists category text;
alter table kv_advertisers drop constraint if exists kv_advertisers_category_check;
alter table kv_advertisers add constraint kv_advertisers_category_check check (category is null or category in ('brand','institution','course_creator','tools_hardware','finance_insurance','property','local_business','recruitment','other'));

-- ===== Guard: payments can only ever be for job packs, ad campaigns and press releases. Local Services can never be charged for. =====
alter table kv_orders add column if not exists press_id uuid;
alter table kv_orders drop constraint if exists kv_orders_kind_check;
alter table kv_orders add constraint kv_orders_kind_check check (kind in ('posts','campaign','press'));

-- ===== LOCAL SERVICES (free for seekers and providers, forever) =====
insert into kv_settings(key, value) values ('local', '{"free_forever": true, "fees": {"registration": 0, "listing": 0, "subscription": 0, "verification": 0, "booking_commission": 0}, "requests_per_day": 10}') on conflict (key) do nothing;
create or replace function kv_guard_local_free() returns trigger language plpgsql as $$
declare k text; v jsonb;
begin
  if new.key = 'local' then
    if coalesce((new.value->>'free_forever')::boolean, false) is not true then raise exception 'Local Services must stay free'; end if;
    for k, v in select * from jsonb_each(coalesce(new.value->'fees', '{}'::jsonb)) loop
      if v::text <> '0' then raise exception 'Local Services cannot have fees (%)', k; end if;
    end loop;
  end if; return new;
end $$;
drop trigger if exists kv_guard_local_free_t on kv_settings;
create trigger kv_guard_local_free_t before insert or update on kv_settings for each row execute function kv_guard_local_free();

create table if not exists kv_ls_categories (slug text primary key, name text not null, blurb text, sort int not null default 0, enabled boolean not null default true);
insert into kv_ls_categories(slug, name, blurb, sort) values
 ('electrician','Electrician','Wiring, fans, switches, inverters, repairs',1), ('plumber','Plumber','Leaks, taps, bathrooms, tanks, pipelines',2),
 ('carpenter','Carpenter','Furniture, doors, repairs, fittings',3), ('painter','Painter','Home painting, waterproofing, polish',4),
 ('ac-appliance-repair','AC & appliance repair','AC, fridge, washing machine, geyser',5), ('home-cleaning','Home cleaning','Deep cleaning, kitchens, bathrooms, sofas',6),
 ('pest-control','Pest control','Cockroach, termite, rodent, mosquito',7), ('mechanic','Mechanic','Two-wheeler and car repair, service',8),
 ('driver','Driver','Personal, outstation and delivery drivers',9), ('tutor','Tutor & trainer','Home tuition, music, languages, fitness',10),
 ('beauty-wellness','Beauty & wellness','Salon at home, mehendi, massage',11), ('cook-chef','Cook & chef','Home cooks, event catering',12),
 ('gardener','Gardener','Garden care, plants, landscaping',13), ('mason-contractor','Mason & contractor','Construction, tiling, renovation',14),
 ('tailor','Tailor','Stitching, alterations, boutique work',15), ('photographer','Photographer & videographer','Events, portraits, product shoots',16),
 ('movers','Movers & packers','Home and office shifting',17), ('caregiver','Caregiver & nanny','Child care, elder care, house help',18),
 ('it-support','Computer & phone repair','Laptop, mobile, Wi-Fi, CCTV setup',19), ('handyman','Handyman','Small jobs around the home',20)
on conflict (slug) do nothing;

create table if not exists kv_ls_providers (
  id uuid primary key default gen_random_uuid(), user_id uuid not null unique, slug text not null unique,
  display_name text not null, category_slug text not null references kv_ls_categories(slug), headline text not null, about text,
  city text not null, state text, country text not null, radius_km int not null default 10 check (radius_km between 1 and 500), years_exp int check (years_exp is null or years_exp between 0 and 70),
  languages text[] not null default '{}', phone text not null, rate_note text,
  status text not null default 'active' check (status in ('active','paused','removed')), badge text check (badge is null or badge in ('checked')),
  admin_note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists kv_ls_prov_search on kv_ls_providers(country, category_slug, status);
create index if not exists kv_ls_prov_city on kv_ls_providers(country, lower(city));

create table if not exists kv_ls_requests (
  id uuid primary key default gen_random_uuid(), provider_id uuid not null references kv_ls_providers(id), seeker_id uuid not null,
  message text not null, city text, preferred_date date,
  status text not null default 'pending' check (status in ('pending','accepted','declined','completed','cancelled')), decline_reason text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), responded_at timestamptz);
create unique index if not exists kv_ls_req_one_open on kv_ls_requests(provider_id, seeker_id) where status in ('pending','accepted');
create index if not exists kv_ls_req_prov on kv_ls_requests(provider_id, created_at desc);
create index if not exists kv_ls_req_seek on kv_ls_requests(seeker_id, created_at desc);

create table if not exists kv_ls_reviews (
  id uuid primary key default gen_random_uuid(), request_id uuid not null unique references kv_ls_requests(id), provider_id uuid not null references kv_ls_providers(id), seeker_id uuid not null,
  rating int not null check (rating between 1 and 5), comment text, status text not null default 'visible' check (status in ('visible','hidden')), created_at timestamptz not null default now());
create index if not exists kv_ls_rev_prov on kv_ls_reviews(provider_id, status, created_at desc);

create table if not exists kv_ls_reports (
  id uuid primary key default gen_random_uuid(), provider_id uuid not null references kv_ls_providers(id), reporter_id uuid not null, reason text not null,
  status text not null default 'open' check (status in ('open','resolved')), created_at timestamptz not null default now(), unique (provider_id, reporter_id));

alter table kv_ls_categories enable row level security; alter table kv_ls_providers enable row level security; alter table kv_ls_requests enable row level security; alter table kv_ls_reviews enable row level security; alter table kv_ls_reports enable row level security;
drop policy if exists kv_p_lsc on kv_ls_categories; create policy kv_p_lsc on kv_ls_categories for select to anon, authenticated using (enabled);
drop policy if exists kv_p_lsp on kv_ls_providers; create policy kv_p_lsp on kv_ls_providers for select to authenticated using (user_id = auth.uid());
drop policy if exists kv_p_lsr on kv_ls_requests; create policy kv_p_lsr on kv_ls_requests for select to authenticated using (seeker_id = auth.uid() or provider_id in (select id from kv_ls_providers where user_id = auth.uid()));

create or replace function kv_ls_search(p_country text, p_city text, p_cat text, p_q text, p_sort text, p_limit int, p_offset int)
returns table (id uuid, slug text, display_name text, category_slug text, headline text, city text, state text, country text, years_exp int, languages text[], badge text, rating_avg numeric, rating_n bigint, completed_n bigint, total bigint)
language sql stable security definer set search_path = public as $$
  with s as (
    select p.*, coalesce(r.n, 0) rn, r.a ra, coalesce(c.n, 0) cn
    from kv_ls_providers p
    left join lateral (select count(*) n, avg(v.rating) a from kv_ls_reviews v where v.provider_id = p.id and v.status = 'visible') r on true
    left join lateral (select count(*) n from kv_ls_requests q where q.provider_id = p.id and q.status = 'completed') c on true
    where p.status = 'active' and (nullif(p_country, '') is null or p.country = p_country) and (nullif(p_cat, '') is null or p.category_slug = p_cat)
      and (nullif(p_city, '') is null or lower(p.city) = lower(p_city))
      and (nullif(p_q, '') is null or p.display_name ilike '%' || p_q || '%' or p.headline ilike '%' || p_q || '%' or p.about ilike '%' || p_q || '%'))
  select s.id, s.slug, s.display_name, s.category_slug, s.headline, s.city, s.state, s.country, s.years_exp, s.languages, s.badge, round(s.ra, 1), s.rn, s.cn, count(*) over ()
  from s
  order by case when p_sort = 'new' then extract(epoch from s.created_at) end desc nulls last,
           case when p_sort = 'experience' then s.years_exp end desc nulls last,
           ((coalesce(s.ra, 0) * s.rn + 4 * 3) / (s.rn + 3)) desc, s.rn desc, s.created_at desc
  limit greatest(1, least(p_limit, 50)) offset greatest(p_offset, 0) $$;

create or replace function kv_ls_category_counts(p_country text) returns table (slug text, n bigint) language sql stable security definer set search_path = public as $$
  select category_slug, count(*) from kv_ls_providers where status = 'active' and (nullif(p_country, '') is null or country = p_country) group by 1 $$;
create or replace function kv_ls_city_counts(p_country text) returns table (city text, country text, n bigint) language sql stable security definer set search_path = public as $$
  select min(city), country, count(*) from kv_ls_providers where status = 'active' and (nullif(p_country, '') is null or country = p_country) group by lower(city), country order by 3 desc limit 24 $$;
create or replace function kv_ls_provider_summary(p_provider uuid) returns table (rating_avg numeric, rating_n bigint, completed_n bigint, requests_n bigint, responded_n bigint) language sql stable security definer set search_path = public as $$
  select (select round(avg(rating), 1) from kv_ls_reviews where provider_id = p_provider and status = 'visible'), (select count(*) from kv_ls_reviews where provider_id = p_provider and status = 'visible'),
    (select count(*) from kv_ls_requests where provider_id = p_provider and status = 'completed'),
    (select count(*) from kv_ls_requests where provider_id = p_provider and created_at < now() - interval '3 days'),
    (select count(*) from kv_ls_requests where provider_id = p_provider and created_at < now() - interval '3 days' and responded_at is not null) $$;

create or replace function kv_ls_request_create(p_provider uuid, p_seeker uuid, p_message text, p_city text, p_date date) returns jsonb language plpgsql security definer set search_path = public as $$
declare pr kv_ls_providers; cap int; rid uuid;
begin
  select * into pr from kv_ls_providers where id = p_provider;
  if not found or pr.status <> 'active' then return jsonb_build_object('ok', false, 'error', 'unavailable'); end if;
  if pr.user_id = p_seeker then return jsonb_build_object('ok', false, 'error', 'own'); end if;
  select coalesce((value->>'requests_per_day')::int, 10) into cap from kv_settings where key = 'local'; cap := coalesce(cap, 10);
  if (select count(*) from kv_ls_requests where seeker_id = p_seeker and created_at > now() - interval '24 hours') >= cap then return jsonb_build_object('ok', false, 'error', 'daily_limit'); end if;
  if exists (select 1 from kv_ls_requests where provider_id = p_provider and seeker_id = p_seeker and status in ('pending','accepted')) then return jsonb_build_object('ok', false, 'error', 'already_open'); end if;
  insert into kv_ls_requests(provider_id, seeker_id, message, city, preferred_date) values (p_provider, p_seeker, p_message, p_city, p_date) returning id into rid;
  insert into kv_notifications(user_id, title, body, href) values (pr.user_id, 'New service request', left(p_message, 120), '/local/dashboard');
  return jsonb_build_object('ok', true, 'id', rid, 'provider_user', pr.user_id);
end $$;

create or replace function kv_ls_request_set(p_req uuid, p_user uuid, p_to text, p_reason text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r kv_ls_requests; pr kv_ls_providers; is_prov boolean; is_seek boolean; ok boolean := false;
begin
  select * into r from kv_ls_requests where id = p_req for update; if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into pr from kv_ls_providers where id = r.provider_id; is_prov := pr.user_id = p_user; is_seek := r.seeker_id = p_user;
  if not (is_prov or is_seek) then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_to in ('accepted','declined') and is_prov and r.status = 'pending' then ok := true;
  elsif p_to = 'completed' and r.status = 'accepted' then ok := true;
  elsif p_to = 'cancelled' and r.status in ('pending','accepted') and (is_seek or (is_prov and r.status = 'accepted')) then ok := true; end if;
  if not ok then return jsonb_build_object('ok', false, 'error', 'bad_transition'); end if;
  update kv_ls_requests set status = p_to, decline_reason = case when p_to = 'declined' then p_reason else decline_reason end, updated_at = now(), responded_at = coalesce(responded_at, case when is_prov then now() end) where id = r.id;
  insert into kv_notifications(user_id, title, body, href) values (case when is_prov then r.seeker_id else pr.user_id end,
    case p_to when 'accepted' then pr.display_name || ' accepted your request' when 'declined' then pr.display_name || ' could not take your request' when 'completed' then 'Job marked as done' else 'Request cancelled' end,
    case p_to when 'accepted' then 'Their phone number is now visible in your requests.' when 'completed' then 'You can now leave a review.' else p_reason end, case when is_prov then '/local/requests' else '/local/dashboard' end);
  return jsonb_build_object('ok', true, 'seeker_id', r.seeker_id, 'provider_user', pr.user_id, 'provider_name', pr.display_name);
end $$;

-- ===== PRESS & ANNOUNCEMENTS =====
create table if not exists kv_press_plans (
  code text primary key check (code ~ '^[a-z0-9-]{2,30}$'), name text not null, tagline text, description text,
  price_paise bigint not null default 0 check (price_paise >= 0), currency text not null default 'INR',
  active boolean not null default true, highlight boolean not null default false, sort int not null default 0,
  max_per_month int check (max_per_month is null or max_per_month > 0), visible_days int not null default 365 check (visible_days > 0),
  featured_days int not null default 0 check (featured_days >= 0), homepage_days int not null default 0 check (homepage_days >= 0),
  priority_review boolean not null default false, analytics text not null default 'views' check (analytics in ('views','full')), max_words int not null default 600 check (max_words between 100 and 5000),
  cta_label text, updated_at timestamptz not null default now());
create table if not exists kv_press_benefits (id uuid primary key default gen_random_uuid(), label text not null, detail text, sort int not null default 0, active boolean not null default true);
create table if not exists kv_press_plan_benefits (plan_code text not null references kv_press_plans(code) on delete cascade, benefit_id uuid not null references kv_press_benefits(id) on delete cascade, included boolean not null default true, note text, primary key (plan_code, benefit_id));
create table if not exists kv_press_coupons (
  code text primary key check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,24}$'), label text, percent_off int check (percent_off between 1 and 100), amount_off_paise bigint check (amount_off_paise > 0),
  plan_codes text[] not null default '{}', valid_from date, valid_to date, max_redemptions int check (max_redemptions is null or max_redemptions > 0), redeemed int not null default 0,
  active boolean not null default true, created_at timestamptz not null default now(), check ((percent_off is not null) <> (amount_off_paise is not null)));
create table if not exists kv_press_releases (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, org_id uuid references kv_organisations(id), plan_code text not null references kv_press_plans(code),
  terms jsonb not null, price jsonb not null, amount_paise bigint not null default 0, coupon_code text, slug text not null unique,
  title text not null, summary text not null, body text not null, org_name text not null, website text, category text not null, city text, country text, contact_email text not null,
  status text not null default 'pending' check (status in ('awaiting_payment','pending','approved','rejected','withdrawn','refunded')), paid boolean not null default false, order_id uuid,
  review_note text, reviewed_by uuid, reviewed_at timestamptz, published_at timestamptz, expires_at timestamptz, featured_until timestamptz, homepage_until timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists kv_press_rel_list on kv_press_releases(status, published_at desc);
create index if not exists kv_press_rel_user on kv_press_releases(user_id, created_at desc);
create table if not exists kv_press_redemptions (release_id uuid primary key references kv_press_releases(id), code text not null references kv_press_coupons(code), user_id uuid not null, discount_paise bigint not null, created_at timestamptz not null default now());
create unique index if not exists kv_press_red_user on kv_press_redemptions(code, user_id);
create table if not exists kv_press_views (release_id uuid not null references kv_press_releases(id) on delete cascade, visitor text not null, day date not null default current_date, primary key (release_id, visitor, day));
create table if not exists kv_press_clicks (release_id uuid not null references kv_press_releases(id) on delete cascade, visitor text not null, day date not null default current_date, primary key (release_id, visitor, day));

alter table kv_press_plans enable row level security; alter table kv_press_benefits enable row level security; alter table kv_press_plan_benefits enable row level security; alter table kv_press_coupons enable row level security;
alter table kv_press_releases enable row level security; alter table kv_press_redemptions enable row level security; alter table kv_press_views enable row level security; alter table kv_press_clicks enable row level security;
drop policy if exists kv_p_ppl on kv_press_plans; create policy kv_p_ppl on kv_press_plans for select to anon, authenticated using (active);
drop policy if exists kv_p_pbn on kv_press_benefits; create policy kv_p_pbn on kv_press_benefits for select to anon, authenticated using (active);
drop policy if exists kv_p_ppb on kv_press_plan_benefits; create policy kv_p_ppb on kv_press_plan_benefits for select to anon, authenticated using (true);
drop policy if exists kv_p_prel on kv_press_releases; create policy kv_p_prel on kv_press_releases for select to anon, authenticated using (status = 'approved' and expires_at > now());
drop policy if exists kv_p_prel_own on kv_press_releases; create policy kv_p_prel_own on kv_press_releases for select to authenticated using (user_id = auth.uid());

-- Seed plans. Admin can change everything in /admin/press. These rows are only starting values.
insert into kv_press_plans(code, name, tagline, description, price_paise, sort, max_per_month, visible_days, featured_days, homepage_days, priority_review, analytics, highlight, cta_label) values
 ('free', 'Community', 'Share your news, free', 'A reviewed release page in the Kivora newsroom. Good for hiring news, events and small announcements.', 0, 1, 2, 60, 0, 0, false, 'views', false, 'Submit free'),
 ('standard', 'Standard', 'A lasting, searchable page', 'A permanent-feeling release page with full analytics and a full year in the newsroom.', 99900, 2, null, 365, 0, 0, false, 'full', false, 'Choose Standard'),
 ('featured', 'Featured', 'Pinned at the top of the newsroom', 'Everything in Standard, pinned at the top of the newsroom for a week, with faster review.', 249900, 3, null, 365, 7, 0, true, 'full', true, 'Choose Featured'),
 ('premium', 'Premium Visibility', 'Newsroom and homepage', 'Everything in Featured, plus a place on the Kivora homepage and a longer feature period.', 599900, 4, null, 730, 21, 14, true, 'full', false, 'Choose Premium')
on conflict (code) do nothing;
do $$ declare i int := 0; labels text[] := array[
  'Dedicated, shareable press release page','Listed in the searchable Kivora newsroom','Search-engine friendly page with proper metadata','Share buttons for WhatsApp, LinkedIn, X and Facebook',
  'Your organisation name and website link on the page','Submission tracking and editorial review','Views and link-click analytics','Pinned at the top of the newsroom (featured)','Placement on the Kivora homepage','Faster editorial review'];
  details text[] := array['A clean page with its own web address.','Visitors can find it by search and category.','Title, description and structured data for search engines. Search ranking itself is never guaranteed.','Opens the share screen of each network.','Links are marked nofollow, so they are for readers, not for search ranking.','See pending, approved or rejected, with the reviewer note.','Views for every plan; link clicks and a daily chart on paid plans.','Duration depends on the plan.','Duration depends on the plan.','Your release is reviewed ahead of standard submissions.'];
begin
  if not exists (select 1 from kv_press_benefits) then
    for i in 1..array_length(labels, 1) loop insert into kv_press_benefits(label, detail, sort) values (labels[i], details[i], i); end loop;
    insert into kv_press_plan_benefits(plan_code, benefit_id, included, note)
    select p.code, b.id, case b.sort when 1 then true when 2 then true when 3 then true when 4 then true when 5 then true when 6 then true when 7 then true
      when 8 then p.featured_days > 0 when 9 then p.homepage_days > 0 when 10 then p.priority_review end,
      case when b.sort = 7 and p.code = 'free' then 'Views only' when b.sort = 8 and p.featured_days > 0 then p.featured_days || ' days' when b.sort = 9 and p.homepage_days > 0 then p.homepage_days || ' days' end
    from kv_press_plans p cross join kv_press_benefits b on conflict do nothing;
  end if; end $$;

-- Quote: the one place where price, discount and limits are decided.
create or replace function kv_press_quote(p_plan text, p_code text, p_user uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare pl kv_press_plans; cp kv_press_coupons; disc bigint := 0; used int; v_code text := upper(trim(coalesce(p_code, '')));
begin
  select * into pl from kv_press_plans where kv_press_plans.code = p_plan and active; if not found then return jsonb_build_object('ok', false, 'error', 'plan_unavailable'); end if;
  if pl.max_per_month is not null then
    select count(*) into used from kv_press_releases where user_id = p_user and plan_code = pl.code and status not in ('rejected','withdrawn') and created_at >= date_trunc('month', now());
    if used >= pl.max_per_month then return jsonb_build_object('ok', false, 'error', 'limit_reached', 'limit', pl.max_per_month); end if;
  end if;
  if v_code <> '' then
    if pl.price_paise = 0 then return jsonb_build_object('ok', false, 'error', 'coupon_not_needed'); end if;
    select * into cp from kv_press_coupons c where c.code = v_code and c.active and (c.valid_from is null or c.valid_from <= current_date) and (c.valid_to is null or c.valid_to >= current_date)
      and (cardinality(c.plan_codes) = 0 or pl.code = any(c.plan_codes)) and (c.max_redemptions is null or c.redeemed < c.max_redemptions)
      and not exists (select 1 from kv_press_redemptions r where r.code = c.code and r.user_id = p_user);
    if not found then return jsonb_build_object('ok', false, 'error', 'coupon_invalid'); end if;
    disc := case when cp.percent_off is not null then round(pl.price_paise * cp.percent_off / 100.0) else least(pl.price_paise, cp.amount_off_paise) end;
  end if;
  return jsonb_build_object('ok', true, 'plan', pl.code, 'base_paise', pl.price_paise, 'discount_paise', disc, 'net_paise', pl.price_paise - disc, 'coupon', nullif(v_code, ''), 'coupon_label', cp.label);
end $$;

-- Create a release. Terms and price are frozen on the row so later plan edits never change what the customer bought.
create or replace function kv_press_create(p_user uuid, p_org uuid, p_plan text, p_code text, p_f jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare q jsonb; pl kv_press_plans; rid uuid; net bigint; st text;
begin
  perform pg_advisory_xact_lock(hashtext('press:' || p_user::text));
  q := kv_press_quote(p_plan, p_code, p_user); if not (q->>'ok')::boolean then return q; end if;
  select * into pl from kv_press_plans where code = p_plan; net := (q->>'net_paise')::bigint;
  if p_org is not null and not exists (select 1 from kv_org_members where org_id = p_org and user_id = p_user) then p_org := null; end if;
  st := case when net > 0 then 'awaiting_payment' else 'pending' end;
  insert into kv_press_releases(user_id, org_id, plan_code, terms, price, amount_paise, coupon_code, slug, title, summary, body, org_name, website, category, city, country, contact_email, status)
  values (p_user, p_org, pl.code, jsonb_build_object('name', pl.name, 'visible_days', pl.visible_days, 'featured_days', pl.featured_days, 'homepage_days', pl.homepage_days, 'priority_review', pl.priority_review, 'analytics', pl.analytics),
    q - 'ok', net, q->>'coupon', p_f->>'slug', p_f->>'title', p_f->>'summary', p_f->>'body', p_f->>'org_name', nullif(p_f->>'website', ''), p_f->>'category', nullif(p_f->>'city', ''), nullif(p_f->>'country', ''), p_f->>'contact_email', st)
  returning id into rid;
  if net = 0 and q->>'coupon' is not null then
    insert into kv_press_redemptions(release_id, code, user_id, discount_paise) values (rid, q->>'coupon', p_user, (q->>'discount_paise')::bigint);
    update kv_press_coupons set redeemed = redeemed + 1 where code = q->>'coupon';
  end if;
  return jsonb_build_object('ok', true, 'id', rid, 'status', st, 'net_paise', net);
end $$;

create or replace function kv_press_set_status(p_id uuid, p_to text, p_admin uuid, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r kv_press_releases; t jsonb; ok boolean := false;
begin
  select * into r from kv_press_releases where id = p_id for update; if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if; t := r.terms;
  if r.status = 'pending' and p_to in ('approved','rejected') then ok := true; elsif r.status = 'approved' and p_to = 'withdrawn' then ok := true; end if;
  if not ok then return jsonb_build_object('ok', false, 'error', 'bad_transition'); end if;
  if p_to = 'approved' then
    update kv_press_releases set status = 'approved', published_at = now(), expires_at = now() + make_interval(days => (t->>'visible_days')::int),
      featured_until = case when (t->>'featured_days')::int > 0 then now() + make_interval(days => (t->>'featured_days')::int) end,
      homepage_until = case when (t->>'homepage_days')::int > 0 then now() + make_interval(days => (t->>'homepage_days')::int) end,
      review_note = p_note, reviewed_by = p_admin, reviewed_at = now(), updated_at = now() where id = r.id;
  else update kv_press_releases set status = p_to, review_note = p_note, reviewed_by = p_admin, reviewed_at = now(), updated_at = now(), featured_until = null, homepage_until = null where id = r.id; end if;
  insert into kv_audit_logs(actor_id, action, target, detail) values (p_admin, 'press_' || p_to, r.id::text, jsonb_build_object('note', p_note, 'paid', r.paid));
  return jsonb_build_object('ok', true, 'user_id', r.user_id, 'title', r.title, 'paid', r.paid, 'slug', r.slug, 'order_id', r.order_id);
end $$;

create or replace function kv_press_record(p_id uuid, p_kind text, p_visitor text) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from kv_press_releases where id = p_id and status = 'approved') then return false; end if;
  if p_kind = 'view' then insert into kv_press_views(release_id, visitor) values (p_id, p_visitor) on conflict do nothing; else insert into kv_press_clicks(release_id, visitor) values (p_id, p_visitor) on conflict do nothing; end if;
  get diagnostics n = row_count; return n > 0;
end $$;
create or replace function kv_press_stats(p_id uuid) returns table (views_total bigint, views_7d bigint, clicks_total bigint, clicks_7d bigint) language sql stable security definer set search_path = public as $$
  select (select count(*) from kv_press_views where release_id = p_id), (select count(*) from kv_press_views where release_id = p_id and day > current_date - 7),
         (select count(*) from kv_press_clicks where release_id = p_id), (select count(*) from kv_press_clicks where release_id = p_id and day > current_date - 7) $$;
create or replace function kv_press_daily(p_id uuid, p_days int default 30) returns table (day date, views bigint, clicks bigint) language sql stable security definer set search_path = public as $$
  select d::date, (select count(*) from kv_press_views v where v.release_id = p_id and v.day = d::date), (select count(*) from kv_press_clicks c where c.release_id = p_id and c.day = d::date)
  from generate_series(current_date - (least(greatest(p_days, 1), 90) - 1), current_date, interval '1 day') d order by 1 desc $$;

-- Payments: press orders.
create or replace function kv_fulfil_order(p_rzp_order text, p_payment text, p_amount bigint, p_currency text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o kv_orders; inv text; c kv_campaigns; r kv_press_releases;
begin
  select * into o from kv_orders where rzp_order_id = p_rzp_order for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_order'); end if;
  if o.status = 'paid' then return jsonb_build_object('ok', true, 'already', true, 'order_id', o.id); end if;
  if o.status = 'refunded' then return jsonb_build_object('ok', false, 'error', 'refunded'); end if;
  if o.amount_paise <> p_amount or o.currency <> upper(coalesce(p_currency, 'INR')) then
    update kv_orders set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('mismatch', jsonb_build_object('amount', p_amount, 'currency', p_currency, 'payment', p_payment)) where id = o.id;
    insert into kv_fraud_signals(org_id, kind, detail) values (o.org_id, 'payment_amount_mismatch', jsonb_build_object('order', o.id, 'paid', p_amount, 'expected', o.amount_paise));
    return jsonb_build_object('ok', false, 'error', 'amount_mismatch'); end if;
  inv := 'KV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('kv_invoice_seq')::text, 6, '0');
  update kv_orders set status = 'paid', rzp_payment_id = p_payment, paid_at = now(), invoice_no = inv where id = o.id;
  if o.kind = 'campaign' then
    select * into c from kv_campaigns where id = o.campaign_id for update;
    if found and c.status = 'pending_payment' and c.current_order_id = o.id then
      update kv_campaigns set paid = true where id = c.id;
      perform kv_campaign_set_status(c.id, 'pending_approval', o.user_id, 'system', 'Payment verified');
      insert into kv_notifications(user_id, title, body, href) values (o.user_id, 'Payment verified', 'Your campaign is now in review. It cannot run before approval.', '/advertise/campaigns/' || c.id);
    else
      insert into kv_fraud_signals(org_id, kind, detail) values (null, 'paid_stale_campaign_order', jsonb_build_object('order', o.id, 'campaign', o.campaign_id));
      update kv_orders set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('needs_attention', 'paid but campaign changed or cancelled; review for refund') where id = o.id;
    end if;
  elsif o.kind = 'press' then
    select * into r from kv_press_releases where id = o.press_id for update;
    if found and r.status = 'awaiting_payment' and r.order_id = o.id then
      update kv_press_releases set paid = true, status = 'pending', updated_at = now() where id = r.id;
      if r.coupon_code is not null then
        insert into kv_press_redemptions(release_id, code, user_id, discount_paise) values (r.id, r.coupon_code, r.user_id, coalesce((r.price->>'discount_paise')::bigint, 0)) on conflict do nothing;
        update kv_press_coupons set redeemed = redeemed + 1 where code = r.coupon_code;
      end if;
      insert into kv_notifications(user_id, title, body, href) values (o.user_id, 'Payment verified', 'Your press release is now in editorial review.', '/press/mine/' || r.id);
    else
      update kv_orders set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('needs_attention', 'paid but press release changed or withdrawn; review for refund') where id = o.id;
    end if;
  else
    insert into kv_entitlements(org_id, kind, quantity, expires_at, order_ref) values (o.org_id, 'purchased', o.posts, now() + make_interval(days => o.valid_days), o.id::text) on conflict (order_ref) do nothing;
  end if;
  insert into kv_audit_logs(actor_id, action, target, detail) values (o.user_id, 'payment_received', o.id::text, jsonb_build_object('amount_paise', p_amount, 'product', o.product_id, 'kind', o.kind));
  return jsonb_build_object('ok', true, 'order_id', o.id, 'invoice_no', inv, 'kind', o.kind);
end $$;

create or replace function kv_refund_order(p_payment text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o kv_orders; e kv_entitlements;
begin
  select * into o from kv_orders where rzp_payment_id = p_payment for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_payment'); end if;
  if o.status = 'refunded' then return jsonb_build_object('ok', true, 'already', true); end if;
  update kv_orders set status = 'refunded', refunded_at = now() where id = o.id;
  if o.kind = 'campaign' then
    update kv_campaigns set paid = false where id = o.campaign_id;
    perform kv_campaign_set_status(o.campaign_id, 'refunded', o.user_id, 'system', 'Payment refunded');
    insert into kv_notifications(user_id, title, body, href) values (o.user_id, 'Refund processed', 'Your campaign payment was refunded and the campaign stopped.', '/advertise/campaigns/' || o.campaign_id);
    update kv_campaigns set status = 'refunded', updated_at = now() where id = o.campaign_id and status in ('cancelled','rejected','changes_requested','payment_failed');
  elsif o.kind = 'press' then
    update kv_press_releases set status = 'refunded', paid = false, featured_until = null, homepage_until = null, updated_at = now() where id = o.press_id;
    insert into kv_notifications(user_id, title, body, href) values (o.user_id, 'Refund processed', 'Your press release payment was refunded and the release was taken down.', '/press/mine/' || o.press_id);
  else
    select * into e from kv_entitlements where order_ref = o.id::text for update;
    if found then if e.used = 0 then delete from kv_entitlements where id = e.id; else update kv_entitlements set quantity = e.used where id = e.id; end if; end if;
  end if;
  insert into kv_audit_logs(actor_id, action, target, detail) values (o.user_id, 'payment_refunded', o.id::text, jsonb_build_object('payment', p_payment, 'kind', o.kind));
  return jsonb_build_object('ok', true, 'order_id', o.id, 'kind', o.kind);
end $$;

-- ===== Contextual ad placements for Local Services (managed in Admin > Promote ads, like all others) =====
insert into kv_ad_placements(id, name, description, price_per_day_paise, min_days, max_days, max_concurrent, sort) values
 ('ls_home', 'Local Services home strip', 'A clearly labelled "Sponsored" strip on the Local Services home page. Never changes the order of providers.', 9900, 3, 30, 3, 10),
 ('ls_list', 'Local Services search card', 'A clearly labelled "Sponsored" card above provider search results. Target by service category and country. Never changes the order of providers.', 12900, 3, 30, 4, 11),
 ('ls_provider', 'Local Services provider page card', 'A clearly labelled "Sponsored" card on provider pages, targeted by service category.', 7900, 3, 30, 3, 12),
 ('press_list', 'Newsroom sponsored card', 'A clearly labelled "Sponsored" card in the Kivora newsroom. It is never shown as a press release.', 9900, 3, 30, 2, 13)
on conflict (id) do nothing;


-- ===== Provider portfolio (work photos) =====
create table if not exists kv_ls_portfolio (id uuid primary key default gen_random_uuid(), provider_id uuid not null references kv_ls_providers(id) on delete cascade, path text not null, caption text, created_at timestamptz not null default now());
create index if not exists kv_ls_portfolio_p on kv_ls_portfolio(provider_id, created_at desc);
alter table kv_ls_portfolio enable row level security;
do $$ begin insert into storage.buckets (id, name, public) values ('kv-portfolio', 'kv-portfolio', true) on conflict (id) do update set public = true;
exception when others then raise notice 'Storage bucket step skipped: %. Create a PUBLIC bucket named kv-portfolio in Supabase Storage.', sqlerrm; end $$;


-- ===== Chat inside a service request (participants only) =====
create table if not exists kv_ls_messages (id bigserial primary key, request_id uuid not null references kv_ls_requests(id) on delete cascade, sender_id uuid not null, body text not null check (char_length(body) between 1 and 1000), created_at timestamptz not null default now());
create index if not exists kv_ls_messages_r on kv_ls_messages(request_id, id);
alter table kv_ls_messages enable row level security;
drop policy if exists kv_p_lsm on kv_ls_messages; create policy kv_p_lsm on kv_ls_messages for select to authenticated using (request_id in (select id from kv_ls_requests where seeker_id = auth.uid() or provider_id in (select id from kv_ls_providers where user_id = auth.uid())));
create or replace function kv_ls_message_send(p_req uuid, p_user uuid, p_body text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r kv_ls_requests; pr kv_ls_providers; other uuid;
begin
  select * into r from kv_ls_requests where id = p_req; if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into pr from kv_ls_providers where id = r.provider_id;
  if p_user <> r.seeker_id and p_user <> pr.user_id then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if r.status not in ('pending','accepted','completed') then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if (select count(*) from kv_ls_messages where sender_id = p_user and created_at > now() - interval '1 hour') >= 60 then return jsonb_build_object('ok', false, 'error', 'rate'); end if;
  insert into kv_ls_messages(request_id, sender_id, body) values (p_req, p_user, left(trim(p_body), 1000));
  other := case when p_user = r.seeker_id then pr.user_id else r.seeker_id end;
  update kv_ls_requests set updated_at = now(), responded_at = coalesce(responded_at, case when p_user = pr.user_id then now() end) where id = p_req;
  if not exists (select 1 from kv_notifications where user_id = other and href = '/local/chat/' || p_req and read_at is null) then
    insert into kv_notifications(user_id, title, body, href) values (other, 'New message about a service request', left(p_body, 100), '/local/chat/' || p_req); end if;
  return jsonb_build_object('ok', true, 'other', other);
end $$;


-- ===== Managed listings (added by Kivora with the professional's permission) and the enquiry desk =====
alter table kv_ls_providers add column if not exists managed boolean not null default false;
alter table kv_ls_providers drop constraint if exists kv_ls_providers_user_id_key;
create unique index if not exists kv_ls_prov_user_one on kv_ls_providers(user_id) where not managed;
create table if not exists kv_ls_enquiries (
  id uuid primary key default gen_random_uuid(), user_id uuid, name text not null, phone text not null, email text, category_slug text references kv_ls_categories(slug), city text not null, country text not null default 'IN',
  message text not null, provider_id uuid references kv_ls_providers(id), status text not null default 'new' check (status in ('new','contacted','closed')), admin_note text, created_at timestamptz not null default now());
create index if not exists kv_ls_enq_status on kv_ls_enquiries(status, created_at desc);
alter table kv_ls_enquiries enable row level security;
create or replace function kv_ls_request_create(p_provider uuid, p_seeker uuid, p_message text, p_city text, p_date date) returns jsonb language plpgsql security definer set search_path = public as $$
declare pr kv_ls_providers; cap int; rid uuid;
begin
  select * into pr from kv_ls_providers where id = p_provider;
  if not found or pr.status <> 'active' then return jsonb_build_object('ok', false, 'error', 'unavailable'); end if;
  if pr.managed then return jsonb_build_object('ok', false, 'error', 'managed'); end if;
  if pr.user_id = p_seeker then return jsonb_build_object('ok', false, 'error', 'own'); end if;
  select coalesce((value->>'requests_per_day')::int, 10) into cap from kv_settings where key = 'local'; cap := coalesce(cap, 10);
  if (select count(*) from kv_ls_requests where seeker_id = p_seeker and created_at > now() - interval '24 hours') >= cap then return jsonb_build_object('ok', false, 'error', 'daily_limit'); end if;
  if exists (select 1 from kv_ls_requests where provider_id = p_provider and seeker_id = p_seeker and status in ('pending','accepted')) then return jsonb_build_object('ok', false, 'error', 'already_open'); end if;
  insert into kv_ls_requests(provider_id, seeker_id, message, city, preferred_date) values (p_provider, p_seeker, p_message, p_city, p_date) returning id into rid;
  insert into kv_notifications(user_id, title, body, href) values (pr.user_id, 'New service request', left(p_message, 120), '/local/dashboard');
  return jsonb_build_object('ok', true, 'id', rid, 'provider_user', pr.user_id);
end $$;

revoke all on function kv_ls_search(text,text,text,text,text,int,int), kv_ls_category_counts(text), kv_ls_city_counts(text), kv_ls_provider_summary(uuid), kv_ls_request_create(uuid,uuid,text,text,date), kv_ls_request_set(uuid,uuid,text,text), kv_ls_message_send(uuid,uuid,text),
  kv_press_quote(text,text,uuid), kv_press_create(uuid,uuid,text,text,jsonb), kv_press_set_status(uuid,text,uuid,text), kv_press_record(uuid,text,text), kv_press_stats(uuid), kv_press_daily(uuid,int),
  kv_fulfil_order(text,text,bigint,text), kv_refund_order(text) from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename); execute format('grant select on public.%I to authenticated', t.tablename); end loop;
  grant usage, select on all sequences in schema public to service_role;
  revoke all on kv_ls_enquiries, kv_ls_messages, kv_ls_portfolio, kv_ls_providers, kv_ls_requests, kv_ls_reviews, kv_ls_reports, kv_press_coupons, kv_press_redemptions, kv_press_views, kv_press_clicks from anon;
  revoke select on kv_ls_enquiries, kv_ls_messages from authenticated; revoke select on kv_press_views, kv_press_clicks, kv_press_coupons, kv_press_redemptions, kv_ls_reviews, kv_ls_reports from authenticated;
  grant select on kv_ls_categories, kv_ls_portfolio, kv_press_plans, kv_press_benefits, kv_press_plan_benefits, kv_press_releases to anon;
  grant execute on function kv_ls_search(text,text,text,text,text,int,int), kv_ls_category_counts(text), kv_ls_city_counts(text), kv_ls_provider_summary(uuid), kv_ls_request_create(uuid,uuid,text,text,date), kv_ls_request_set(uuid,uuid,text,text), kv_ls_message_send(uuid,uuid,text),
    kv_press_quote(text,text,uuid), kv_press_create(uuid,uuid,text,text,jsonb), kv_press_set_status(uuid,text,uuid,text), kv_press_record(uuid,text,text), kv_press_stats(uuid), kv_press_daily(uuid,int),
    kv_fulfil_order(text,text,bigint,text), kv_refund_order(text) to service_role;
end $$;
notify pgrst, 'reload schema';

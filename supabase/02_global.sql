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

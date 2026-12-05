-- Learn & Earn part B: hosted courses, assessments, mentors, projects, resources, invites, security, certificate issuing.
create table if not exists kv_le_lessons (id uuid primary key default gen_random_uuid(), course_id uuid not null references kv_le_courses(id) on delete cascade, sort int not null default 0, title text not null, body text, link_url text, minutes int);
create table if not exists kv_le_progress (user_id uuid not null, lesson_id uuid not null references kv_le_lessons(id) on delete cascade, done_at timestamptz not null default now(), primary key (user_id, lesson_id));
create table if not exists kv_le_questions (id uuid primary key default gen_random_uuid(), course_id uuid not null references kv_le_courses(id) on delete cascade, sort int not null default 0, prompt text not null, options text[] not null, correct int not null check (correct >= 0));
create table if not exists kv_le_attempts (id uuid primary key default gen_random_uuid(), user_id uuid not null, course_id uuid not null references kv_le_courses(id), score int not null, passed boolean not null, created_at timestamptz not null default now());
create table if not exists kv_le_reviews (id uuid primary key default gen_random_uuid(), course_id uuid not null references kv_le_courses(id) on delete cascade, user_id uuid not null, rating int not null check (rating between 1 and 5), body text, status text not null default 'pending' check (status in ('pending','visible','hidden')), created_at timestamptz not null default now(), unique (course_id, user_id));
create table if not exists kv_le_mentors (id uuid primary key default gen_random_uuid(), user_id uuid not null unique, name text not null, headline text not null, background text, topics text[] not null default '{}', mode text not null default 'online' check (mode in ('online','offline','both')), city text, availability text, fee_paise bigint not null default 0 check (fee_paise = 0), credentials_note text, status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')), verified boolean not null default false, review_note text, created_at timestamptz not null default now());
create table if not exists kv_le_sessions (id uuid primary key default gen_random_uuid(), mentor_id uuid not null references kv_le_mentors(id), learner_id uuid not null, topic text not null, preferred text, status text not null default 'requested' check (status in ('requested','confirmed','declined','completed','cancelled')), when_at timestamptz, link_or_place text, feedback text, created_at timestamptz not null default now());
create table if not exists kv_le_projects (id uuid primary key default gen_random_uuid(), client_id uuid not null, title text not null, category text not null, description text not null, skills text[] not null default '{}', budget_paise bigint, deadline date, status text not null default 'pending' check (status in ('pending','open','assigned','completed','cancelled','rejected')), assigned_to uuid, review_note text, created_at timestamptz not null default now());
create table if not exists kv_le_proposals (id uuid primary key default gen_random_uuid(), project_id uuid not null references kv_le_projects(id) on delete cascade, freelancer_id uuid not null, cover text not null, price_paise bigint, days int, status text not null default 'sent' check (status in ('sent','accepted','declined','withdrawn')), created_at timestamptz not null default now(), unique (project_id, freelancer_id));
create table if not exists kv_le_milestones (id uuid primary key default gen_random_uuid(), project_id uuid not null references kv_le_projects(id) on delete cascade, sort int not null default 0, title text not null, due date, status text not null default 'open' check (status in ('open','submitted','accepted')), deliverable text, created_at timestamptz not null default now());
create table if not exists kv_le_resources (id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('scheme','guide','template','incubator','registration','funding')), title text not null, summary text, url text not null, source_name text not null, last_reviewed date, active boolean not null default true, created_at timestamptz not null default now());
create table if not exists kv_le_invites (id uuid primary key default gen_random_uuid(), org_id uuid not null, from_user uuid not null, to_user uuid not null, job_id uuid, message text, status text not null default 'sent' check (status in ('sent','seen','declined')), created_at timestamptz not null default now());

-- Issues a Kivora-hosted certificate only when ALL lessons are done and (if the course has questions) the pass mark is met. Idempotent.
create or replace function kv_le_try_issue(p_user uuid, p_course uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare c kv_le_courses; total int; done int; q int; ok boolean; nm text; cid uuid; typ text;
begin
  select * into c from kv_le_courses where id = p_course and hosting = 'kivora' and status = 'active'; if not found then return jsonb_build_object('ok', false, 'error', 'not_hosted'); end if;
  select count(*) into total from kv_le_lessons where course_id = p_course; select count(*) into done from kv_le_progress p join kv_le_lessons l on l.id = p.lesson_id where p.user_id = p_user and l.course_id = p_course;
  select count(*) into q from kv_le_questions where course_id = p_course; select exists (select 1 from kv_le_attempts where user_id = p_user and course_id = p_course and passed) into ok;
  if total = 0 or done < total then return jsonb_build_object('ok', false, 'error', 'lessons_left', 'done', done, 'total', total); end if;
  if q > 0 and not ok then return jsonb_build_object('ok', false, 'error', 'quiz_needed'); end if;
  select id into cid from kv_le_credentials where user_id = p_user and course_id = p_course and issuer_type = 'provider' and status = 'valid'; if cid is not null then return jsonb_build_object('ok', true, 'credential_id', cid, 'replay', true); end if;
  select coalesce(nullif(full_name, ''), email, 'Learner') into nm from kv_profiles where id = p_user; typ := case when q > 0 then 'assessed' else 'completion' end;
  insert into kv_le_credentials (user_id, course_id, title, learner_name, issuer_name, issuer_type, credential_type, basis, skills, verification)
    values (p_user, p_course, c.title, coalesce(nm, 'Learner'), c.provider_name, 'provider', typ, case when q > 0 then 'All lessons completed and quiz passed (pass mark ' || c.pass_score || '%)' else 'All lessons completed' end, c.skills, 'kivora_issued') returning id into cid;
  update kv_le_enrolments set status = 'credential_issued', updated_at = now() where user_id = p_user and course_id = p_course;
  insert into kv_le_user_skills (user_id, skill, evidence, course_id) select p_user, s, case when q > 0 then 'assessment' else 'course' end, p_course from unnest(c.skills) s on conflict (user_id, skill) do update set evidence = excluded.evidence, course_id = excluded.course_id where kv_le_user_skills.evidence = 'declared';
  insert into kv_le_audit (actor_id, action, target) values (p_user, 'credential_issued', cid::text);
  return jsonb_build_object('ok', true, 'credential_id', cid);
end $$;

create or replace function kv_le_grade(p_user uuid, p_course uuid, p_answers int[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare qs uuid[]; i int := 0; hits int := 0; r record; sc int; pass int; ok boolean; n int;
begin
  select pass_score into pass from kv_le_courses where id = p_course; select count(*) into n from kv_le_questions where course_id = p_course; if n = 0 then return jsonb_build_object('ok', false, 'error', 'no_quiz'); end if;
  if (select count(*) from kv_le_attempts where user_id = p_user and course_id = p_course and created_at > now() - interval '1 hour') >= 5 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  for r in select correct from kv_le_questions where course_id = p_course order by sort, id loop i := i + 1; if p_answers[i] is not null and p_answers[i] = r.correct then hits := hits + 1; end if; end loop;
  sc := round(hits * 100.0 / n); ok := sc >= coalesce(pass, 60); insert into kv_le_attempts (user_id, course_id, score, passed) values (p_user, p_course, sc, ok);
  return jsonb_build_object('ok', true, 'score', sc, 'passed', ok);
end $$;

-- Security: deny by default. Learners read only their own rows; the app writes through the server (service role).
do $$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_le\_%' loop execute format('alter table %I enable row level security', t); execute format('revoke all on %I from anon, authenticated', t); end loop; end $$;
revoke execute on function kv_le_try_issue(uuid, uuid), kv_le_grade(uuid, uuid, int[]) from public, anon, authenticated;
grant select on kv_le_categories, kv_le_sources, kv_le_skills to anon, authenticated;
grant select on kv_le_courses, kv_le_lessons to anon, authenticated; grant select on kv_le_resources, kv_le_reviews to anon, authenticated;
drop policy if exists le_cat on kv_le_categories; create policy le_cat on kv_le_categories for select using (active);
drop policy if exists le_src on kv_le_sources; create policy le_src on kv_le_sources for select using (enabled);
drop policy if exists le_skill on kv_le_skills; create policy le_skill on kv_le_skills for select using (active);
drop policy if exists le_course on kv_le_courses; create policy le_course on kv_le_courses for select using (status = 'active');
drop policy if exists le_lesson_pub on kv_le_lessons; create policy le_lesson_pub on kv_le_lessons for select to authenticated using (exists (select 1 from kv_le_enrolments e where e.course_id = course_id and e.user_id = auth.uid()));
drop policy if exists le_res on kv_le_resources; create policy le_res on kv_le_resources for select using (active);
drop policy if exists le_rev on kv_le_reviews; create policy le_rev on kv_le_reviews for select using (status = 'visible');
grant select on kv_le_bookmarks, kv_le_enrolments, kv_le_user_skills, kv_le_profiles, kv_le_credentials, kv_le_progress, kv_le_attempts, kv_le_sessions, kv_le_proposals, kv_le_invites to authenticated;
drop policy if exists le_bm on kv_le_bookmarks; create policy le_bm on kv_le_bookmarks for select to authenticated using (user_id = auth.uid());
drop policy if exists le_en on kv_le_enrolments; create policy le_en on kv_le_enrolments for select to authenticated using (user_id = auth.uid());
drop policy if exists le_us on kv_le_user_skills; create policy le_us on kv_le_user_skills for select to authenticated using (user_id = auth.uid());
drop policy if exists le_pr on kv_le_profiles; create policy le_pr on kv_le_profiles for select to authenticated using (user_id = auth.uid());
drop policy if exists le_cr on kv_le_credentials; create policy le_cr on kv_le_credentials for select to authenticated using (user_id = auth.uid());
drop policy if exists le_pg on kv_le_progress; create policy le_pg on kv_le_progress for select to authenticated using (user_id = auth.uid());
drop policy if exists le_at on kv_le_attempts; create policy le_at on kv_le_attempts for select to authenticated using (user_id = auth.uid());
drop policy if exists le_se on kv_le_sessions; create policy le_se on kv_le_sessions for select to authenticated using (learner_id = auth.uid() or exists (select 1 from kv_le_mentors m where m.id = mentor_id and m.user_id = auth.uid()));
drop policy if exists le_pp on kv_le_proposals; create policy le_pp on kv_le_proposals for select to authenticated using (freelancer_id = auth.uid() or exists (select 1 from kv_le_projects p where p.id = project_id and p.client_id = auth.uid()));
drop policy if exists le_iv on kv_le_invites; create policy le_iv on kv_le_invites for select to authenticated using (to_user = auth.uid());
-- Questions (with the correct answers), attempts of others, providers, mentors, projects, audit: server only (no policy).
insert into storage.buckets (id, name, public) values ('kv-learn', 'kv-learn', true) on conflict (id) do nothing;
notify pgrst, 'reload schema';

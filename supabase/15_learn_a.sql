-- Learn & Earn part A: catalogue, skills, enrolments, credentials. Additive, safe to re-run.
create table if not exists kv_le_categories (slug text primary key, name text not null, family text, sort int not null default 0, active boolean not null default true);
create table if not exists kv_le_sources (key text primary key, name text not null, url text not null, catalogue_url text, method text not null default 'manual' check (method in ('api','csv','manual')), terms_note text, enabled boolean not null default true, last_sync_at timestamptz, last_status text, last_count int, last_error text, sort int not null default 0);
create table if not exists kv_le_providers (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text not null, kind text not null default 'institute' check (kind in ('university','college','school','vocational','institute','trainer','association','ngo','corporate')), city text, country text default 'IN', website text, description text, status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')), review_note text, reviewed_at timestamptz, created_at timestamptz not null default now());
create index if not exists kv_le_prov_user on kv_le_providers(user_id);
create table if not exists kv_le_courses (
  id uuid primary key default gen_random_uuid(), slug text not null unique, source_key text references kv_le_sources(key), source_ref text, provider_id uuid references kv_le_providers(id), provider_name text not null,
  title text not null, summary text, category_slug text references kv_le_categories(slug), url text, canonical_url text, language text not null default 'English',
  mode text not null default 'online' check (mode in ('online','offline','hybrid')), level text check (level in ('beginner','intermediate','advanced','all')), duration_text text, location text,
  fee_type text not null default 'varies' check (fee_type in ('free','paid','varies')), fee_note text, cert_type text not null default 'varies' check (cert_type in ('none','free','paid','varies')), cert_note text,
  hosting text not null default 'external' check (hosting in ('external','kivora')), outcomes text[] not null default '{}', eligibility text, skills text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','active','stale','closed','archived','rejected')), link_status text not null default 'unchecked' check (link_status in ('unchecked','ok','broken')), link_fails int not null default 0,
  last_verified_at timestamptz, import_batch text, completion_rule jsonb, pass_score int not null default 60, created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (hosting = 'kivora' or url is not null));
create unique index if not exists kv_le_course_canon on kv_le_courses(canonical_url) where canonical_url is not null;
create unique index if not exists kv_le_course_src on kv_le_courses(source_key, source_ref) where source_ref is not null;
create index if not exists kv_le_course_list on kv_le_courses(status, category_slug, created_at desc);
create index if not exists kv_le_course_title on kv_le_courses using gin (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(provider_name,'') || ' ' || coalesce(summary,'')));
create table if not exists kv_le_bookmarks (user_id uuid not null, course_id uuid not null references kv_le_courses(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, course_id));
create table if not exists kv_le_enrolments (id uuid primary key default gen_random_uuid(), user_id uuid not null, course_id uuid not null references kv_le_courses(id), status text not null default 'enrolled' check (status in ('interested','enrolled','in_progress','self_completed','provider_confirmed','assessment_passed','credential_issued')), note text, evidence_url text, started_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (user_id, course_id));
create table if not exists kv_le_clicks (course_id uuid not null references kv_le_courses(id) on delete cascade, visitor text not null, day date not null default current_date, primary key (course_id, visitor, day));
create table if not exists kv_le_skills (slug text primary key, name text not null, category_slug text, active boolean not null default true);
create table if not exists kv_le_user_skills (user_id uuid not null, skill text not null, evidence text not null default 'declared' check (evidence in ('declared','course','assessment','project','employer','institution')), course_id uuid, created_at timestamptz not null default now(), primary key (user_id, skill));
create table if not exists kv_le_profiles (user_id uuid primary key, slug text unique, headline text, about text, goal_role text, open_to_work boolean not null default false, show_name boolean not null default false, show_skills boolean not null default true, show_credentials boolean not null default false, show_contact boolean not null default false, public boolean not null default false, city text, work_mode text, updated_at timestamptz not null default now());
create table if not exists kv_le_credentials (
  id uuid primary key default gen_random_uuid(), code text not null unique default ('KV-' || upper(substr(md5(gen_random_uuid()::text), 1, 10))), user_id uuid not null, course_id uuid references kv_le_courses(id), title text not null, learner_name text not null,
  issuer_name text not null, issuer_type text not null default 'provider' check (issuer_type in ('provider','external')), credential_type text not null default 'completion' check (credential_type in ('participation','completion','assessed','provider_credential','academic_credit','regulated')),
  basis text, skills text[] not null default '{}', verify_url text, evidence_url text, issued_on date not null default current_date, expires_on date,
  verification text not null default 'self_reported' check (verification in ('self_reported','evidence_reviewed','issuer_verified','kivora_issued')),
  review_status text not null default 'issued' check (review_status in ('issued','submitted','rejected')), status text not null default 'valid' check (status in ('valid','expired','revoked','superseded')), revoke_reason text, public boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists kv_le_cred_user on kv_le_credentials(user_id, created_at desc);
create table if not exists kv_le_audit (id bigserial primary key, actor_id uuid, action text not null, target text, detail jsonb, created_at timestamptz not null default now());
insert into kv_le_categories(slug, name, family, sort) values
 ('school','School learning and exam preparation','School',1),('university','University and academic subjects','Academic',2),('ai','AI and emerging technology','Technology',3),('software','Software and IT','Technology',4),('data','Data and analytics','Technology',5),
 ('cyber-cloud','Cybersecurity, networking and cloud','Technology',6),('design-media','Design and media','Creative',7),('digital-business','Digital marketing and e-commerce','Business',8),('business','Business and management','Business',9),('finance','Finance, accounting and commerce','Business',10),
 ('sales-retail','Sales, retail and customer support','Business',11),('languages','Languages, writing and communication','Communication',12),('healthcare','Healthcare and allied support','Care',13),('agriculture','Agriculture and rural livelihoods','Livelihoods',14),
 ('hospitality','Hospitality, tourism and food service','Services',15),('trades','Vocational trades (electrical, plumbing, welding, carpentry, AC, solar)','Trades',16),('construction','Construction, safety and quality','Trades',17),('energy-environment','Renewable energy and environment','Livelihoods',18),
 ('beauty-wellness','Beauty, wellness and fitness','Services',19),('logistics','Logistics, warehousing and transport','Services',20),('entrepreneurship','Entrepreneurship and self-employment','Business',21),('life-skills','Life and employability skills','Foundations',22)
on conflict (slug) do nothing;
insert into kv_le_sources(key, name, url, catalogue_url, method, terms_note, sort) values
 ('swayam','SWAYAM (Ministry of Education)','https://swayam.gov.in/','https://swayam.gov.in/explorer','manual','Learning is generally free. Official certificates may need an eligible, fee-based proctored exam. Check each course.',1),
 ('swayam-plus','SWAYAM Plus','https://swayamplus.education.gov.in/','https://swayamplus.education.gov.in/catalog','manual','Free and paid courses. Check price, credit and certificate terms on each course.',2),
 ('sidh','Skill India Digital Hub','https://www.skillindiadigital.gov.in/','https://www.skillindiadigital.gov.in/free-online-courses','manual','Check eligibility, fees and credential terms on each course.',3),
 ('nptel','NPTEL (IITs and IISc)','https://nptel.ac.in/','https://nptel.ac.in/courses','manual','Many courses are free to learn. Certification usually needs a separately registered paid exam.',4),
 ('ms-learn','Microsoft Learn','https://learn.microsoft.com/training/','https://learn.microsoft.com/training/browse/','api','Free learning paths and modules. Formal certification exams are paid and separate.',5),
 ('google-skillshop','Google Skillshop','https://skillshop.withgoogle.com/','https://skillshop.withgoogle.com/','manual','Google product training and assessments. Check current certificate conditions.',6),
 ('google-cloud','Google Cloud Skills Boost','https://www.cloudskillsboost.google/','https://www.cloudskillsboost.google/catalog','manual','Some learning is free. Some content or credentials need payment or a subscription.',7),
 ('cisco','Cisco Networking Academy','https://www.netacad.com/','https://www.netacad.com/courses','manual','Check badge, certificate and eligibility details per course.',8),
 ('ibm','IBM SkillsBuild','https://skillsbuild.org/','https://skillsbuild.org/students/course-catalog','manual','Free learning with digital credentials issued by IBM or partners. Check each course.',9),
 ('aws','AWS Skill Builder','https://skillbuilder.aws/','https://skillbuilder.aws/learn','manual','Free training and badges are separate from paid certification exams.',10),
 ('hubspot','HubSpot Academy','https://academy.hubspot.com/','https://academy.hubspot.com/courses','manual','Free courses and certifications. Some certifications expire and need renewal.',11),
 ('trailhead','Salesforce Trailhead','https://trailhead.salesforce.com/','https://trailhead.salesforce.com/trails','manual','Badges are free. Salesforce certification exams are paid and separate.',12),
 ('freecodecamp','freeCodeCamp','https://www.freecodecamp.org/','https://www.freecodecamp.org/learn/','manual','Free coding curricula with project-based certifications where currently offered.',13),
 ('khan','Khan Academy','https://www.khanacademy.org/','https://www.khanacademy.org/','manual','Foundational school and college learning. No formal professional certificate is offered.',14),
 ('diksha','DIKSHA','https://diksha.gov.in/','https://diksha.gov.in/explore','manual','School education and teacher development. Rules vary by state and board.',15),
 ('hp-life','HP LIFE','https://www.life-global.org/','https://www.life-global.org/','manual','Entrepreneurship and business skills. Check current course and certificate availability.',16),
 ('csv','Curated import (admin)','https://kivorahq.com/learn','','csv','Courses added by Kivora admins from official provider pages.',90),
 ('provider','Providers on Kivora','https://kivorahq.com/learn','','manual','Courses published by approved training providers.',99)
on conflict (key) do nothing;
notify pgrst, 'reload schema';

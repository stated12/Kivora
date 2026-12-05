-- Kivora patch 22, part 1 of 4. Run the parts in order (1, 2, 3, 4). Safe to re-run.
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


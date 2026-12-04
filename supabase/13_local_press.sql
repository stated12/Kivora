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

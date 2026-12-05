-- Kivora patch 22, part 2 of 4. Run the parts in order (1, 2, 3, 4). Safe to re-run.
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


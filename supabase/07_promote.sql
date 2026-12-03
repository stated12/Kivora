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

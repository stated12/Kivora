-- Kivora patch 22, part 3 of 4. Run the parts in order (1, 2, 3, 4). Safe to re-run.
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


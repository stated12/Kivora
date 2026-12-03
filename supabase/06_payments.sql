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

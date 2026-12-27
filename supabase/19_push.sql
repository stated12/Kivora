-- Phone / browser push notifications. Safe to run again.
create table if not exists kv_push_subs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, endpoint text not null unique, p256dh text not null, auth text not null,
  created_at timestamptz not null default now());
create index if not exists kv_push_subs_user on kv_push_subs(user_id);
alter table kv_push_subs enable row level security; -- no policies: only the server (service role) can read or write

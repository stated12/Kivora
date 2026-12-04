-- Kivora patch 19: email notifications. Safe to re-run. Only adds objects.
alter table kv_profiles add column if not exists email_optout boolean not null default false;
alter table kv_saved_searches add column if not exists last_emailed_at timestamptz not null default now();
create table if not exists kv_email_log (id bigserial primary key, user_id uuid, kind text not null, ok boolean not null default true, detail text, created_at timestamptz not null default now());
create index if not exists kv_email_log_day on kv_email_log(created_at); create index if not exists kv_email_log_user on kv_email_log(user_id, created_at);
alter table kv_email_log enable row level security;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop execute format('grant all on public.%I to service_role', t.tablename); end loop;
  grant usage, select on all sequences in schema public to service_role; revoke all on kv_email_log from anon, authenticated;
end $$;
notify pgrst, 'reload schema';

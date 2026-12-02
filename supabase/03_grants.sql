-- Kivora patch 8: explicit Data API privileges (newer Supabase projects no longer grant them automatically) + lock the registration function. Safe to re-run.
grant usage on schema public to anon, authenticated, service_role;
do $$ declare t record; f record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename);
    execute format('grant select on public.%I to anon, authenticated', t.tablename);  -- row-level security still decides which rows are visible
  end loop;
  for t in select sequencename from pg_sequences where schemaname = 'public' and sequencename like 'kv\_%' loop
    execute format('grant usage, select on sequence public.%I to service_role', t.sequencename);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'kv\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
  -- kv_is_member is used inside row-level-security policies, so signed-in users and anon must be able to call it
  begin execute 'grant execute on function public.kv_is_member(uuid) to anon, authenticated, service_role'; exception when undefined_function then null; end;
end $$;

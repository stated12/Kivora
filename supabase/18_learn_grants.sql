-- Kivora patch 24e: lets the site read and write the Learn & Earn tables. Safe to run again.
do $$ declare t record; f record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kv\_%' loop
    execute format('grant all on public.%I to service_role', t.tablename);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'kv\_le\_%' loop
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;
notify pgrst, 'reload schema';

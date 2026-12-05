-- Kivora patch 22, part 4 of 4. Run the parts in order (1, 2, 3, 4). Safe to re-run.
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

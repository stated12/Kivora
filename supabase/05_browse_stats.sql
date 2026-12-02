-- Patch 10: exact counts for the homepage and admin (the API returns at most 1000 rows per request, so counting is done in the database). Safe to re-run.
create or replace function kv_browse_stats(p_source text default null) returns jsonb language sql stable security definer set search_path = public as $$
  with live as (
    select j.country, j.city, j.category_id, j.work_mode, j.source_type, j.source_name, j.original_published_at, j.source_verified_at
    from kv_jobs j
    where j.status = 'published' and not j.is_demo and j.expires_at > now() and (j.deadline is null or j.deadline >= current_date)
      and (p_source is null or j.source_type = p_source))
  select jsonb_build_object(
    'total', (select count(*) from live),
    'remote', (select count(*) from live where work_mode = 'remote'),
    'checked', (select count(*) from live where source_verified_at is not null),
    'countries', coalesce((select jsonb_agg(jsonb_build_array(country, n) order by n desc) from (select country, count(*) n from live where country is not null group by 1) t), '[]'::jsonb),
    'cities', coalesce((select jsonb_agg(jsonb_build_array(city, country, n) order by n desc) from (select city, country, count(*) n from live where city is not null and country is not null group by 1, 2 order by 3 desc limit 40) t), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_array(category_id, n) order by n desc) from (select category_id, count(*) n from live where category_id is not null group by 1) t), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_array(source_name, n) order by n desc) from (select source_name, count(*) n from live where source_name is not null group by 1) t), '[]'::jsonb),
    'months', coalesce((select jsonb_agg(jsonb_build_array(m, n) order by m desc) from (select to_char(original_published_at, 'YYYY-MM') m, count(*) n from live where original_published_at is not null group by 1) t), '[]'::jsonb),
    'direct', (select count(*) from live where source_type = 'direct'),
    'imported', (select count(*) from live where source_type = 'imported'));
$$;
revoke all on function kv_browse_stats(text) from public, anon, authenticated;
grant execute on function kv_browse_stats(text) to service_role;

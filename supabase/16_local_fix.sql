-- Patch 24: flexible city search, admin "move to top" for local listings. Safe to re-run.
alter table kv_ls_providers add column if not exists pin_rank int not null default 0;
create or replace function kv_ls_search(p_country text, p_city text, p_cat text, p_q text, p_sort text, p_limit int, p_offset int)
returns table (id uuid, slug text, display_name text, category_slug text, headline text, city text, state text, country text, years_exp int, languages text[], badge text, rating_avg numeric, rating_n bigint, completed_n bigint, total bigint)
language sql stable security definer set search_path = public as $$
  with prm as (select nullif(lower(trim(split_part(coalesce(p_city, ''), ',', 1))), '') c1, nullif(lower(trim(coalesce(p_city, ''))), '') cfull, nullif(trim(coalesce(p_q, '')), '') q),
  s as (
    select p.*, coalesce(r.n, 0) rn, r.a ra, coalesce(c.n, 0) cn
    from kv_ls_providers p, prm
    left join lateral (select count(*) n, avg(v.rating) a from kv_ls_reviews v where v.provider_id = p.id and v.status = 'visible') r on true
    left join lateral (select count(*) n from kv_ls_requests q where q.provider_id = p.id and q.status = 'completed') c on true
    where p.status = 'active' and (nullif(p_country, '') is null or p.country = p_country) and (nullif(p_cat, '') is null or p.category_slug = p_cat)
      and (prm.c1 is null or lower(trim(p.city)) = prm.c1 or lower(trim(p.city)) like '%' || prm.c1 || '%' or prm.c1 like '%' || lower(trim(p.city)) || '%' or lower(coalesce(p.state, '')) = prm.c1 or prm.cfull like '%' || lower(trim(p.city)) || '%')
      and (prm.q is null or p.display_name ilike '%' || prm.q || '%' or p.headline ilike '%' || prm.q || '%' or p.about ilike '%' || prm.q || '%' or p.city ilike '%' || prm.q || '%' or coalesce(p.state, '') ilike '%' || prm.q || '%'
           or exists (select 1 from kv_ls_categories k where k.slug = p.category_slug and k.name ilike '%' || prm.q || '%')))
  select s.id, s.slug, s.display_name, s.category_slug, s.headline, s.city, s.state, s.country, s.years_exp, s.languages, s.badge, round(s.ra, 1), s.rn, s.cn, count(*) over ()
  from s
  order by s.pin_rank desc,
           case when p_sort = 'new' then extract(epoch from s.created_at) end desc nulls last,
           case when p_sort = 'experience' then s.years_exp end desc nulls last,
           ((coalesce(s.ra, 0) * s.rn + 4 * 3) / (s.rn + 3)) desc, s.rn desc, s.created_at desc
  limit greatest(1, least(p_limit, 50)) offset greatest(p_offset, 0) $$;
revoke all on function kv_ls_search(text, text, text, text, text, int, int) from public, anon, authenticated;
grant execute on function kv_ls_search(text, text, text, text, text, int, int) to service_role;
notify pgrst, 'reload schema';

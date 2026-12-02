-- Imported rows where Adzuna gave only a country or state saved "India" or the state as the city. Clear those. Safe to re-run.
update kv_jobs set city = null where source_type = 'imported' and (lower(city) = 'india' or lower(city) = lower(coalesce(state, '')));

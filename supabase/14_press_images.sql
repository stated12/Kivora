-- Patch 23: press images by package (free 0, Standard 1, Featured 2, Premium 5). Safe to re-run.
alter table kv_press_plans add column if not exists max_images int not null default 0 check (max_images between 0 and 5);
alter table kv_press_releases add column if not exists images text[] not null default '{}';
update kv_press_plans set max_images = 0 where code = 'free';
update kv_press_plans set max_images = 1 where code = 'standard' and max_images = 0;
update kv_press_plans set max_images = 2 where code = 'featured' and max_images = 0;
update kv_press_plans set max_images = 5 where code = 'premium' and max_images = 0;
insert into storage.buckets (id, name, public) values ('kv-press', 'kv-press', true) on conflict (id) do nothing;
notify pgrst, 'reload schema';

-- Kivora patch 24b: provider profile photo + press contact name. Safe to run again.
alter table kv_ls_providers add column if not exists photo_path text;
alter table kv_press_releases add column if not exists contact_name text;
notify pgrst, 'reload schema';

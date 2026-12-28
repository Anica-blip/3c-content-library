-- 3c-content-library/supabase/migrations/20261228171610_library_drop_folder_password_plain.sql
-- Folder passwords are stored only as a hash. The plain-text column was already
-- empty and nothing reads or writes it.
alter table public.folder_passwords drop column password_plain;

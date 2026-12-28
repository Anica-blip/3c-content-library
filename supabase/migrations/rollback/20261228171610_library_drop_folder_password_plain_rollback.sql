-- 3c-content-library/supabase/migrations/rollback/20261228171610_library_drop_folder_password_plain_rollback.sql
-- Brings the column back, empty. No password was stored in it when it was dropped.
alter table public.folder_passwords add column password_plain text;

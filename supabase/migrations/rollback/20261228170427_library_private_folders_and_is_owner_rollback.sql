-- 3c-content-library/supabase/migrations/rollback/20261228170427_library_private_folders_and_is_owner_rollback.sql
-- Replace <owner email> before running. The plain-text password removed by the migration cannot be restored.
drop function public.open_private_folder(text, text, uuid, boolean);
drop function public.create_folder_password(uuid, text, text, timestamptz);
drop policy content_public_public_read on public.content_public;
create policy "Public read access for content_public" on public.content_public for select using (true);
drop policy content_public_series_public_read on public.content_public_series;
create policy "Public read access" on public.content_public_series for select using (true);
drop policy content_series_public_read on public.content_series;
create policy content_series_public_read on public.content_series for select using (true);
drop policy vault_content_public_read on public.vault_content;
create policy vault_content_public_read on public.vault_content for select using (true);
create policy content_private_public_read on public.content_private for select using (true);
create policy "Public read active folder passwords" on public.folder_passwords for select using (is_active = true);
create policy vault_folder_passwords_public_read on public.vault_folder_passwords for select to anon, authenticated using (true);
alter policy comments_owner_all on public.comments using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy content_public_owner_write on public.content_public using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy content_public_series_owner_write on public.content_public_series using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy content_series_owner_write on public.content_series using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy content_private_owner_write on public.content_private using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy folders_owner_write on public.folders using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy folder_passwords_owner_all on public.folder_passwords using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy vault_content_owner_write on public.vault_content using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy vault_folders_owner_write on public.vault_folders using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');
alter policy vault_folder_passwords_owner_all on public.vault_folder_passwords using ((auth.jwt() ->> 'email') = '<owner email>') with check ((auth.jwt() ->> 'email') = '<owner email>');

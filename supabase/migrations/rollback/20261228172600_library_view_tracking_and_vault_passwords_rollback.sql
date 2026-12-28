-- 3c-content-library/supabase/migrations/rollback/20261228172600_library_view_tracking_and_vault_passwords_rollback.sql
drop trigger trigger_content_public_updated_at on public.content_public;
create trigger trigger_content_public_updated_at before update on public.content_public for each row execute function public.update_updated_at_column();
drop trigger trigger_content_private_updated_at on public.content_private;
create trigger trigger_content_private_updated_at before update on public.content_private for each row execute function public.update_updated_at_column();

create or replace function public.increment_view_count(content_uuid uuid)
returns void language plpgsql security invoker set search_path to 'pg_catalog', 'public' as $$
BEGIN
  UPDATE content SET view_count = view_count + 1, last_viewed_at = NOW() WHERE id = content_uuid;
END;
$$;
grant execute on function public.increment_view_count(uuid) to public;
create or replace function public.update_last_page(content_uuid uuid, page_num integer)
returns void language plpgsql security invoker set search_path to 'pg_catalog', 'public' as $$
BEGIN
  UPDATE content SET last_page = page_num, last_viewed_at = NOW() WHERE id = content_uuid;
END;
$$;
grant execute on function public.update_last_page(uuid, integer) to public;

drop policy user_interactions_owner_all on public.user_interactions;
create policy user_interactions_owner_all on public.user_interactions for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
create policy "Public insert for user_interactions" on public.user_interactions for insert to public with check (true);
grant all on public.user_interactions to anon;

drop function public.create_folder_password(uuid, text, text, timestamptz, boolean);
create function public.create_folder_password(
  p_folder_id uuid, p_password text, p_identifier text default null, p_expires_at timestamptz default null)
returns void language sql security invoker set search_path = '' as $$
  insert into public.folder_passwords (folder_id, password_hash, user_identifier, expires_at, is_active)
  values (p_folder_id, extensions.crypt(p_password, extensions.gen_salt('bf')), p_identifier, p_expires_at, true);
$$;
revoke all on function public.create_folder_password(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.create_folder_password(uuid, text, text, timestamptz) to authenticated;

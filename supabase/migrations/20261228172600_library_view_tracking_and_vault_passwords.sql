-- 3c-content-library/supabase/migrations/20261228172600_library_view_tracking_and_vault_passwords.sql
-- Counting a view must not mark the item as edited
drop trigger trigger_content_public_updated_at on public.content_public;
create trigger trigger_content_public_updated_at before update on public.content_public for each row
  when ((to_jsonb(old) - array['view_count','last_page','last_viewed_at','updated_at']) is distinct from (to_jsonb(new) - array['view_count','last_page','last_viewed_at','updated_at']))
  execute function public.update_updated_at_column();
drop trigger trigger_content_private_updated_at on public.content_private;
create trigger trigger_content_private_updated_at before update on public.content_private for each row
  when ((to_jsonb(old) - array['view_count','last_page','last_viewed_at','updated_at']) is distinct from (to_jsonb(new) - array['view_count','last_page','last_viewed_at','updated_at']))
  execute function public.update_updated_at_column();

-- Counts one opening of an item. The owner's own visits are not counted.
create or replace function public.increment_view_count(content_uuid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_table text;
begin
  if public.is_owner() then return; end if;
  update public.content_public set view_count = coalesce(view_count,0) + 1, last_viewed_at = now() where id = content_uuid;
  if found then v_table := 'content_public'; end if;
  if v_table is null then
    update public.content_private set view_count = coalesce(view_count,0) + 1, last_viewed_at = now() where id = content_uuid;
    if found then v_table := 'content_private'; end if;
  end if;
  if v_table is null then
    update public.vault_content set view_count = coalesce(view_count,0) + 1, last_viewed_at = now() where id = content_uuid;
    if found then v_table := 'vault_content'; end if;
  end if;
  if v_table is null then
    update public.content_public_series set view_count = coalesce(view_count,0) + 1 where id = content_uuid;
    if found then v_table := 'content_public_series'; end if;
  end if;
  if v_table is null then
    update public.content_series set view_count = coalesce(view_count,0) + 1 where id = content_uuid;
    if found then v_table := 'content_series'; end if;
  end if;
  if v_table is null then return; end if;
  insert into public.user_interactions (content_id, content_table, interaction_type, created_at, last_viewed_at)
  values (content_uuid, v_table, 'view', now(), now());
end $$;

-- Furthest page anyone has reached in a PDF
create or replace function public.update_last_page(content_uuid uuid, page_num integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.is_owner() or page_num is null or page_num < 1 or page_num > 10000 then return; end if;
  update public.content_public set last_page = greatest(coalesce(last_page,0), page_num), last_viewed_at = now() where id = content_uuid;
  update public.content_private set last_page = greatest(coalesce(last_page,0), page_num), last_viewed_at = now() where id = content_uuid;
end $$;

revoke all on function public.increment_view_count(uuid) from public;
revoke all on function public.update_last_page(uuid, integer) from public;
grant execute on function public.increment_view_count(uuid) to anon, authenticated;
grant execute on function public.update_last_page(uuid, integer) to anon, authenticated;

-- Tracking rows: written only by the function above, read only by the owner
drop policy "Public insert for user_interactions" on public.user_interactions;
drop policy user_interactions_owner_all on public.user_interactions;
create policy user_interactions_owner_all on public.user_interactions for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
revoke all on public.user_interactions from anon;

-- Folder passwords for Vault folders as well
drop function public.create_folder_password(uuid, text, text, timestamptz);
create function public.create_folder_password(
  p_folder_id uuid, p_password text, p_identifier text default null, p_expires_at timestamptz default null, p_vault boolean default false)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_vault then
    insert into public.vault_folder_passwords (folder_id, password_hash, user_identifier, expires_at, is_active)
    values (p_folder_id, extensions.crypt(p_password, extensions.gen_salt('bf')), p_identifier, p_expires_at, true);
  else
    insert into public.folder_passwords (folder_id, password_hash, user_identifier, expires_at, is_active)
    values (p_folder_id, extensions.crypt(p_password, extensions.gen_salt('bf')), p_identifier, p_expires_at, true);
  end if;
end $$;
revoke all on function public.create_folder_password(uuid, text, text, timestamptz, boolean) from public, anon;
grant execute on function public.create_folder_password(uuid, text, text, timestamptz, boolean) to authenticated;

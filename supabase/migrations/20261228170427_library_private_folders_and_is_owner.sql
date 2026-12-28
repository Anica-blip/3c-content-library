-- 3c-content-library/supabase/migrations/20261228170427_library_private_folders_and_is_owner.sql
-- 1. Passwords: owner only. The database checks them; no public read.
drop policy "Public read active folder passwords" on public.folder_passwords;
drop policy vault_folder_passwords_public_read on public.vault_folder_passwords;

update public.folder_passwords
   set password_hash = extensions.crypt(password_plain, extensions.gen_salt('bf')),
       password_plain = null
 where password_plain is not null;

-- 2. Content in a private folder: not publicly readable.
drop policy "Public read access for content_public" on public.content_public;
create policy content_public_public_read on public.content_public for select to anon, authenticated
  using (not exists (select 1 from public.folders f where f.id = folder_id and f.is_public = false));

drop policy "Public read access" on public.content_public_series;
create policy content_public_series_public_read on public.content_public_series for select to anon, authenticated
  using (not exists (select 1 from public.folders f where f.id = folder_id and f.is_public = false));

drop policy content_series_public_read on public.content_series;
create policy content_series_public_read on public.content_series for select to anon, authenticated
  using (not exists (select 1 from public.folders f where f.id = folder_id and f.is_public = false)
     and not exists (select 1 from public.vault_folders v where v.id = folder_id and v.is_public = false));

drop policy vault_content_public_read on public.vault_content;
create policy vault_content_public_read on public.vault_content for select to anon, authenticated
  using (not exists (select 1 from public.vault_folders v where v.id = folder_id and v.is_public = false));

drop policy content_private_public_read on public.content_private;

-- 3. Owner rules use is_owner().
alter policy comments_owner_all on public.comments using (public.is_owner()) with check (public.is_owner());
alter policy content_public_owner_write on public.content_public using (public.is_owner()) with check (public.is_owner());
alter policy content_public_series_owner_write on public.content_public_series using (public.is_owner()) with check (public.is_owner());
alter policy content_series_owner_write on public.content_series using (public.is_owner()) with check (public.is_owner());
alter policy content_private_owner_write on public.content_private using (public.is_owner()) with check (public.is_owner());
alter policy folders_owner_write on public.folders using (public.is_owner()) with check (public.is_owner());
alter policy folder_passwords_owner_all on public.folder_passwords using (public.is_owner()) with check (public.is_owner());
alter policy vault_content_owner_write on public.vault_content using (public.is_owner()) with check (public.is_owner());
alter policy vault_folders_owner_write on public.vault_folders using (public.is_owner()) with check (public.is_owner());
alter policy vault_folder_passwords_owner_all on public.vault_folder_passwords using (public.is_owner()) with check (public.is_owner());

-- 4. A visitor opens a private folder by giving its password.
create function public.open_private_folder(
  p_password text, p_identifier text default null, p_folder_id uuid default null, p_vault boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_folder uuid; v_items jsonb;
begin
  if coalesce(p_password, '') = '' then return null; end if;
  if p_vault then
    select w.folder_id into v_folder from public.vault_folder_passwords w
     where w.folder_id = p_folder_id and w.is_active and (w.expires_at is null or w.expires_at > now())
       and w.password_hash = extensions.crypt(p_password, w.password_hash) limit 1;
  else
    select w.folder_id into v_folder from public.folder_passwords w
     where w.user_identifier = p_identifier and w.is_active and (w.expires_at is null or w.expires_at > now())
       and w.password_hash = extensions.crypt(p_password, w.password_hash) limit 1;
  end if;
  if v_folder is null then return null; end if;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.display_order), '[]'::jsonb) into v_items from (
    select id, folder_id, title, type, url, external_url, thumbnail_url, description, custom_url, slug, display_order
      from public.content_private where not p_vault and folder_id = v_folder
    union all
    select id, folder_id, title, type, url, external_url, thumbnail_url, description, custom_url, slug, display_order
      from public.vault_content where p_vault and folder_id = v_folder
    union all
    select id, folder_id, title, type, url, external_url, thumbnail_url, description, custom_url, slug, display_order
      from public.content_public_series where not p_vault and folder_id = v_folder
    union all
    select id, folder_id, title, type, url, external_url, thumbnail_url, description, custom_url, slug, display_order
      from public.content_series where p_vault and folder_id = v_folder
  ) x;
  return jsonb_build_object('folder_id', v_folder, 'items', v_items);
end $$;
revoke all on function public.open_private_folder(text, text, uuid, boolean) from public;
grant execute on function public.open_private_folder(text, text, uuid, boolean) to anon, authenticated;

-- 5. Owner creates a folder password; only its hash is stored.
create function public.create_folder_password(
  p_folder_id uuid, p_password text, p_identifier text default null, p_expires_at timestamptz default null)
returns void language sql security invoker set search_path = '' as $$
  insert into public.folder_passwords (folder_id, password_hash, user_identifier, expires_at, is_active)
  values (p_folder_id, extensions.crypt(p_password, extensions.gen_salt('bf')), p_identifier, p_expires_at, true);
$$;
revoke all on function public.create_folder_password(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.create_folder_password(uuid, text, text, timestamptz) to authenticated;

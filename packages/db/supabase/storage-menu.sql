-- Menyu rasmlari uchun Supabase Storage bucket.
-- O'qish hamma uchun ochiq (saytda ko'rinadi); yuklash, almashtirish va
-- o'chirish faqat egasi (profiles.role = 'admin') uchun.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin')
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "menu: egasi yuklaydi" on storage.objects;
drop policy if exists "menu: egasi almashtiradi" on storage.objects;
drop policy if exists "menu: egasi o'chiradi" on storage.objects;
create policy "menu: egasi yuklaydi" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu' and (select public.is_admin()));
create policy "menu: egasi almashtiradi" on storage.objects for update to authenticated
  using (bucket_id = 'menu' and (select public.is_admin()));
create policy "menu: egasi o'chiradi" on storage.objects for delete to authenticated
  using (bucket_id = 'menu' and (select public.is_admin()));

-- remove() o'chiriladigan obyektni o'qiy olishi kerak
drop policy if exists "menu: egasi ko'radi" on storage.objects;
create policy "menu: egasi ko'radi" on storage.objects for select to authenticated
  using (bucket_id = 'menu' and (select public.is_admin()));

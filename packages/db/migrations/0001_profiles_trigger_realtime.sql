-- Yangi foydalanuvchi ro'yxatdan o'tganda profil avtomatik yaratiladi.
-- security definer + bo'sh search_path: Supabase tavsiya qilgan xavfsiz shakl.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.phone);
  return new;
end;
$$;
--> statement-breakpoint
revoke execute on function public.handle_new_user() from public, anon, authenticated;
--> statement-breakpoint
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
--> statement-breakpoint
-- Oshxona ekrani va admin panel yangi buyurtma/bronlarni jonli ko'radi.
alter publication supabase_realtime add table public.orders, public.reservations;

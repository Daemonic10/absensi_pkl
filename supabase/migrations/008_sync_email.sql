-- =====================================================================
-- 008: sinkronisasi email auth.users -> public.users saat user ganti email
--   Ketika user mengonfirmasi perubahan email lewat pengaturan akun
--   (supabase.auth.updateUser), Supabase mengubah auth.users.email.
--   Trigger ini memastikan kolom email di public.users ikut terbarui
--   agar tampilan admin dan edit akun tidak memakai email lama.
-- Jalankan SETELAH 001. Aman dijalankan ulang.
-- =====================================================================

create or replace function public.handle_user_email_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.users set email = new.email where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated after update of email on auth.users
for each row execute function public.handle_user_email_updated();

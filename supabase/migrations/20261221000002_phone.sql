-- MILICA GELUK | Football Tips — broj telefona za registraciju i prijavu (bez SMS-a)
-- Dodaje kolonu phone u profiles, ažurira trigger za nove korisnike i bezbednu funkciju
-- koja za tačan broj telefona vraća samo email (koristi se pri prijavi brojem telefona).

alter table public.profiles add column if not exists phone text;

create unique index if not exists profiles_phone_unique
  on public.profiles (phone)
  where phone is not null and phone <> '';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.find_email_by_phone(p_phone text)
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.email from public.profiles p
  where p.phone = btrim(coalesce(p_phone, ''))
  limit 1;
$$;

revoke all on function public.find_email_by_phone(text) from public;
grant execute on function public.find_email_by_phone(text) to anon, authenticated;

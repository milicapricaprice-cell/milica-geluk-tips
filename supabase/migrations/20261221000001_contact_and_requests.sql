-- =====================================================================
-- MILICA GELUK | Football Tips
-- Kontakt poruke i zahtevi za članstvo.
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABELE
-- ---------------------------------------------------------------------

-- Poruke posetilaca sa kontakt forme. Svi mogu da upišu poruku,
-- a samo admin može da ih čita i menja (pročitano / nepročitano).
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  message text not null check (char_length(btrim(message)) between 1 and 4000),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_created_idx on public.contact_messages (created_at desc);

-- Zahtevi za članstvo. Korisnik vidi i upisuje samo svoje zahteve,
-- admin vidi i menja sve. Dva ista zahteva na čekanju nisu moguća.
create table if not exists public.membership_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  plan text not null check (plan in ('weekly', 'monthly')),
  status text not null default 'na cekanju' check (status in ('na cekanju', 'odobren', 'odbijen')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists membership_requests_user_idx on public.membership_requests (user_id, created_at desc);
create unique index if not exists membership_requests_pending_unique
  on public.membership_requests (user_id, plan)
  where status = 'na cekanju';

-- ---------------------------------------------------------------------
-- 2. TRIGERI
-- ---------------------------------------------------------------------

drop trigger if exists membership_requests_set_updated_at on public.membership_requests;
create trigger membership_requests_set_updated_at
  before update on public.membership_requests
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY I PRAVA
-- ---------------------------------------------------------------------

alter table public.contact_messages enable row level security;
alter table public.membership_requests enable row level security;

grant insert on public.contact_messages to anon, authenticated;
grant select, update on public.contact_messages to authenticated;

grant select, insert, update on public.membership_requests to authenticated;

-- contact_messages: svako može da upiše samo novu, nepročitanu poruku.
drop policy if exists "contact_messages_insert_public" on public.contact_messages;
create policy "contact_messages_insert_public" on public.contact_messages
  for insert to anon, authenticated
  with check (is_read = false);

drop policy if exists "contact_messages_admin_select" on public.contact_messages;
create policy "contact_messages_admin_select" on public.contact_messages
  for select to authenticated
  using (public.is_admin());

drop policy if exists "contact_messages_admin_update" on public.contact_messages;
create policy "contact_messages_admin_update" on public.contact_messages
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- membership_requests: korisnik vidi svoje, admin vidi sve.
drop policy if exists "membership_requests_select_own_or_admin" on public.membership_requests;
create policy "membership_requests_select_own_or_admin" on public.membership_requests
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Korisnik upisuje samo svoj zahtev, uvek sa statusom "na cekanju".
drop policy if exists "membership_requests_insert_own_pending" on public.membership_requests;
create policy "membership_requests_insert_own_pending" on public.membership_requests
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'na cekanju');

-- Samo admin menja status zahteva.
drop policy if exists "membership_requests_admin_update" on public.membership_requests;
create policy "membership_requests_admin_update" on public.membership_requests
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 4. ODOBRAVANJE ZAHTEVA (jedna transakcija: članarina + status)
-- ---------------------------------------------------------------------

create or replace function public.approve_membership_request(req_id uuid)
returns public.memberships
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.membership_requests;
  days integer;
  m public.memberships;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Nemaš dozvolu za ovu akciju.' using errcode = '42501';
  end if;

  select * into r from public.membership_requests where id = req_id for update;
  if not found then
    raise exception 'Zahtev ne postoji.' using errcode = 'P0002';
  end if;
  if r.status <> 'na cekanju' then
    raise exception 'Zahtev je već obrađen.' using errcode = 'P0001';
  end if;

  days := case r.plan when 'weekly' then 7 when 'monthly' then 30 else null end;
  if days is null then
    raise exception 'Nepoznat plan.' using errcode = 'P0001';
  end if;

  insert into public.memberships (user_id, plan, starts_at, expires_at, status)
  values (r.user_id, r.plan, current_date, current_date + days, 'active')
  returning * into m;

  update public.membership_requests set status = 'odobren' where id = r.id;
  return m;
end;
$$;

revoke all on function public.approve_membership_request(uuid) from public;
grant execute on function public.approve_membership_request(uuid) to authenticated;

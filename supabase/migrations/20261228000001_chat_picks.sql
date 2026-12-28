-- =====================================================================
-- MILICA GELUK | Football Tips — chat kanal (tipovi zajednice)
-- Gost ili prijavljen korisnik može da pošalje SAMO meč, tip i kvotu.
-- Nema slobodnog teksta. Ime, email i poruka nisu mogući.
-- Brisanje je dozvoljeno samo adminu.
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABELA
-- ---------------------------------------------------------------------

create table if not exists public.chat_picks (
  id uuid primary key default gen_random_uuid(),
  -- Meč u formatu "Domaćin - Gost" (crta ili duža crta), bez slobodnog teksta.
  match text not null check (
    char_length(btrim(match)) between 5 and 80
    and btrim(match) ~ '^[[:alnum:] .,''&()/–-]+$'
    and btrim(match) ~ '[-–]'
  ),
  -- Tip je ograničen na ponuđene opcije.
  pick text not null check (pick in ('1', 'X', '2', '1X', '12', 'X2', 'GG', '3+')),
  -- Kvota od 1.01 do 100.00, najviše dve decimale.
  odds numeric(6, 2) not null check (odds >= 1.01 and odds <= 100.00),
  created_at timestamptz not null default now()
);

create index if not exists chat_picks_created_idx on public.chat_picks (created_at desc);

-- ---------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY I PRAVA
-- ---------------------------------------------------------------------

alter table public.chat_picks enable row level security;

grant select, insert on public.chat_picks to anon, authenticated;
grant delete on public.chat_picks to authenticated;

-- Svako (gost i prijavljen) vidi chat.
drop policy if exists "chat_picks_select_public" on public.chat_picks;
create policy "chat_picks_select_public" on public.chat_picks
  for select to anon, authenticated
  using (true);

-- Svako može da upiše nov tip. Polja su već ograničena check pravilima iznad.
drop policy if exists "chat_picks_insert_public" on public.chat_picks;
create policy "chat_picks_insert_public" on public.chat_picks
  for insert to anon, authenticated
  with check (true);

-- Samo admin briše tipove (moderacija).
drop policy if exists "chat_picks_admin_delete" on public.chat_picks;
create policy "chat_picks_admin_delete" on public.chat_picks
  for delete to authenticated
  using (public.is_admin());

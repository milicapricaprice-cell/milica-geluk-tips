-- =====================================================================
-- MILICA GELUK | Football Tips
-- Inicijalna šema baze, RLS pravila, trigeri i početni besplatni tipovi.
--
-- Pokreni ovaj fajl u Supabase SQL Editor-u (ili preko `supabase db push`).
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABELE
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.tips (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  competition text not null default '',
  match text not null,
  selection text not null,
  odds numeric(6, 2) not null check (odds > 1),
  analysis text not null default '',
  access text not null default 'free' check (access in ('free', 'vip')),
  status text not null default 'published' check (status in ('published', 'draft')),
  kickoff_at timestamptz,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null default 'monthly' check (plan in ('weekly', 'monthly', 'season')),
  starts_at date not null default current_date,
  expires_at date not null,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memberships_dates_check check (expires_at >= starts_at)
);

create index if not exists tips_status_access_idx on public.tips (status, access, kickoff_at);
create index if not exists memberships_user_idx on public.memberships (user_id, status, expires_at);
create index if not exists profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------
-- 2. POMOĆNE FUNKCIJE (security definer — bezbedne od rekurzije RLS-a)
-- ---------------------------------------------------------------------

create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid and p.role = 'admin'
  );
$$;

create or replace function public.has_active_membership(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = uid
      and m.status = 'active'
      and m.starts_at <= current_date
      and m.expires_at >= current_date
  );
$$;

revoke all on function public.is_admin(uuid) from public;
revoke all on function public.has_active_membership(uuid) from public;
grant execute on function public.is_admin(uuid) to anon, authenticated;
grant execute on function public.has_active_membership(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. TRIGERI
-- ---------------------------------------------------------------------

-- Automatski kreira profil za svakog novog korisnika u auth.users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ažuriranje updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists tips_set_updated_at on public.tips;
create trigger tips_set_updated_at
  before update on public.tips
  for each row execute function public.set_updated_at();

drop trigger if exists memberships_set_updated_at on public.memberships;
create trigger memberships_set_updated_at
  before update on public.memberships
  for each row execute function public.set_updated_at();

-- Korisnik ne može sam sebi da promeni ulogu ili email.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin(auth.uid()) then
    new.role := old.role;
    new.email := old.email;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.tips enable row level security;
alter table public.memberships enable row level security;

-- Prava na nivou tabele (RLS odlučuje šta ko vidi i menja).
grant select on public.tips to anon, authenticated;
grant select, insert, update, delete on public.tips to authenticated;

grant select, update on public.profiles to authenticated;

grant select, insert, update, delete on public.memberships to authenticated;

-- profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- tips: svi vide besplatne objavljene tipove.
-- VIP tipove vide samo admini i korisnici sa aktivnom članarinom.
drop policy if exists "tips_select_allowed" on public.tips;
create policy "tips_select_allowed" on public.tips
  for select to anon, authenticated
  using (
    public.is_admin()
    or (
      status = 'published'
      and (access = 'free' or public.has_active_membership())
    )
  );

drop policy if exists "tips_admin_insert" on public.tips;
create policy "tips_admin_insert" on public.tips
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "tips_admin_update" on public.tips;
create policy "tips_admin_update" on public.tips
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "tips_admin_delete" on public.tips;
create policy "tips_admin_delete" on public.tips
  for delete to authenticated
  using (public.is_admin());

-- memberships: korisnik vidi samo svoju članarinu; admin vidi i menja sve.
drop policy if exists "memberships_select_own_or_admin" on public.memberships;
create policy "memberships_select_own_or_admin" on public.memberships
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "memberships_admin_insert" on public.memberships;
create policy "memberships_admin_insert" on public.memberships
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "memberships_admin_update" on public.memberships;
create policy "memberships_admin_update" on public.memberships
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "memberships_admin_delete" on public.memberships;
create policy "memberships_admin_delete" on public.memberships
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- 5. POSTOJEĆI KORISNICI (backfill profila)
-- ---------------------------------------------------------------------

insert into public.profiles (id, email, full_name)
select u.id, coalesce(u.email, ''), coalesce(u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 6. POČETNI BESPLATNI TIPOVI (samo ako tabela tips još nema podatke)
-- ---------------------------------------------------------------------

insert into public.tips (title, competition, match, selection, odds, analysis, access, status, kickoff_at)
select v.title, v.competition, v.match, v.selection, v.odds, v.analysis, v.access, v.status, v.kickoff_at
from (values
  (
    'Derbi kola bez iznenađenja', 'Premier League', 'Arsenal – Chelsea',
    'Arsenal pobeda ili nerešeno (1X)', 1.55::numeric,
    'Arsenal je u odličnoj formi kod kuće i retko gubi u velikim utakmicama. Chelsea ima problema u odbrani, ali ima kvalitet za gol. Zato je najsigurnija opcija 1X uz solidnu kvotu.',
    'free', 'published', now() + interval '1 day'
  ),
  (
    'La Liga — siguran gol-festival', 'La Liga', 'Barcelona – Sevilla',
    'Više od 2.5 gola', 1.65::numeric,
    'Barcelona igra otvoreno i daje mnogo golova na domaćem terenu. Sevilla napada u kontri i već godinama ne zna da se brani na Nou Campu. Očekujem otvoren meč sa najmanje tri gola.',
    'free', 'published', now() + interval '2 days'
  ),
  (
    'Serie A — taktička borba', 'Serie A', 'Inter – Juventus',
    'Manje od 3.5 gola', 1.50::numeric,
    'Derbi dva najtaktiziranija tima u Italiji. Obe ekipe prvo gledaju da ne izgube, a Juventus igra veoma čvrsto u gostima. Očekujem mali broj prilika i čvrst rezultat.',
    'free', 'published', now() + interval '3 days'
  ),
  (
    'Liga šampiona sredom', 'Liga šampiona', 'Bayern – PSG',
    'Obe ekipe daju gol', 1.60::numeric,
    'Dva napadačka giganta sa nestabilnim odbranama. Bayern dominira kod kuće, a PSG ima brzinu u napadu za kontre. Golovi na obe strane su realna opcija.',
    'free', 'published', now() + interval '4 days'
  )
) as v(title, competition, match, selection, odds, analysis, access, status, kickoff_at)
where not exists (select 1 from public.tips);

-- Primer VIP tipova (nevidljivi su neovlašćenim korisnicima zbog RLS-a).
insert into public.tips (title, competition, match, selection, odds, analysis, access, status, kickoff_at)
select v.title, v.competition, v.match, v.selection, v.odds, v.analysis, v.access, v.status, v.kickoff_at
from (values
  (
    'VIP: Zlatni tip vikenda', 'Premier League', 'Liverpool – Manchester City',
    'Liverpool pobeda', 2.10::numeric,
    'Anfield je tvrđava, a Liverpool u poslednjih deset utakmica kod kuće ima sedam pobeda. City igra bez dva ključna igrača u vezi. Vrednost je na domaćinu.',
    'vip', 'published', now() + interval '1 day 3 hours'
  ),
  (
    'VIP: Derbi Madrida', 'La Liga', 'Real Madrid – Atletico Madrid',
    'Real Madrid pobeda uz oba tima da daju gol', 2.35::numeric,
    'Real je kvalitetniji u napadu i igra pred svojom publikom. Atletico gotovo uvek pronađe gol iz prekida, pa očekujem pobedu Reala uz golove na obe strane.',
    'vip', 'published', now() + interval '2 days 3 hours'
  )
) as v(title, competition, match, selection, odds, analysis, access, status, kickoff_at)
where not exists (select 1 from public.tips where access = 'vip');

-- =====================================================================
-- NAKON KREIRANJA PRVOG ADMINA:
--   Registruj se na sajtu, zatim u SQL Editor-u pokreni:
--   update public.profiles set role = 'admin' where email = 'tvoj@email.com';
-- =====================================================================

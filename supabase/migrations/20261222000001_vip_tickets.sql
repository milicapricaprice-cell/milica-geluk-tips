-- =====================================================================
-- MILICA GELUK | Football Tips — VIP tiket (2 tipa)
-- Tabela za VIP tikete sa dva tipa, ukupnom kvotom i vremenom početka.
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- =====================================================================

create table if not exists public.vip_tickets (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  leg1_match text not null,
  leg1_selection text not null,
  leg1_odds numeric(6, 2) not null check (leg1_odds > 1),
  leg1_kickoff_at timestamptz,
  leg2_match text not null,
  leg2_selection text not null,
  leg2_odds numeric(6, 2) not null check (leg2_odds > 1),
  leg2_kickoff_at timestamptz,
  total_odds numeric(10, 2) not null check (total_odds > 1),
  status text not null default 'published' check (status in ('published', 'draft')),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vip_tickets_status_idx on public.vip_tickets (status, created_at desc);

drop trigger if exists vip_tickets_set_updated_at on public.vip_tickets;
create trigger vip_tickets_set_updated_at
  before update on public.vip_tickets
  for each row execute function public.set_updated_at();

alter table public.vip_tickets enable row level security;

grant select, insert, update, delete on public.vip_tickets to authenticated;

-- VIP tikete vide samo admini i korisnici sa aktivnom članarinom.
drop policy if exists "vip_tickets_select_allowed" on public.vip_tickets;
create policy "vip_tickets_select_allowed" on public.vip_tickets
  for select to authenticated
  using (
    public.is_admin()
    or (
      status = 'published'
      and public.has_active_membership()
    )
  );

drop policy if exists "vip_tickets_admin_insert" on public.vip_tickets;
create policy "vip_tickets_admin_insert" on public.vip_tickets
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "vip_tickets_admin_update" on public.vip_tickets;
create policy "vip_tickets_admin_update" on public.vip_tickets
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "vip_tickets_admin_delete" on public.vip_tickets;
create policy "vip_tickets_admin_delete" on public.vip_tickets
  for delete to authenticated
  using (public.is_admin());

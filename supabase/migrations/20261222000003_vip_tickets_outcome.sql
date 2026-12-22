-- MILICA GELUK | Football Tips — ishod VIP tiketa (2 tipa)
-- Dodaje outcome kolone u vip_tickets i javnu istoriju rešenih VIP tiketa.
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).

alter table public.vip_tickets add column if not exists outcome text not null default 'na cekanju';
alter table public.vip_tickets add column if not exists outcome_note text not null default '';
alter table public.vip_tickets add column if not exists outcome_at timestamp with time zone;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'vip_tickets_outcome_check') then
    alter table public.vip_tickets
      add constraint vip_tickets_outcome_check
      check (outcome in ('na cekanju', 'dobitak', 'gubitak', 'vraceno'));
  end if;
end $$;

create or replace function public.public_vip_ticket_history()
returns table(
  id uuid,
  title text,
  leg1_match text,
  leg1_selection text,
  leg1_odds numeric,
  leg2_match text,
  leg2_selection text,
  leg2_odds numeric,
  total_odds numeric,
  outcome text,
  outcome_at timestamp with time zone,
  created_at timestamp with time zone
)
language sql
security definer
set search_path = public
as $$
  select t.id, t.title, t.leg1_match, t.leg1_selection, t.leg1_odds,
         t.leg2_match, t.leg2_selection, t.leg2_odds, t.total_odds,
         t.outcome, t.outcome_at, t.created_at
  from public.vip_tickets t
  where t.status = 'published'
    and t.outcome <> 'na cekanju'
  order by coalesce(t.outcome_at, t.created_at) desc;
$$;

revoke all on function public.public_vip_ticket_history() from public;
grant execute on function public.public_vip_ticket_history() to anon, authenticated;

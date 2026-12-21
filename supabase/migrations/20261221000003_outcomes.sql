-- MILICA GELUK | Football Tips — ishodi tipova i besplatni tipovi samo za prijavljene

alter table public.tips add column if not exists outcome text not null default 'na cekanju';
alter table public.tips add column if not exists outcome_note text not null default '';
alter table public.tips add column if not exists outcome_at timestamp with time zone;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tips_outcome_check') then
    alter table public.tips
      add constraint tips_outcome_check
      check (outcome in ('na cekanju', 'dobitak', 'gubitak', 'vraceno'));
  end if;
end $$;

-- Gost (anon) više ne čita tipove. Prijavljeni čita besplatne tipove;
-- VIP sadržaj samo aktivni članovi i admin.
drop policy if exists tips_select_allowed on public.tips;
drop policy if exists tips_select_authenticated on public.tips;
create policy tips_select_authenticated on public.tips
  for select to authenticated
  using (
    public.is_admin()
    or (status = 'published' and (access = 'free' or public.has_active_membership()))
  );

-- Javni spisak ishoda VIP tipova (bez sadržaja), da gost vidi da tip postoji i kakav je ishod.
create or replace function public.public_vip_outcomes()
returns table(outcome text, outcome_at timestamp with time zone)
language sql
stable
security definer
set search_path to 'public'
as $$
  select t.outcome, t.outcome_at
  from public.tips t
  where t.status = 'published' and t.access = 'vip'
  order by t.created_at desc;
$$;

revoke all on function public.public_vip_outcomes() from public;
grant execute on function public.public_vip_outcomes() to anon, authenticated;

-- MILICA GELUK | Football Tips — javni prikaz bivših VIP tipova kao "Moji tipovi"
-- Ne menja podatke i ne dira postojeće tabele, RLS politike ni postojeće funkcije.
create or replace function public.public_moji_tipovi()
returns table (id uuid, title text, competition text, match text, selection text, odds numeric, analysis text, kickoff_at timestamptz, created_at timestamptz, outcome text, outcome_at timestamptz)
language sql stable security definer set search_path to 'public'
as $$
  select t.id, t.title, t.competition, t.match, t.selection, t.odds, t.analysis, t.kickoff_at, t.created_at, t.outcome, t.outcome_at
  from public.tips t
  where t.status = 'published' and t.access = 'vip'
  order by coalesce(t.kickoff_at, t.created_at) desc;
$$;
revoke all on function public.public_moji_tipovi() from public;
grant execute on function public.public_moji_tipovi() to anon, authenticated;

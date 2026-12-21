-- MILICA GELUK | Football Tips — javna istorija VIP tipova (vide i neprijavljeni)
-- Vraća podatke o objavljenim VIP tipovima i njihov ishod, bez ograničenja na prijavu.

create or replace function public.public_vip_history()
returns table(
  id uuid,
  title text,
  competition text,
  match text,
  selection text,
  odds numeric,
  kickoff_at timestamp with time zone,
  created_at timestamp with time zone,
  outcome text,
  outcome_at timestamp with time zone
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select t.id, t.title, t.competition, t.match, t.selection, t.odds,
         t.kickoff_at, t.created_at, t.outcome, t.outcome_at
  from public.tips t
  where t.status = 'published' and t.access = 'vip'
  order by t.created_at desc;
$$;

revoke all on function public.public_vip_history() from public;
grant execute on function public.public_vip_history() to anon, authenticated;

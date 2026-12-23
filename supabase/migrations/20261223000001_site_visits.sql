-- =====================================================================
-- MILICA GELUK | Football Tips — statistika poseta sajta
-- Kreira tabelu site_visits, RLS politike i RPC za admin statistiku.
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- Ne dira ostale tabele ni podatke.
-- =====================================================================

create table if not exists public.site_visits (
  id uuid primary key default gen_random_uuid(),
  visited_at timestamp with time zone not null default now(),
  visitor_id text not null,
  path text not null default ''
);

create index if not exists site_visits_visited_at_idx on public.site_visits (visited_at desc);

alter table public.site_visits enable row level security;

drop policy if exists site_visits_insert_public on public.site_visits;
create policy site_visits_insert_public on public.site_visits
  for insert to anon, authenticated
  with check (
    char_length(visitor_id) between 8 and 100
    and char_length(path) <= 500
  );

drop policy if exists site_visits_select_admin on public.site_visits;
create policy site_visits_select_admin on public.site_visits
  for select to authenticated
  using (
    public.is_admin()
    or coalesce(auth.jwt() ->> 'email', '') = 'milicapricaprice@gmail.com'
  );

revoke all on public.site_visits from anon, authenticated;
grant insert on public.site_visits to anon, authenticated;
grant select on public.site_visits to authenticated;

create or replace function public.admin_visit_stats()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not (
    public.is_admin(auth.uid())
    or coalesce(auth.jwt() ->> 'email', '') = 'milicapricaprice@gmail.com'
  ) then
    raise exception 'Samo admin može da vidi statistiku poseta.' using errcode = '42501';
  end if;

  with visits as (
    select * from public.site_visits where path <> '__ping__'
  )
  select jsonb_build_object(
    'today_visits', count(*) filter (where (visited_at at time zone 'Europe/Belgrade')::date = (now() at time zone 'Europe/Belgrade')::date),
    'today_visitors', count(distinct visitor_id) filter (where (visited_at at time zone 'Europe/Belgrade')::date = (now() at time zone 'Europe/Belgrade')::date),
    'month_visits', count(*) filter (where date_trunc('month', visited_at at time zone 'Europe/Belgrade') = date_trunc('month', now() at time zone 'Europe/Belgrade')),
    'month_visitors', count(distinct visitor_id) filter (where date_trunc('month', visited_at at time zone 'Europe/Belgrade') = date_trunc('month', now() at time zone 'Europe/Belgrade')),
    'week_visits', count(*) filter (where visited_at >= now() - interval '7 days'),
    'week_visitors', count(distinct visitor_id) filter (where visited_at >= now() - interval '7 days')
  ) into result from visits;

  result := result || jsonb_build_object(
    'online_visitors', (
      select count(distinct visitor_id)
      from public.site_visits
      where visited_at >= now() - interval '5 minutes'
    )
  );

  return result::json;
end;
$$;

revoke all on function public.admin_visit_stats() from public;
grant execute on function public.admin_visit_stats() to authenticated;

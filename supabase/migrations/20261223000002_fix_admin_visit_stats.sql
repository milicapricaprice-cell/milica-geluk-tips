-- =====================================================================
-- MILICA GELUK | Football Tips — ispravka admin_visit_stats()
-- Stara verzija je koristila json || json (ne postoji u PostgreSQL-u).
-- Sada se koristi jsonb i rezultat se vraća kao json.
-- Isto ime, isti potpis, iste privilegije (anon ne sme, samo admin).
-- =====================================================================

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
revoke all on function public.admin_visit_stats() from anon;
grant execute on function public.admin_visit_stats() to authenticated;

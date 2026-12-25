-- =====================================================================
-- MILICA GELUK | Football Tips — obaveštenja za prijavljene korisnike
-- Javna lista novih VIP stavki BEZ sadržaja: samo naziv tipa i kvote.
-- Ne menja tabele, ne menja postojeće politike i ne otkriva VIP analizu.
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- =====================================================================

create or replace function public.public_vip_alerts()
returns table (
  id uuid,
  kind text,
  selection text,
  odds numeric,
  leg1_selection text,
  leg1_odds numeric,
  leg2_selection text,
  leg2_odds numeric,
  total_odds numeric,
  created_at timestamp with time zone
)
language sql
stable
security definer
set search_path = 'public'
as $$
  select * from (
    select t.id, 'tip'::text as kind, t.selection, t.odds,
           null::text as leg1_selection, null::numeric as leg1_odds,
           null::text as leg2_selection, null::numeric as leg2_odds,
           null::numeric as total_odds, t.created_at
    from public.tips t
    where t.status = 'published' and t.access = 'vip'
    union all
    select v.id, 'tiket'::text as kind, null::text as selection, null::numeric as odds,
           v.leg1_selection, v.leg1_odds,
           v.leg2_selection, v.leg2_odds,
           v.total_odds, v.created_at
    from public.vip_tickets v
    where v.status = 'published'
  ) a
  order by a.created_at desc
  limit 40;
$$;

revoke all on function public.public_vip_alerts() from public;
grant execute on function public.public_vip_alerts() to authenticated;

-- Facebook prijava: ime korisnika iz Facebook profila može biti u polju "full_name" ili "name".
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

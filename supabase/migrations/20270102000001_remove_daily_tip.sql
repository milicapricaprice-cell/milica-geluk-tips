-- MILICA GELUK: uklanjanje dnevnog tipa i automatski novi izbor.
-- Kolona removed_single čuva već uklonjene tipove za taj dan (da novi izbor ne bude isti).
-- Funkcija menja samo single_tip, outcomes i resolved za dati dan.

alter table public.daily_offers
  add column if not exists removed_single jsonb not null default '[]'::jsonb;

create or replace function public.replace_daily_offer_single(
  p_offer_date date,
  p_single jsonb,
  p_removed jsonb default null,
  p_outcomes jsonb default null,
  p_resolved boolean default false
)
returns setof public.daily_offers
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.daily_offers
  set single_tip = p_single,
      removed_single = coalesce(p_removed, removed_single),
      outcomes = coalesce(p_outcomes, outcomes),
      resolved = coalesce(p_resolved, false),
      resolved_at = case when coalesce(p_resolved, false) then coalesce(resolved_at, now()) else null end,
      updated_at = now()
  where offer_date = p_offer_date;
  return query select * from public.daily_offers where offer_date = p_offer_date;
end;
$function$;

grant execute on function public.replace_daily_offer_single(date, jsonb, jsonb, jsonb, boolean) to anon, authenticated;

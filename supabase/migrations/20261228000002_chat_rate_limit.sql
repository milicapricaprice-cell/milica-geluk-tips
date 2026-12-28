-- =====================================================================
-- MILICA GELUK | Football Tips — chat ograničenje na serveru
-- Jedan tip po gostu (IP adresa) i po prijavljenom korisniku na 15 sekundi.
-- Ograničenje je u bazi, pa važi i ako se zaobiđe forma u pregledaču.
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABELA SA ZADNJIM VREMENOM POŠILJANJA (nije javna)
-- ---------------------------------------------------------------------

create table if not exists public.chat_rate_limits (
  key_hash text primary key,
  last_at timestamptz not null
);

alter table public.chat_rate_limits enable row level security;
revoke all on public.chat_rate_limits from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. FUNKCIJA KOJA PROVERAVA 15 SEKUNDI
-- ---------------------------------------------------------------------

create or replace function public.chat_picks_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  h jsonb;
  ip text;
  uid uuid := auth.uid();
  k text;
begin
  -- Serverski upisi (service_role) nisu ograničeni.
  if auth.role() = 'service_role' then
    return new;
  end if;

  begin
    h := coalesce(current_setting('request.headers', true), '{}')::jsonb;
  exception when others then
    h := '{}'::jsonb;
  end;

  if uid is not null then
    k := 'u:' || uid::text;
  else
    ip := coalesce(
      nullif(btrim(h->>'cf-connecting-ip'), ''),
      nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), '')
    );
    k := 'i:' || coalesce(ip, 'unknown');
  end if;

  -- Čuvamo samo heš, ne pravu IP adresu.
  k := encode(digest(k, 'sha256'), 'hex');

  begin
    insert into public.chat_rate_limits (key_hash, last_at)
    values (k, clock_timestamp());
  exception when unique_violation then
    update public.chat_rate_limits
       set last_at = clock_timestamp()
     where key_hash = k
       and last_at <= clock_timestamp() - interval '15 seconds';
    if not found then
      raise exception using
        errcode = 'P0001',
        message = 'Previše brzo. Sačekaj 15 sekundi pre sledećeg tipa.';
    end if;
  end;

  return new;
end;
$$;

revoke all on function public.chat_picks_rate_limit() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. TRIGGER NA CHAT_PICKS
-- ---------------------------------------------------------------------

drop trigger if exists chat_picks_rate_limit_trigger on public.chat_picks;
create trigger chat_picks_rate_limit_trigger
  after insert on public.chat_picks
  for each row
  execute function public.chat_picks_rate_limit();

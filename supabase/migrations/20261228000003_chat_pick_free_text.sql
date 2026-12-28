-- =====================================================================
-- MILICA GELUK | Football Tips — chat: tip se upisuje slobodno
-- Gost sam upisuje tip (npr. "2", "GG", "domaćin pobeđuje").
-- Tip je i dalje ograničen: 1–40 znakova, samo slova, brojevi i
-- znakovi . , ' & ( ) / + - (nema HTML-a ni slobodnog teksta).
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- =====================================================================

alter table public.chat_picks drop constraint if exists chat_picks_pick_check;
alter table public.chat_picks drop constraint if exists chat_picks_pick_free_check;

alter table public.chat_picks
  add constraint chat_picks_pick_free_check check (
    char_length(btrim(pick)) between 1 and 40
    and btrim(pick) ~ '^[[:alnum:] .,''&()/+/–-]+$'
  );

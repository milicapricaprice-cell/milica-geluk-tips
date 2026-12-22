# -*- coding: utf-8 -*-
# Patch 2/2: index.html, kontakt.js, autofill.js, styles.css, migracija
import io, os

def patch(path, pairs):
    s = io.open(path, encoding='utf-8').read()
    for old, new in pairs:
        n = s.count(old)
        if n != 1:
            raise SystemExit('%s: expected 1 match, got %d for: %r' % (path, n, old[:80]))
        s = s.replace(old, new)
    io.open(path, 'w', encoding='utf-8').write(s)

# ---------- index.html ----------
index = []

index.append((r'''  <link rel="stylesheet" href="./styles.css?v=4">''', r'''  <link rel="stylesheet" href="./styles.css?v=5">'''))

index.append((r'''          <button class="admin-tab is-active" data-tab="tips" type="button">Tipovi</button>
          <button class="admin-tab" data-tab="users" type="button">Korisnici</button>''', r'''          <button class="admin-tab is-active" data-tab="tips" type="button">Tipovi</button>
          <button class="admin-tab" data-tab="tiket" type="button">VIP tiket</button>
          <button class="admin-tab" data-tab="users" type="button">Korisnici</button>'''))

index.append((r'''        <!-- KORISNICI -->
        <div class="admin-panel" id="adminUsersPanel" hidden>''', r'''        <!-- VIP TIKET (2 TIPA) -->
        <div class="admin-panel" id="adminTicketPanel" hidden>
          <div class="admin-form-card">
            <h3 id="ticketFormTitle">Novi VIP tiket (2 tipa)</h3>
            <form id="ticketForm" novalidate>
              <input type="hidden" id="ticketId" value="">
              <div class="form-grid">
                <div class="field field-full">
                  <span>Naslov</span>
                  <input type="text" id="ticketTitle" name="title" maxlength="120" placeholder="npr. VIP tiket dana (opciono)">
                </div>
              </div>
              <div class="ticket-form-legs">
                <div class="form-grid">
                  <div class="field">
                    <span>1. par / meč</span>
                    <input type="text" id="ticketMatch1" maxlength="120" placeholder="npr. Arsenal – Chelsea">
                    <span class="field-hint" id="ticketTimeHint1">Unesi par i vreme se povlači iz rasporeda.</span>
                  </div>
                  <div class="field">
                    <span>1. tip (opcija)</span>
                    <input type="text" id="ticketSelection1" maxlength="160" placeholder="npr. 1 ili GG">
                  </div>
                  <div class="field">
                    <span>1. kvota</span>
                    <input type="number" id="ticketOdds1" step="0.01" min="1" max="1000" placeholder="1.65">
                  </div>
                  <div class="field">
                    <span>1. početak meča</span>
                    <input type="datetime-local" id="ticketKickoff1">
                  </div>
                </div>
                <div class="form-grid">
                  <div class="field">
                    <span>2. par / meč</span>
                    <input type="text" id="ticketMatch2" maxlength="120" placeholder="npr. Real Madrid – Sevilla">
                    <span class="field-hint" id="ticketTimeHint2">Unesi par i vreme se povlači iz rasporeda.</span>
                  </div>
                  <div class="field">
                    <span>2. tip (opcija)</span>
                    <input type="text" id="ticketSelection2" maxlength="160" placeholder="npr. X2 ili 3+">
                  </div>
                  <div class="field">
                    <span>2. kvota</span>
                    <input type="number" id="ticketOdds2" step="0.01" min="1" max="1000" placeholder="1.80">
                  </div>
                  <div class="field">
                    <span>2. početak meča</span>
                    <input type="datetime-local" id="ticketKickoff2">
                  </div>
                </div>
              </div>
              <div class="form-grid" style="margin-top:16px">
                <div class="field">
                  <span>Ukupna kvota (računa se automatski)</span>
                  <output id="ticketTotalOdds" class="ticket-total-output">—</output>
                </div>
                <div class="field">
                  <span>Status</span>
                  <select id="ticketStatus" name="status">
                    <option value="draft">Nacrt</option>
                    <option value="published">Objavljen</option>
                  </select>
                </div>
              </div>
              <p class="form-error" id="ticketFormError" role="alert" hidden></p>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary" id="ticketSubmitBtn">Objavi tiket</button>
                <button type="button" class="btn btn-ghost" id="ticketCancelBtn" hidden>Odustani</button>
              </div>
            </form>
          </div>

          <div class="admin-list-head">
            <h3>VIP tiketi</h3>
            <span class="badge-soft" id="adminTicketsCount"></span>
          </div>
          <div class="admin-table-wrap">
            <table class="admin-table" id="adminTicketsTable">
              <thead>
                <tr>
                  <th>Naslov / tipovi</th>
                  <th>Ukupna kvota</th>
                  <th>Početak</th>
                  <th>Status</th>
                  <th>Akcije</th>
                </tr>
              </thead>
              <tbody id="adminTicketsBody"></tbody>
            </table>
          </div>
        </div>

        <!-- KORISNICI -->
        <div class="admin-panel" id="adminUsersPanel" hidden>'''))

index.append((r'''  <script src="./app.js?v=13"></script>
  <script src="./kontakt.js?v=12"></script>
  <script src="./telefon.js?v=8"></script>
  <script src="./analiza.js?v=6"></script>
  <script src="./autofill.js?v=4"></script>''', r'''  <script src="./app.js?v=14"></script>
  <script src="./kontakt.js?v=15"></script>
  <script src="./telefon.js?v=8"></script>
  <script src="./analiza.js?v=6"></script>
  <script src="./autofill.js?v=5"></script>'''))

patch('index.html', index)

# ---------- kontakt.js ----------
kontakt = []
kontakt.append((r'''        const panels = { tips: '#adminTipsPanel', users: '#adminUsersPanel', members: '#adminMembersPanel', messages: '#adminMessagesPanel', requests: '#adminRequestsPanel' };''', r'''        const panels = { tips: '#adminTipsPanel', tiket: '#adminTicketPanel', users: '#adminUsersPanel', members: '#adminMembersPanel', messages: '#adminMessagesPanel', requests: '#adminRequestsPanel' };'''))
patch('kontakt.js', kontakt)

# ---------- styles.css ----------
styles = []
styles.append((r'''.tip-kickoff { display: inline-flex; align-items: center; gap: 6px; }''', r'''.tip-kickoff { display: inline-flex; align-items: center; gap: 6px; }

/* VIP tiket (2 tipa) */
.ticket-badge {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
  background: rgba(242, 193, 78, 0.14); border: 1px solid rgba(242, 193, 78, 0.35);
  color: var(--gold); font-size: 11px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase;
}
.ticket-legs { display: grid; gap: 10px; position: relative; }
.ticket-leg { background: rgba(0, 0, 0, 0.25); border: 1px solid var(--line); border-radius: 14px; padding: 11px 13px; display: grid; gap: 6px; }
.ticket-leg-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.ticket-leg-head strong { font-size: 14.5px; line-height: 1.3; }
.ticket-leg-odds { flex-shrink: 0; font-size: 17px; font-weight: 800; color: var(--gold); }
.ticket-leg-meta { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted); }
.ticket-leg-meta b { color: var(--text); }
.ticket-total {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 15px;
  border-radius: 14px; background: rgba(242, 193, 78, 0.1); border: 1px solid rgba(242, 193, 78, 0.32); position: relative;
}
.ticket-total span { font-size: 11.5px; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); font-weight: 700; }
.ticket-total strong { font-size: 26px; font-weight: 800; color: var(--gold); line-height: 1; }
.ticket-total-output {
  display: block; padding: 12px 13px; border-radius: 11px; border: 1px solid rgba(242, 193, 78, 0.35);
  background: rgba(242, 193, 78, 0.08); color: var(--gold); font-size: 20px; font-weight: 800;
}
.ticket-form-legs { display: grid; gap: 16px; margin-top: 16px; }'''))
patch('styles.css', styles)

# ---------- autofill.js ----------
autofill = r'''/* MILICA GELUK | Auto-fill kickoff from match schedule */
(function () {
  'use strict';

  const BASE = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/';

  function norm(value) {
    return String(value || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function parseCsv(text) {
    const rows = [];
    let row = [], value = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { value += '"'; i++; }
        else { quoted = !quoted; }
      } else if (c === ',' && !quoted) {
        row.push(value); value = '';
      } else if ((c === '\n' || c === '\r') && !quoted) {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(value);
        if (row.some((cell) => cell !== '')) rows.push(row);
        row = []; value = '';
      } else {
        value += c;
      }
    }
    if (value !== '' || row.length) { row.push(value); rows.push(row); }
    if (!rows.length) return [];
    const headers = rows.shift().map((h) => h.trim());
    return rows.map((r) => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = (r[i] || '').trim(); });
      return obj;
    });
  }

  function samePair(a, b, c, d) {
    return (norm(a) === norm(c) && norm(b) === norm(d)) ||
           (norm(a) === norm(d) && norm(b) === norm(c));
  }

  function splitTeams(text) {
    const m = String(text || '').trim().match(/^(.+?)\s*(?:–|—|-|vs\.?|v\.?)\s*(.+)$/i);
    if (!m) return null;
    return [m[1].trim(), m[2].trim()];
  }

  let cache = null;
  async function loadFixtures() {
    if (cache) return cache;
    const summary = JSON.parse(await (await fetch(BASE + 'build_summary.json')).text());
    const leagues = Array.isArray(summary.leagues) ? summary.leagues : [];
    const season = summary.season || '2627';
    const all = [];
    await Promise.all(leagues.map(async (league) => {
      try {
        const text = await (await fetch(BASE + league.folder + '/fixtures_' + season + '.csv')).text();
        parseCsv(text).forEach((r) => all.push(Object.assign({}, r, { league: league.league })));
      } catch (e) { /* ignore */ }
    }));
    cache = all;
    return all;
  }

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  async function findFixture(matchText) {
    const teams = splitTeams(matchText);
    if (!teams) return null;
    let fixtures;
    try { fixtures = await loadFixtures(); }
    catch (e) { return null; }
    const matches = fixtures.filter((f) => samePair(f.home, f.away, teams[0], teams[1]));
    if (!matches.length) return null;
    const today = todayStr();
    const future = matches
      .filter((f) => (f.date || '') >= today)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time).localeCompare(String(b.time)));
    const chosen = future.length ? future[0] : matches.sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    if (!chosen || !chosen.date) return null;
    const time = chosen.time && /^\d{1,2}:\d{2}$/.test(chosen.time) ? chosen.time : '00:00';
    return { value: chosen.date + 'T' + time.padStart(5, '0'), date: chosen.date, time: time.padStart(5, '0') };
  }

  function fmtKickoff(value) {
    const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
    if (!m) return value;
    return m[3] + '.' + m[2] + '.' + m[1] + '. ' + m[4] + ':' + m[5];
  }

  async function autofill(matchText) {
    const found = await findFixture(matchText);
    if (!found) return;
    const kickoffInput = document.getElementById('tipKickoff');
    if (!kickoffInput || kickoffInput.value) return;
    kickoffInput.value = found.value;
  }

  // VIP tiket: kad se unese par, vreme se povlaci u polje pocetka meca.
  async function autofillLeg(matchInput, kickoffInput, hintEl) {
    if (!matchInput || !kickoffInput) return;
    const text = matchInput.value.trim();
    if (!text) { if (hintEl) hintEl.textContent = ''; return; }
    if (hintEl) hintEl.textContent = 'Trazim vreme u rasporedu…';
    const found = await findFixture(text);
    if (!found) {
      if (hintEl) hintEl.textContent = 'Par nije pronadjen u rasporedu. Unesi vreme rucno.';
      return;
    }
    const auto = kickoffInput.getAttribute('data-auto') || '';
    const current = kickoffInput.value || '';
    if (!current || current === auto) {
      kickoffInput.value = found.value;
      kickoffInput.setAttribute('data-auto', found.value);
      if (hintEl) hintEl.textContent = 'Vreme povuceno iz rasporeda: ' + fmtKickoff(found.value);
    } else {
      if (hintEl) hintEl.textContent = 'Pronadjeno vreme: ' + fmtKickoff(found.value) + ' (zadrzano je tvoje vreme).';
    }
  }

  function init() {
    const input = document.getElementById('tipMatch');
    if (input) input.addEventListener('blur', () => { autofill(input.value); });

    const legs = [
      ['ticketMatch1', 'ticketKickoff1', 'ticketTimeHint1'],
      ['ticketMatch2', 'ticketKickoff2', 'ticketTimeHint2']
    ];
    legs.forEach((ids) => {
      const matchInput = document.getElementById(ids[0]);
      const kickoffInput = document.getElementById(ids[1]);
      const hintEl = document.getElementById(ids[2]);
      if (!matchInput || !kickoffInput) return;
      matchInput.addEventListener('blur', () => { autofillLeg(matchInput, kickoffInput, hintEl); });
      kickoffInput.addEventListener('input', () => { kickoffInput.removeAttribute('data-auto'); });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
'''
io.open('autofill.js', 'w', encoding='utf-8').write(autofill)

# ---------- migracija ----------
os.makedirs('supabase/migrations', exist_ok=True)
sql = r'''-- =====================================================================
-- MILICA GELUK | Football Tips — VIP tiket (2 tipa)
-- Tabela za VIP tikete sa dva tipa, ukupnom kvotom i vremenom početka.
-- Fajl je bezbedan za ponovno pokretanje (idempotentan).
-- =====================================================================

create table if not exists public.vip_tickets (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  leg1_match text not null,
  leg1_selection text not null,
  leg1_odds numeric(6, 2) not null check (leg1_odds > 1),
  leg1_kickoff_at timestamptz,
  leg2_match text not null,
  leg2_selection text not null,
  leg2_odds numeric(6, 2) not null check (leg2_odds > 1),
  leg2_kickoff_at timestamptz,
  total_odds numeric(10, 2) not null check (total_odds > 1),
  status text not null default 'published' check (status in ('published', 'draft')),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vip_tickets_status_idx on public.vip_tickets (status, created_at desc);

drop trigger if exists vip_tickets_set_updated_at on public.vip_tickets;
create trigger vip_tickets_set_updated_at
  before update on public.vip_tickets
  for each row execute function public.set_updated_at();

alter table public.vip_tickets enable row level security;

grant select, insert, update, delete on public.vip_tickets to authenticated;

-- VIP tikete vide samo admini i korisnici sa aktivnom članarinom.
drop policy if exists "vip_tickets_select_allowed" on public.vip_tickets;
create policy "vip_tickets_select_allowed" on public.vip_tickets
  for select to authenticated
  using (
    public.is_admin()
    or (
      status = 'published'
      and public.has_active_membership()
    )
  );

drop policy if exists "vip_tickets_admin_insert" on public.vip_tickets;
create policy "vip_tickets_admin_insert" on public.vip_tickets
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "vip_tickets_admin_update" on public.vip_tickets;
create policy "vip_tickets_admin_update" on public.vip_tickets
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "vip_tickets_admin_delete" on public.vip_tickets;
create policy "vip_tickets_admin_delete" on public.vip_tickets
  for delete to authenticated
  using (public.is_admin());
'''
io.open('supabase/migrations/20261222000001_vip_tickets.sql', 'w', encoding='utf-8').write(sql)

print('patch 2 done')

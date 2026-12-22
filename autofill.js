/* MILICA GELUK | Auto-fill kickoff from match schedule */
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

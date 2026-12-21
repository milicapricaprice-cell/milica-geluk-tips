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

  async function autofill(matchText) {
    const teams = splitTeams(matchText);
    if (!teams) return;
    const kickoffInput = document.getElementById('tipKickoff');
    if (!kickoffInput || kickoffInput.value) return;
    let fixtures;
    try { fixtures = await loadFixtures(); }
    catch (e) { return; }
    const matches = fixtures.filter((f) => samePair(f.home, f.away, teams[0], teams[1]));
    if (!matches.length) return;
    const today = todayStr();
    const future = matches
      .filter((f) => (f.date || '') >= today)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time).localeCompare(String(b.time)));
    const chosen = future.length ? future[0] : matches.sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    if (!chosen || !chosen.date) return;
    const time = chosen.time && /^\d{1,2}:\d{2}$/.test(chosen.time) ? chosen.time : '00:00';
    kickoffInput.value = chosen.date + 'T' + time.padStart(5, '0');
  }

  function init() {
    const input = document.getElementById('tipMatch');
    if (!input) return;
    input.addEventListener('blur', () => { autofill(input.value); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

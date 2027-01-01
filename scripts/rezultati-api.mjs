#!/usr/bin/env node
// Rezultati — rezervni izvor (API-Football).
// Čita pending mečeve iz Supabase tabele daily_offers (preko javnog anon ključa
// iz config.js), pita API-Football za rezultate za datume koje Free plan dozvoljava
// (tekući dan ±1) i upisuje ih u javni fajl rezultati-api.json.
// Ključ se čita samo iz promenljive okruženja API_FOOTBALL_KEY (GitHub secret).
// Ako ključa nema, skripta završava bez greške i ne menja postojeći fajl.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT_FILE = path.resolve(process.cwd(), 'rezultati-api.json');
const CONFIG_FILE = path.resolve(process.cwd(), 'config.js');
const TZ = 'Europe/Belgrade';
const API_BASE = String(process.env.API_FOOTBALL_BASE || 'https://v3.football.api-sports.io').replace(/\/+$/, '');
const API_KEY = String(process.env.API_FOOTBALL_KEY || '').trim();

const PART_KEYS = ['single_tip', 'morning_tip', 'afternoon_tip', 'standard_ticket', 'ludi_ticket', 'ht_goal_tip', 'legs'];
const VOID_STATUS = { PST: 1, CANC: 1, ABD: 1, AWD: 1, WO: 1, INTR: 1 };

/* Ime tima iz API-Footballa -> ime iz open-matchday baze (iste vrednosti posle norm()). */
const ALIASES = {
  'wolves': 'wolverhampton wanderers',
  'qpr': 'queens park rangers',
  'mk dons': 'milton keynes dons',
  'accrington st': 'accrington stanley',
  'neom': 'neom sc',
  'man utd': 'manchester united',
  'man city': 'manchester city',
  'spurs': 'tottenham hotspur',
  'west ham': 'west ham united',
  'newcastle': 'newcastle united',
  'brighton': 'brighton hove albion'
};

const SUFFIX_WORDS = new Set([
  'fc', 'afc', 'cf', 'sc', 'club', 'football', 'fk', 'sk', 'sv', 'ac', 'as', 'ss', 'us',
  'cs', 'ca', 'cd', 'ud', 'rcd', 'sd', 'bc', 'if', 'ik', 'bk', 'nk', 'kf', 'the'
]);

function norm(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function teamNames(name) {
  const base = norm(name);
  const alias = ALIASES[base] || base;
  return { full: alias, tokens: alias.split(' ').filter((t) => t && !SUFFIX_WORDS.has(t)) };
}

function tokenEqual(a, b) {
  if (a === b) return true;
  if (a.length >= 2 && b.length >= 2 && (a.startsWith(b) || b.startsWith(a))) return true;
  return false;
}

function teamScore(aName, bName) {
  const a = teamNames(aName), b = teamNames(bName);
  if (!a.tokens.length || !b.tokens.length) return 0;
  if (a.full === b.full) return 1;
  if (a.tokens.join(' ') === b.tokens.join(' ')) return 0.98;
  const aStr = ' ' + a.tokens.join(' ') + ' ';
  const bStr = ' ' + b.tokens.join(' ') + ' ';
  if (aStr.includes(bStr) || bStr.includes(aStr)) return 0.92;
  const usedB = new Set();
  let hits = 0;
  a.tokens.forEach((ta) => {
    for (let i = 0; i < b.tokens.length; i++) {
      if (usedB.has(i)) continue;
      if (tokenEqual(ta, b.tokens[i])) { usedB.add(i); hits++; break; }
    }
  });
  const precision = hits / a.tokens.length;
  const recall = hits / b.tokens.length;
  if (!hits) return 0;
  return (2 * precision * recall) / (precision + recall);
}

function belgradeDate(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function shiftDate(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function keyOf(match) {
  return [match.folder || '', norm(match.home), norm(match.away), String(match.date || '').slice(0, 10)].join('|');
}

async function readConfig() {
  const text = await readFile(CONFIG_FILE, 'utf8');
  const urlMatch = text.match(/SUPABASE_URL\s*:\s*["']([^"']+)["']/);
  const keyMatch = text.match(/SUPABASE_ANON_KEY\s*:\s*["']([^"']+)["']/);
  if (!urlMatch || !keyMatch) throw new Error('config.js nema SUPABASE_URL ili SUPABASE_ANON_KEY');
  return { url: urlMatch[1].replace(/\/+$/, ''), key: keyMatch[1] };
}

async function fetchOffers(cfg) {
  const res = await fetch(cfg.url + '/rest/v1/daily_offers?select=*&order=offer_date.desc&limit=30', {
    headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, Accept: 'application/json' }
  });
  if (!res.ok) throw new Error('Supabase HTTP ' + res.status);
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

function collectMatches(offers, dates) {
  const out = new Map();
  const add = (m) => {
    if (!m || !m.folder || !m.home || !m.away || !m.date) return;
    const date = String(m.date).slice(0, 10);
    if (!dates.includes(date)) return;
    const match = { folder: m.folder, home: m.home, away: m.away, date, season: m.season || '' };
    const key = keyOf(match);
    if (!out.has(key)) out.set(key, match);
  };
  const addPart = (part) => {
    if (!part) return;
    if (Array.isArray(part)) { part.forEach(addPart); return; }
    if (part.match) add(part.match);
    if (Array.isArray(part.legs)) part.legs.forEach(addPart);
  };
  (offers || []).forEach((o) => {
    PART_KEYS.forEach((k) => addPart(o[k]));
  });
  return Array.from(out.values());
}

async function fetchFixtures(date) {
  const url = API_BASE + '/fixtures?date=' + encodeURIComponent(date);
  const res = await fetch(url, {
    headers: { 'x-apisports-key': API_KEY, Accept: 'application/json' }
  });
  if (!res.ok) throw new Error('API-Football HTTP ' + res.status + ' za ' + date);
  const data = await res.json();
  if (Array.isArray(data.errors) && data.errors.length) {
    throw new Error('API-Football greška: ' + JSON.stringify(data.errors));
  }
  return Array.isArray(data.response) ? data.response : [];
}

function fixtureResult(fx, swap) {
  const status = String((fx.fixture && fx.fixture.status && fx.fixture.status.short) || '').trim().toUpperCase() || 'FT';
  const goals = fx.goals || {};
  const ht = (fx.score && fx.score.halftime) || {};
  const isVoid = Boolean(VOID_STATUS[status]);
  const numOrNull = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
  let fh = isVoid ? null : numOrNull(goals.home);
  let fa = isVoid ? null : numOrNull(goals.away);
  let hh = isVoid ? null : numOrNull(ht.home);
  let ha = isVoid ? null : numOrNull(ht.away);
  if (swap) {
    [fh, fa] = [fa, fh];
    [hh, ha] = [ha, hh];
  }
  return { ft_home: fh, ft_away: fa, ht_home: hh, ht_away: ha, status };
}

function matchFixtures(matches, fixtures) {
  const pairs = [];
  matches.forEach((m, mi) => {
    fixtures.forEach((fx, fi) => {
      const teams = fx.teams || {};
      const home = teams.home && teams.home.name;
      const away = teams.away && teams.away.name;
      if (!home || !away) return;
      const direct = (teamScore(m.home, home) + teamScore(m.away, away)) / 2;
      const swapped = (teamScore(m.home, away) + teamScore(m.away, home)) / 2;
      const best = Math.max(direct, swapped);
      if (best >= 0.72) {
        pairs.push({ mi, fi, score: best, swap: swapped > direct });
      }
    });
  });
  pairs.sort((a, b) => b.score - a.score);
  const usedM = new Set(), usedF = new Set(), out = [];
  for (const p of pairs) {
    if (usedM.has(p.mi) || usedF.has(p.fi)) continue;
    usedM.add(p.mi); usedF.add(p.fi);
    out.push({ match: matches[p.mi], fixture: fixtures[p.fi], swap: p.swap, score: p.score });
  }
  return out;
}

async function main() {
  if (!API_KEY) {
    console.log('API_FOOTBALL_KEY nije podešen; preskačem.');
    return;
  }
  const cfg = await readConfig();
  let existing = { updated: null, source: 'API-Football', results: {} };
  try {
    const raw = await readFile(OUT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      existing = { updated: parsed.updated || null, source: 'API-Football', results: (parsed.results && typeof parsed.results === 'object') ? parsed.results : {} };
    }
  } catch (err) { /* prvi upis */ }

  const today = belgradeDate();
  const dates = [shiftDate(today, -1), today, shiftDate(today, 1)];
  const offers = await fetchOffers(cfg);
  const matches = collectMatches(offers, dates);
  console.log('Danas ' + today + '; mečeva za proveru: ' + matches.length + ' (' + dates.join(', ') + ')');

  const byDate = new Map();
  matches.forEach((m) => {
    if (!byDate.has(m.date)) byDate.set(m.date, []);
    byDate.get(m.date).push(m);
  });

  let changed = false;
  for (const date of dates) {
    const list = byDate.get(date) || [];
    if (!list.length) continue;
    let fixtures;
    try {
      fixtures = await fetchFixtures(date);
    } catch (err) {
      console.log('Preskačem ' + date + ': ' + err.message);
      continue;
    }
    const paired = matchFixtures(list, fixtures);
    console.log(date + ': mečeva ' + list.length + ', uparenih ' + paired.length + ' od ' + fixtures.length + ' sa API-ja');
    paired.forEach((p) => {
      const key = keyOf(p.match);
      const value = fixtureResult(p.fixture, p.swap);
      const old = existing.results[key];
      if (JSON.stringify(old) !== JSON.stringify(value)) changed = true;
      existing.results[key] = value;
      const s = value;
      console.log('  ' + p.match.home + ' – ' + p.match.away + ' => ' +
        (s.status === 'FT' || s.ft_home != null ? s.ft_home + ':' + s.ft_away : s.status));
    });
  }

  if (!changed) {
    console.log('Nema novih rezultata; fajl ostaje isti.');
    return;
  }
  const sorted = {};
  Object.keys(existing.results).sort().forEach((k) => { sorted[k] = existing.results[k]; });
  const out = { updated: new Date().toISOString(), source: 'API-Football', results: sorted };
  await writeFile(OUT_FILE, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log('Upisano u rezultati-api.json: ' + Object.keys(sorted).length + ' rezultata.');
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exitCode = 1;
});

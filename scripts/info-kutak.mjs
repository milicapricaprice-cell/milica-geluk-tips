#!/usr/bin/env node
// Info kutak: prikuplja fudbalske vesti sa javnih RSS izvora i (opciono)
// podatke iz API-Football servisa, pa upisuje javni info-kutak.json.
// API ključ se čita samo iz promenljive okruženja API_FOOTBALL_KEY (GitHub secret).
// Ako ključa nema, skripta radi dalje i beleži samo vesti sa besplatnih izvora.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const FILE = path.resolve(process.cwd(), 'info-kutak.json');
const TZ = 'Europe/Belgrade';
const API_BASE = 'https://v3.football.api-sports.io';
const API_KEY = String(process.env.API_FOOTBALL_KEY || '').trim();
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 MilicaGelukInfoKutak/1.0';
const MAX_NEWS = 24;
const MAX_PER_SOURCE = 6;
const MAX_INJURIES = 25;
const MAX_SUSPENSIONS = 25;
const MAX_POSTPONED = 25;
const HISTORY_DAYS = 7;
const TRACK_DAYS = 14;

const FEEDS = [
  { name: 'BBC Sport (Football)', url: 'https://feeds.bbci.co.uk/sport/football/rss.xml' },
  { name: 'The Guardian (Football)', url: 'https://www.theguardian.com/football/rss' },
  { name: 'Sky Sports (Football)', url: 'https://www.skysports.com/rss/12040', footballOnly: true },
  { name: 'FourFourTwo', url: 'https://www.fourfourtwo.com/feeds.xml' },
  { name: 'Football Italia', url: 'https://football-italia.net/feed/' }
];

const FOOTBALL_WORDS = /football|soccer|premier league|champions league|europa league|conference league|la liga|serie a|bundesliga|ligue 1|world cup|uefa|fifa|transfer|manager|head coach|striker|midfielder|defender|goalkeeper|goal|match|fixture|derby|fenerbah|galatasaray|real madrid|barcelona|arsenal|chelsea|liverpool|manchester|juventus|milan|inter|napoli|bayern|dortmund|psg|marseille|ajax|benfica|porto|celtic|rangers/i;

function belgradeDate(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function shiftDate(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ''; } })
    .replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(parseInt(n, 10)); } catch { return ''; } })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;|&mdash;/gi, '-');
}

function cleanText(s, max = 240) {
  let t = String(s || '');
  t = t.replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '');
  t = t.replace(/<[^>]*>/g, ' ');
  t = decodeEntities(t);
  t = t.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length > max) {
    t = t.slice(0, max - 1);
    const sp = t.lastIndexOf(' ');
    if (sp > max * 0.6) t = t.slice(0, sp);
    t = t.trim() + '…';
  }
  return t;
}

function safeUrl(u) {
  try {
    const x = new URL(String(u || '').trim());
    if (x.protocol === 'http:' || x.protocol === 'https:') return x.href;
  } catch { /* ignore */ }
  return '';
}

function tag(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function normLink(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    const drop = [];
    for (const k of x.searchParams.keys()) {
      if (/^(utm_|at_|ref|fbclid|gclid|mc_|smid|partner)/i.test(k)) drop.push(k);
    }
    for (const k of drop) x.searchParams.delete(k);
    x.searchParams.sort();
    return x.href.replace(/\/$/, '');
  } catch { return String(u || ''); }
}

async function fetchText(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept': 'application/rss+xml, application/xml, text/xml, */*' },
      signal: ctrl.signal,
      redirect: 'follow'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function parseRss(xmlText, feed) {
  const out = [];
  const blocks = xmlText.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  for (const b of blocks) {
    const title = cleanText(tag(b, 'title'), 220);
    const link = safeUrl(decodeEntities(tag(b, 'link').trim()));
    if (!title || !link) continue;
    const desc = cleanText(tag(b, 'description'), 240);
    let iso = null;
    const pub = cleanText(tag(b, 'pubDate'), 80);
    if (pub) {
      const d = new Date(pub);
      if (!Number.isNaN(d.getTime())) iso = d.toISOString();
    }
    if (feed.footballOnly) {
      const hay = `${link} ${title} ${desc}`;
      if (!/\/football\//i.test(link) && !FOOTBALL_WORDS.test(hay)) continue;
    }
    out.push({ title, link, source: feed.name, published_at: iso, summary: desc });
  }
  return out;
}

async function collectNews() {
  const sourceStatus = [];
  const all = [];
  const results = await Promise.allSettled(FEEDS.map(async (feed) => {
    const text = await fetchText(feed.url);
    const items = parseRss(text, feed);
    return { feed, items };
  }));
  results.forEach((r, i) => {
    const feed = FEEDS[i];
    if (r.status === 'fulfilled') {
      sourceStatus.push({ name: feed.name, url: feed.url, status: 'ok', items: r.value.items.length });
      all.push(...r.value.items);
    } else {
      const msg = r.reason && r.reason.message ? r.reason.message : 'greška';
      sourceStatus.push({ name: feed.name, url: feed.url, status: 'error', items: 0, error: String(msg).slice(0, 120) });
    }
  });

  // Dedupe po linku i naslovu, najnovije prvo.
  const seenLinks = new Set();
  const seenTitles = new Set();
  const sorted = all.sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')));
  const picked = [];
  const perSource = new Map();
  for (const it of sorted) {
    const nl = normLink(it.link);
    const nt = it.title.toLowerCase().replace(/\s+/g, ' ');
    if (seenLinks.has(nl) || seenTitles.has(nt)) continue;
    const count = perSource.get(it.source) || 0;
    if (count >= MAX_PER_SOURCE) continue;
    seenLinks.add(nl);
    seenTitles.add(nt);
    perSource.set(it.source, count + 1);
    picked.push(it);
    if (picked.length >= MAX_NEWS) break;
  }
  return { news: picked, sourceStatus };
}

async function apiGet(pathAndQuery) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(`${API_BASE}/${pathAndQuery}`, {
      headers: { 'x-apisports-key': API_KEY, 'Accept': 'application/json' },
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const errs = data && data.errors;
    let errList = [];
    if (Array.isArray(errs)) errList = errs.map(String);
    else if (errs && typeof errs === 'object') errList = Object.values(errs).map(String);
    if (errList.length) throw new Error(errList.join('; '));
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function shortErr(e) {
  const m = e && e.message ? e.message : String(e);
  return m.replace(/\s+/g, ' ').slice(0, 160);
}

function classifyAbsence(typeRaw, reasonRaw) {
  const hay = `${typeRaw} ${reasonRaw}`.toLowerCase();
  if (/suspen/.test(hay)) return 'suspension';
  if (/injur/.test(hay)) return 'injury';
  return 'other';
}

function mapInjuries(data) {
  const list = Array.isArray(data && data.response) ? data.response : [];
  const seen = new Set();
  const items = [];
  for (const it of list) {
    const player = it.player || {};
    const team = it.team || {};
    const fixture = it.fixture || {};
    const league = it.league || {};
    // Različite verzije odgovora drže tip/razlog na vrhu stavke ili u objektu player.
    const typeFields = [it.type, player.type].filter((v) => typeof v === 'string' && v.trim());
    const reasonFields = [it.reason, player.reason].filter((v) => typeof v === 'string' && v.trim());
    const typeRaw = typeFields[0] || '';
    const availRaw = typeFields.find((v) => /missing|questionable/i.test(v)) || '';
    const reasonRaw = reasonFields.find((v) => !typeFields.includes(v)) || reasonFields[0] || '';
    const category = classifyAbsence(typeFields.join(' '), reasonFields.join(' '));
    const key = `${fixture.id || ''}|${player.id || player.name || ''}|${category}|${typeRaw}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const fixtureDate = fixture.date ? String(fixture.date) : '';
    items.push({
      key,
      player: cleanText(player.name || it.player_name || '', 100) || 'nije dostupno',
      team: cleanText(team.name || '', 100) || 'nije dostupno',
      league: cleanText(league.name || '', 100) || 'nije dostupno',
      fixture_id: fixture.id || null,
      fixture_date: fixtureDate || null,
      category,
      type_raw: cleanText(typeRaw, 80) || 'nije dostupno',
      availability_raw: cleanText(availRaw, 80) || '',
      reason: cleanText(reasonRaw, 140) || ''
    });
  }
  const order = { suspension: 0, injury: 1, other: 2 };
  items.sort((a, b) => {
    const c = (order[a.category] ?? 9) - (order[b.category] ?? 9);
    if (c) return c;
    const d = String(a.fixture_date || '').localeCompare(String(b.fixture_date || ''));
    return d || a.player.localeCompare(b.player);
  });
  return items;
}

function mapPostponed(data) {
  const list = Array.isArray(data && data.response) ? data.response : [];
  const out = [];
  const seen = new Set();
  for (const f of list) {
    const short = String(f.fixture && f.fixture.status ? f.fixture.status.short : '').toUpperCase();
    if (short !== 'PST' && short !== 'CANC') continue;
    const id = f.fixture && f.fixture.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      key: `fixture-${id}`,
      id,
      home: cleanText(f.teams && f.teams.home ? f.teams.home.name : '', 100) || 'nije dostupno',
      away: cleanText(f.teams && f.teams.away ? f.teams.away.name : '', 100) || 'nije dostupno',
      league: cleanText(f.league && f.league.name ? f.league.name : '', 100) || 'nije dostupno',
      date: f.fixture && f.fixture.date ? String(f.fixture.date) : null,
      status: short
    });
  }
  out.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  return out;
}

async function collectApi(prev) {
  const prevAvail = prev && prev.availability ? prev.availability : null;
  const noKeyMsg = 'API-Football ključ nije podešen, pa podaci o povredama, suspenzijama i odloženim utakmicama nisu dostupni. Vesti sa besplatnih izvora rade i bez ključa.';
  if (!API_KEY) {
    return { status: 'no_key', message: noKeyMsg, availability: prevAvail, calls: 0 };
  }
  const today = belgradeDate();
  const errors = [];
  let injuriesOk = false;
  let fixturesOk = false;
  let injuries = [];
  let postponed = [];
  let calls = 0;

  try {
    const data = await apiGet(`injuries?date=${today}&timezone=${encodeURIComponent(TZ)}`);
    calls += 1;
    injuries = mapInjuries(data);
    injuriesOk = true;
  } catch (e) {
    calls += 1;
    errors.push(`povrede/suspenzije: ${shortErr(e)}`);
  }

  try {
    const data = await apiGet(`fixtures?date=${today}&timezone=${encodeURIComponent(TZ)}`);
    calls += 1;
    postponed = mapPostponed(data);
    fixturesOk = true;
  } catch (e) {
    calls += 1;
    errors.push(`utakmice: ${shortErr(e)}`);
  }

  if (!injuriesOk && !fixturesOk) {
    const suffix = prevAvail && prevAvail.date
      ? ` Prikazani su poslednji dostupni podaci od ${prevAvail.date}.`
      : '';
    return {
      status: 'error',
      message: `Podaci iz API-Football servisa trenutno nisu dostupni (${errors.join('; ')}).${suffix}`,
      availability: prevAvail,
      calls
    };
  }

  const suspensions = injuriesOk ? injuries.filter((x) => x.category === 'suspension') : null;
  const injuriesOnly = injuriesOk ? injuries.filter((x) => x.category !== 'suspension') : null;
  const availability = {
    date: today,
    timezone: TZ,
    injuries_available: injuriesOk,
    suspensions_available: injuriesOk,
    postponed_available: fixturesOk,
    total_injuries: injuriesOnly ? injuriesOnly.length : null,
    total_suspensions: suspensions ? suspensions.length : null,
    total_postponed: postponed.length,
    injuries: injuriesOnly ? injuriesOnly.slice(0, MAX_INJURIES) : null,
    suspensions: suspensions ? suspensions.slice(0, MAX_SUSPENSIONS) : null,
    postponed: postponed.slice(0, MAX_POSTPONED),
    note: injuriesOk && suspensions && suspensions.length === 0
      ? 'Nema evidentiranih suspenzija u podacima za datum.'
      : ''
  };
  const status = errors.length ? 'partial' : 'ok';
  const message = errors.length
    ? `Deo podataka iz API-Football servisa trenutno nije dostupan (${errors.join('; ')}).`
    : '';
  return { status, message, availability, calls };
}

function loadPrev(raw) {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    return p && typeof p === 'object' ? p : null;
  } catch { return null; }
}

function pruneTracked(obj, minDate) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const d = typeof v === 'string' ? v : (v && v.first_seen) || '';
    if (d && d >= minDate) out[k] = v;
  }
  return out;
}

async function main() {
  const now = new Date();
  const nowIso = now.toISOString();
  const today = belgradeDate(now);
  const minHistoryDate = shiftDate(today, -(HISTORY_DAYS - 1));
  const minTrackDate = shiftDate(today, -(TRACK_DAYS - 1));

  let prevRaw = '';
  try { prevRaw = await readFile(FILE, 'utf8'); } catch { /* prvi unos */ }
  const prev = loadPrev(prevRaw);

  const { news, sourceStatus } = await collectNews();
  const api = await collectApi(prev);

  const prevTracked = prev && prev.tracked ? prev.tracked : {};
  const trackedAvail = pruneTracked(prevTracked.availability, minTrackDate);
  const trackedPost = pruneTracked(prevTracked.postponed, minTrackDate);

  const newAvailability = [];
  const avail = api.availability;
  if (avail && Array.isArray(avail.injuries) && Array.isArray(avail.suspensions)) {
    for (const item of [...(avail.suspensions || []), ...(avail.injuries || [])]) {
      if (!trackedAvail[item.key]) {
        trackedAvail[item.key] = today;
        newAvailability.push({
          player: item.player,
          team: item.team,
          league: item.league,
          category: item.category,
          type_raw: item.type_raw,
          reason: item.reason,
          fixture_date: item.fixture_date
        });
      }
    }
  }
  const postponedNow = avail && Array.isArray(avail.postponed) ? avail.postponed : null;
  const changedPostponed = [];
  if (postponedNow) {
    for (const p of postponedNow) {
      const old = trackedPost[p.key];
      if (!old || old.status !== p.status) {
        trackedPost[p.key] = { first_seen: old && old.first_seen ? old.first_seen : today, status: p.status };
        changedPostponed.push({ home: p.home, away: p.away, league: p.league, date: p.date, status: p.status });
      }
    }
  }

  // Istorija: jedan zapis po danu, novi dani napred, najnovije prvo.
  const history = Array.isArray(prev && prev.history) ? prev.history.slice() : [];
  let todayEntry = history.find((h) => h && h.date === today) || null;
  if (!todayEntry) {
    todayEntry = { date: today, captured_at: nowIso, new_availability: [] };
  }
  todayEntry.captured_at = nowIso;
  todayEntry.headlines = news.slice(0, 3).map((n) => ({ title: n.title, source: n.source, link: n.link }));
  if (avail && typeof avail.total_injuries === 'number') {
    todayEntry.injuries_count = avail.total_injuries;
    todayEntry.suspensions_count = avail.total_suspensions;
    todayEntry.postponed_count = avail.total_postponed;
  }
  if (changedPostponed.length) todayEntry.postponed = changedPostponed;
  const seenNew = new Set((todayEntry.new_availability || []).map((x) => `${x.player}|${x.team}|${x.category}`));
  for (const n of newAvailability) {
    const k = `${n.player}|${n.team}|${n.category}`;
    if (!seenNew.has(k)) {
      seenNew.add(k);
      (todayEntry.new_availability = todayEntry.new_availability || []).push(n);
    }
  }
  const histOthers = history.filter((h) => h && h.date !== today && h.date >= minHistoryDate);
  const histAll = [todayEntry, ...histOthers].sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const output = {
    schema: 1,
    updated_at: nowIso,
    timezone: TZ,
    news,
    availability: avail,
    api_football: {
      enabled: Boolean(API_KEY),
      status: api.status,
      message: api.message || '',
      calls_this_run: api.calls
    },
    sources: {
      news: sourceStatus,
      availability: 'API-Football v3 (/injuries i /fixtures po datumu, Europe/Belgrade)'
    },
    history: histAll,
    tracked: { availability: trackedAvail, postponed: trackedPost }
  };

  await writeFile(FILE, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`info-kutak.json: ${news.length} vesti, API status: ${api.status} (${api.calls} poziva), istorija: ${histAll.length} dana`);
}

main().catch((e) => {
  console.error('Info kutak greška:', e && e.message ? e.message : e);
  process.exitCode = 1;
});

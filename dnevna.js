/* MILICA GELUK | Football Tips — dnevna automatska ponuda (free)
 *
 * Svakog dana sam bira iz dnevne ponude (Open Matchday):
 *  1) jedan free tip sa analizom,
 *  2) jedan tiket sa ukupnom kvotom 5-10,
 *  3) jedan "Ludi tiket" — kombinovani, rizičniji tipovi na isti meč
 *     (npr. 1 + GG, HT/FT 1/1 + GG, 2 + 3+).
 *
 * Izbor i analizu čuva u Supabase (tabela daily_offers) i sam beleži ishode
 * (dobitak / gubitak / vraćeno) kada mečevi budu odigrani.
 * Kvote su procenjene iz statistike (forma, golovi, H2H, Poisson model).
 */
(function () {
  'use strict';

  const BASE = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/';
  const API_RESULTS_URL = './rezultati-api.json';
  // GELUK sajt (drugi projekat) — javni podaci o njegovim dnevnim tipovima.
  const GELUK_SUPA_URL = 'https://eglkpdgqryvchfkpswpt.supabase.co';
  const GELUK_SUPA_KEY = 'sb_publishable_L3Hw821n42dZTnAECJgcQQ_WD4NmLhE';
  const VOID_STATUS = { PST: 1, CANC: 1, ABD: 1, AWD: 1, WO: 1, INTR: 1 };
  const CONCURRENCY = 14;
  const DAYS_AHEAD = 3;
  const HISTORY_LIMIT = 12;
  const byId = (id) => document.getElementById(id);

  /* ---------- Supabase (isto kao config.js) ---------- */
  const CFG = (typeof window !== 'undefined' && window.APP_CONFIG) || {};
  const SUPA_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPA_KEY = String(CFG.SUPABASE_ANON_KEY || CFG.SUPABASE_KEY || '').trim();
  const HAS_DB = /^https?:\/\//i.test(SUPA_URL) && SUPA_KEY.length > 20;

  async function supa(path, opts) {
    const options = opts || {};
    const headers = Object.assign({
      apikey: SUPA_KEY,
      Authorization: 'Bearer ' + SUPA_KEY,
      'Content-Type': 'application/json'
    }, options.headers || {});
    const res = await fetch(SUPA_URL + path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    if (!res.ok) throw new Error('Supabase ' + res.status);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  const CLOCK_ICON =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle>' +
    '<path d="M12 7v5l3 2"></path></svg>';

  const SHARE_ICON =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"></path>' +
    '<path d="M16 6l-4-4-4 4"></path><path d="M12 2v13"></path></svg>';

  const SITE_URL = 'https://milicapricaprice-cell.github.io/milica-geluk-tips/';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  const norm = (value) => String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function round2(v) { return Math.round(v * 100) / 100; }
  function num(v) { return (Math.round(v * 100) / 100).toFixed(2).replace('.', ','); }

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

  async function getText(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.text();
  }

  async function mapLimit(items, limit, worker) {
    const results = new Array(items.length);
    let next = 0;
    async function runWorker() {
      while (next < items.length) {
        const index = next++;
        try {
          results[index] = { status: 'fulfilled', value: await worker(items[index], index) };
        } catch (err) {
          results[index] = { status: 'rejected', reason: err };
        }
      }
    }
    const workers = [];
    for (let i = 0; i < Math.min(limit, items.length); i++) workers.push(runWorker());
    await Promise.all(workers);
    return results;
  }

  function belgradeDate() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const pick = (type) => (parts.find((p) => p.type === type) || {}).value || '';
    return pick('year') + '-' + pick('month') + '-' + pick('day');
  }

  function addDaysStr(dateStr, days) {
    const parts = String(dateStr).slice(0, 10).split('-').map(Number);
    const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    d.setDate(d.getDate() + days);
    const p2 = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }

  function fmtDateSr(dateStr) {
    const m = String(dateStr || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[3] + '.' + m[2] + '.' + m[1] + '.' : String(dateStr || '');
  }

  function fmtKickoff(dateStr, timeStr) {
    const t = timeStr && /^\d{1,2}:\d{2}$/.test(timeStr) ? timeStr : '';
    return fmtDateSr(dateStr) + (t ? ' ' + t : '');
  }

  function samePair(a, b, c, d) {
    return (norm(a) === norm(c) && norm(b) === norm(d)) || (norm(a) === norm(d) && norm(b) === norm(c));
  }

  function byDateDesc(a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }

  /* ---------- Statistika i model ---------- */

  function poissonPmf(k, lambda) {
    let fact = 1;
    for (let i = 2; i <= k; i++) fact *= i;
    return Math.exp(-lambda) * Math.pow(lambda, k) / fact;
  }

  function dedupeResults(list) {
    const seen = new Set();
    return list.filter((x) => {
      const key = [x.date || '', norm(x.home), norm(x.away), x.ft_home, x.ft_away].join('|');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function teamGames(team, results, beforeDate, venue) {
    const key = norm(team);
    return results.filter((x) => {
      if (x.ft_home === '' || x.ft_away === '' || x.ft_home == null || x.ft_away == null) return false;
      if (beforeDate && x.date && String(x.date).slice(0, 10) >= beforeDate) return false;
      if (venue === 'home' && norm(x.home) !== key) return false;
      if (venue === 'away' && norm(x.away) !== key) return false;
      if (venue === 'all' && norm(x.home) !== key && norm(x.away) !== key) return false;
      return true;
    }).sort(byDateDesc);
  }

  function statsFromGames(games, team) {
    const key = norm(team);
    const recent = games.slice(0, 5);
    if (!recent.length) return null;
    let scored = 0, conceded = 0, wins = 0, draws = 0, losses = 0;
    recent.forEach((x) => {
      const isHome = norm(x.home) === key;
      const own = Number(isHome ? x.ft_home : x.ft_away);
      const opp = Number(isHome ? x.ft_away : x.ft_home);
      scored += own; conceded += opp;
      if (own > opp) wins++; else if (own < opp) losses++; else draws++;
    });
    return {
      n: recent.length, scored: scored / recent.length, conceded: conceded / recent.length,
      wins, draws, losses
    };
  }

  function sideStats(team, results, beforeDate, venue) {
    const specific = statsFromGames(teamGames(team, results, beforeDate, venue), team);
    if (specific && specific.n >= 3) return Object.assign({ venue }, specific);
    const all = statsFromGames(teamGames(team, results, beforeDate, 'all'), team);
    return all ? Object.assign({ venue: 'all' }, all) : null;
  }

  function h2hFor(fixture, results) {
    const meetings = results.filter((x) => {
      if (!samePair(fixture.home, fixture.away, x.home, x.away)) return false;
      if (x.ft_home === '' || x.ft_away === '' || x.ft_home == null || x.ft_away == null) return false;
      if (fixture.date && x.date && String(x.date).slice(0, 10) >= String(fixture.date).slice(0, 10)) return false;
      return true;
    }).sort(byDateDesc);
    const recent = meetings.slice(0, 5);
    let homeWins = 0, draws = 0, awayWins = 0, goals = 0;
    recent.forEach((x) => {
      const homeIsHome = norm(x.home) === norm(fixture.home);
      const gh = Number(homeIsHome ? x.ft_home : x.ft_away);
      const ga = Number(homeIsHome ? x.ft_away : x.ft_home);
      goals += gh + ga;
      if (gh > ga) homeWins++; else if (gh < ga) awayWins++; else draws++;
    });
    return {
      total: recent.length, homeWins, draws, awayWins,
      goalsAvg: recent.length ? goals / recent.length : 0
    };
  }

  /* ---------- Kriterijumi iz analize (iste formule kao analiza.js) ---------- */

  const STREAK_MIN = 5;
  const H2H_RECENT = 6;
  const DRAWS_RECENT = 10;
  const DRAWS_MIN_GAMES = 5;
  const DRAWS_MIN = 4;
  const UNDER_RECENT = 5;
  const UNDER_MIN_GAMES = 3;
  const UNDER_MAX_AVG = 1.0;

  function h2hCriteria(fixture, results) {
    const meetings = results.filter((x) => {
      if (!samePair(fixture.home, fixture.away, x.home, x.away)) return false;
      if (x.ft_home === '' || x.ft_away === '' || x.ft_home == null || x.ft_away == null) return false;
      if (fixture.date && x.date && String(x.date).slice(0, 10) >= String(fixture.date).slice(0, 10)) return false;
      return true;
    }).sort(byDateDesc);
    let three = 0, gg = 0, h1gg = 0;
    meetings.forEach((x) => {
      const tot = Number(x.ft_home) + Number(x.ft_away);
      if (tot >= 3) three++;
      if (Number(x.ft_home) > 0 && Number(x.ft_away) > 0) gg++;
      const hasHt = x.ht_home !== '' && x.ht_away !== '' && x.ht_home != null && x.ht_away != null;
      if (hasHt && Number(x.ht_home) > 0 && Number(x.ht_away) > 0) h1gg++;
    });
    const recent = meetings.slice(0, H2H_RECENT);
    let homeWins = 0, awayWins = 0, draws = 0;
    recent.forEach((x) => {
      const homeIsHome = norm(x.home) === norm(fixture.home);
      const gh = Number(homeIsHome ? x.ft_home : x.ft_away);
      const ga = Number(homeIsHome ? x.ft_away : x.ft_home);
      if (gh > ga) homeWins++; else if (gh < ga) awayWins++; else draws++;
    });
    let favorite = null;
    if (recent.length >= 3) {
      if (homeWins >= 3 && homeWins - awayWins >= 2) favorite = { team: fixture.home, wins: homeWins, total: recent.length };
      else if (awayWins >= 3 && awayWins - homeWins >= 2) favorite = { team: fixture.away, wins: awayWins, total: recent.length };
    }
    return { three, gg, h1gg, favorite, total: meetings.length, draws };
  }

  // Tim sa puno nerešenih: bar 4 nerešene u poslednjih do 10 utakmica (minimum 5 odigranih).
  function teamDraws(team, results, beforeDate) {
    const games = teamGames(team, results, beforeDate, 'all').slice(0, DRAWS_RECENT);
    if (games.length < DRAWS_MIN_GAMES) return null;
    const draws = games.filter((x) => Number(x.ft_home) === Number(x.ft_away)).length;
    return draws >= DRAWS_MIN ? { team, draws, total: games.length } : null;
  }

  // Under tim: prima u proseku 0-1 gol po utakmici u poslednjih do 5 mečeva (minimum 3).
  function teamUnder(team, results, beforeDate) {
    const games = teamGames(team, results, beforeDate, 'all').slice(0, UNDER_RECENT);
    if (games.length < UNDER_MIN_GAMES) return null;
    const key = norm(team);
    const conceded = games.reduce((sum, x) => sum + Number(norm(x.home) === key ? x.ft_away : x.ft_home), 0);
    const avg = conceded / games.length;
    return avg <= UNDER_MAX_AVG ? { team, avg, total: games.length } : null;
  }

  // Niz tima: bar 5 pobeda ili poraza u nizu.
  function teamStreak(team, results, beforeDate) {
    const games = teamGames(team, results, beforeDate, 'all');
    if (games.length < STREAK_MIN) return null;
    const key = norm(team);
    const resultOf = (x) => {
      const isHome = norm(x.home) === key;
      const own = Number(isHome ? x.ft_home : x.ft_away);
      const opp = Number(isHome ? x.ft_away : x.ft_home);
      return own > opp ? 'win' : own < opp ? 'loss' : 'draw';
    };
    const first = resultOf(games[0]);
    if (first !== 'win' && first !== 'loss') return null;
    let count = 0;
    while (count < games.length && resultOf(games[count]) === first) count++;
    return count >= STREAK_MIN ? { team, type: first, count } : null;
  }

  // Over/Under formula iz analize: poslednjih do 5 kod kuće domaćina i do 5 u gostima gosta.
  function overUnderFormula(fixture, results) {
    const beforeDate = String(fixture.date || '').slice(0, 10);
    const before = results.filter((x) => x.ft_home !== '' && x.ft_away !== '' && x.ft_home != null && x.ft_away != null);
    const homeGames = before.filter((x) => norm(x.home) === norm(fixture.home) &&
      (!beforeDate || !x.date || String(x.date).slice(0, 10) < beforeDate)).sort(byDateDesc).slice(0, 5);
    const awayGames = before.filter((x) => norm(x.away) === norm(fixture.away) &&
      (!beforeDate || !x.date || String(x.date).slice(0, 10) < beforeDate)).sort(byDateDesc).slice(0, 5);
    if (!homeGames.length || !awayGames.length) return null;
    const avg = (arr, key) => arr.reduce((sum, x) => sum + Number(x[key]), 0) / arr.length;
    const homeScored = avg(homeGames, 'ft_home');
    const homeConceded = avg(homeGames, 'ft_away');
    const awayScored = avg(awayGames, 'ft_away');
    const awayConceded = avg(awayGames, 'ft_home');
    const value = ((homeConceded + awayScored) + (homeScored + awayConceded)) / 2;
    const verdict = value > 2.7 ? 'over' : value < 2.3 ? 'under' : 'skip';
    return { value, verdict, homeGames: homeGames.length, awayGames: awayGames.length };
  }

  /* Kombinovani ishodi na istom meču: 1+GG, 2+3+, HT/FT 1/1 + GG itd.
   * Prvo poluvreme ~45% očekivanih golova, drugo ~55% (Poisson, nezavisno). */
  function comboProbs(lambdaH, lambdaA) {
    const k = 0.45;
    const pH1 = [], pA1 = [], pH2 = [], pA2 = [];
    for (let i = 0; i <= 5; i++) {
      pH1.push(poissonPmf(i, lambdaH * k));
      pA1.push(poissonPmf(i, lambdaA * k));
      pH2.push(poissonPmf(i, lambdaH * (1 - k)));
      pA2.push(poissonPmf(i, lambdaA * (1 - k)));
    }
    let p1_gg = 0, p2_gg = 0, p1_3 = 0, p2_3 = 0, p11_gg = 0, p22_gg = 0;
    let pX_gg = 0, pXX = 0, pGG_3 = 0;
    for (let h1 = 0; h1 <= 5; h1++) {
      for (let a1 = 0; a1 <= 5; a1++) {
        const pFirst = pH1[h1] * pA1[a1];
        for (let h2 = 0; h2 <= 5; h2++) {
          for (let a2 = 0; a2 <= 5; a2++) {
            const p = pFirst * pH2[h2] * pA2[a2];
            const H = h1 + h2, A = a1 + a2;
            const btts = H > 0 && A > 0;
            const three = H + A >= 3;
            if (btts && three) pGG_3 += p;
            if (H > A) {
              if (btts) p1_gg += p;
              if (three) p1_3 += p;
              if (btts && h1 > a1) p11_gg += p;
            } else if (H < A) {
              if (btts) p2_gg += p;
              if (three) p2_3 += p;
              if (btts && h1 < a1) p22_gg += p;
            } else {
              if (btts) pX_gg += p;
              if (h1 === a1) pXX += p;
            }
          }
        }
      }
    }
    const pH1GG = (1 - pH1[0]) * (1 - pA1[0]);
    const pH2GG = (1 - pH2[0]) * (1 - pA2[0]);
    return { p1_gg, p2_gg, p1_3, p2_3, p11_gg, p22_gg, pX_gg, pXX, pGG_3, pH1GG, pH2GG };
  }

  function buildModel(fixture, results) {
    const beforeDate = String(fixture.date || '').slice(0, 10);
    const homeStats = sideStats(fixture.home, results, beforeDate, 'home');
    const awayStats = sideStats(fixture.away, results, beforeDate, 'away');
    const shrink = (value, fallback, n) => {
      const w = Math.min(n || 0, 5) / 5;
      return w * value + (1 - w) * fallback;
    };
    const hAtt = homeStats ? shrink(homeStats.scored, 1.35, homeStats.n) : 1.35;
    const hDef = homeStats ? shrink(homeStats.conceded, 1.10, homeStats.n) : 1.10;
    const aAtt = awayStats ? shrink(awayStats.scored, 1.15, awayStats.n) : 1.15;
    const aDef = awayStats ? shrink(awayStats.conceded, 1.35, awayStats.n) : 1.35;
    const lambdaH = clamp((hAtt + aDef) / 2, 0.35, 3.4);
    const lambdaA = clamp((aAtt + hDef) / 2, 0.30, 3.2);

    let pHome = 0, pDraw = 0, pAway = 0, pUnder25 = 0, pUnder35 = 0, pUnder45 = 0, pBtts = 0;
    for (let h = 0; h <= 10; h++) {
      const ph = poissonPmf(h, lambdaH);
      for (let a = 0; a <= 10; a++) {
        const p = ph * poissonPmf(a, lambdaA);
        if (h > a) pHome += p; else if (h === a) pDraw += p; else pAway += p;
        const tot = h + a;
        if (tot <= 2) pUnder25 += p;
        if (tot <= 3) pUnder35 += p;
        if (tot <= 4) pUnder45 += p;
        if (h > 0 && a > 0) pBtts += p;
      }
    }
    const pOver25 = 1 - pUnder25;
    const pOver35 = 1 - pUnder35;
    const pOver45 = 1 - pUnder45;
    const comboP = comboProbs(lambdaH, lambdaA);

    const mk = (key, label, prob) => ({
      key, label, prob,
      odds: Math.max(1.05, round2(1 / Math.max(prob, 0.0001)))
    });
    const picks = [
      mk('1', fixture.home + ' pobeda (1)', pHome),
      mk('X', 'Nerešeno (X)', pDraw),
      mk('2', fixture.away + ' pobeda (2)', pAway),
      mk('1X', '1X (domaćin ne gubi)', pHome + pDraw),
      mk('X2', 'X2 (gost ne gubi)', pDraw + pAway),
      mk('12', '12 (bez nerešenog)', pHome + pAway),
      mk('GG', 'GG (oba tima daju gol)', pBtts),
      mk('3+', '3+ gola (više od 2,5)', pOver25),
      mk('4+', '4+ gola (više od 3,5)', pOver35),
      mk('5+', '5+ gola (više od 4,5)', pOver45),
      mk('U25', 'Manje od 2,5 gola', pUnder25),
      mk('H1GG', 'GG u prvom poluvremenu (H1 GG)', comboP.pH1GG),
      mk('H2GG', 'GG u drugom poluvremenu (H2 GG)', comboP.pH2GG),
      mk('HTFT:X/X', 'Nerešeno na poluvremenu i na kraju (HT/FT X/X)', comboP.pXX)
    ].filter((p) => p.prob > 0.01 && p.odds > 1.01);

    const criteria = {
      h2h: h2hCriteria(fixture, results),
      overUnder: overUnderFormula(fixture, results),
      drawTeams: [fixture.home, fixture.away].map((t) => teamDraws(t, results, beforeDate)).filter(Boolean),
      underTeams: [fixture.home, fixture.away].map((t) => teamUnder(t, results, beforeDate)).filter(Boolean),
      streaks: [fixture.home, fixture.away].map((t) => teamStreak(t, results, beforeDate)).filter(Boolean)
    };

    return {
      fixture, homeStats, awayStats, h2h: h2hFor(fixture, results), criteria,
      lambdaH, lambdaA, pHome, pDraw, pAway, pBtts, pOver25, pOver35, pOver45,
      comboP,
      picks
    };
  }

  /* ---------- Izbor: jedan tip, tiket 5-10, Ludi tiket ---------- */

  function rankedSingleTips(models) {
    const withData = models.filter((m) => m.homeStats && m.awayStats);
    const rank = (list, filterFn, scoreFn) => {
      const out = [];
      list.forEach((m) => {
        m.picks.forEach((p) => {
          if (!filterFn(p)) return;
          out.push({ model: m, pick: p, score: scoreFn(m, p) });
        });
      });
      return out.map((c, i) => ({ c, i }))
        .sort((a, b) => (b.c.score - a.c.score) || (a.i - b.i))
        .map((x) => x.c);
    };
    return [
      rank(withData, (p) => p.prob >= 0.50 && p.prob <= 0.70, (m, p) => p.prob + 0.03),
      rank(models, (p) => p.prob >= 0.50 && p.prob <= 0.70, (m, p) => p.prob + (m.homeStats && m.awayStats ? 0.03 : 0)),
      rank(models, (p) => p.odds >= 1.4, (m, p) => p.prob),
      rank(models, () => true, (m, p) => p.prob)
    ];
  }

  // Isti izbor kao do sada (najbolji kandidat). Ako je dat filter, uzima
  // prvog kandidata koji nije isključen; ako nijedan nije pogodan, vraća null.
  function pickSingleTip(models, isExcluded) {
    const tiers = rankedSingleTips(models);
    for (let t = 0; t < tiers.length; t++) {
      const list = tiers[t];
      if (!list.length) continue;
      if (!isExcluded) return list[0];
      const hit = list.find((c) => !isExcluded(c.model, c.pick));
      if (hit) return hit;
    }
    return null;
  }

  /* Predlozi tipova po kriterijumima iz analize. Svaki predlog nosi razlog
   * (koji kriterijum je ispunjen), a kvota je uvek iz modela. Imena timova i
   * parovi su tačno oni iz rasporeda (ista baza kao analiza.js). */
  function pickByKey(model, key) {
    return model.picks.find((p) => p.key === key) || null;
  }

  function buildCriteriaCandidates(models) {
    const out = [];
    models.forEach((m) => {
      const f = m.fixture;
      const c = m.criteria || {};
      const h2h = c.h2h || { three: 0, gg: 0, h1gg: 0, favorite: null, total: 0 };
      const add = (key, reason) => {
        const pick = pickByKey(m, key);
        if (!pick || !(pick.prob > 0.05)) return;
        out.push({ model: m, pick, reason });
      };
      const fav = h2h.favorite;
      const streaks = c.streaks || [];
      const streakHome = streaks.find((s) => s.team === f.home);
      const streakAway = streaks.find((s) => s.team === f.away);
      const draws = c.drawTeams || [];
      const unders = c.underTeams || [];
      const ou = c.overUnder;
      if (fav && fav.team === f.home) add('1', 'H2H favorit ' + f.home + ' (' + fav.wins + ' pobeda u poslednjih ' + fav.total + ' susreta)');
      else if (streakHome && streakHome.type === 'win' && m.pHome >= 0.45) add('1', f.home + ' – niz od ' + streakHome.count + ' pobeda');
      if (fav && fav.team === f.away) add('2', 'H2H favorit ' + f.away + ' (' + fav.wins + ' pobeda u poslednjih ' + fav.total + ' susreta)');
      else if (streakAway && streakAway.type === 'win' && m.pAway >= 0.42) add('2', f.away + ' – niz od ' + streakAway.count + ' pobeda');
      if (draws.length) add('X', draws[0].team + ' – ' + draws[0].draws + ' nerešenih u poslednjih ' + draws[0].total + ' utakmica');
      if (ou && ou.verdict === 'over') add('3+', 'Over/Under formula ' + num(ou.value) + ' (>2,7) → OVER 2.5');
      else if (h2h.three > 0) add('3+', h2h.three + ' H2H susret(a) sa 3+ gola');
      if (ou && ou.verdict === 'under') add('U25', 'Over/Under formula ' + num(ou.value) + ' (<2,3) → UNDER 2.5');
      else if (unders.length) add('U25', unders[0].team + ' prima ' + num(unders[0].avg) + ' gola po utakmici (poslednjih ' + unders[0].total + ')');
      if (h2h.gg > 0) add('GG', h2h.gg + ' H2H susret(a) sa GG');
      if (h2h.h1gg > 0) add('H1GG', h2h.h1gg + ' H2H susret(a) sa GG u prvom poluvremenu');
      if (draws.length) add('HTFT:X/X', 'Nerešeno, nerešeno (HT/FT X/X) – ' + draws[0].team + ' ima ' + draws[0].draws + ' nerešenih u poslednjih ' + draws[0].total);
    });
    return out;
  }

  function buildStandardTicket(models, excludeKey) {
    const makeCands = (list, minOdds, maxOdds) => {
      const out = [];
      list.forEach((m) => {
        m.picks.forEach((p) => {
          if (p.odds >= minOdds && p.odds <= maxOdds) out.push({ model: m, pick: p, reason: '' });
        });
      });
      return out;
    };
    const run = (cands) => {
      let legs = [], total = 1;
      const used = {};
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        if (legs.length >= 4 || total >= 5) break;
        const key = c.model.fixture.key;
        if (used[key]) continue;
        const next = round2(total * c.pick.odds);
        if (next <= 10) { legs.push(c); used[key] = true; total = next; }
      }
      if (total < 5 && legs.length < 5) {
        const extra = cands.slice().sort((a, b) => b.pick.odds - a.pick.odds);
        for (let i = 0; i < extra.length && total < 5 && legs.length < 5; i++) {
          const c = extra[i];
          if (used[c.model.fixture.key]) continue;
          const next = round2(total * c.pick.odds);
          if (next <= 10 && next > total) { legs.push(c); used[c.model.fixture.key] = true; total = next; }
        }
      }
      return (total >= 5 && total <= 10 && legs.length >= 2) ? { legs, total } : null;
    };
    const without = models.filter((m) => m.fixture.key !== excludeKey);
    const base = without.length ? without : models;
    // Prvo biramo mečeve i tipove koji zadovoljavaju njene kriterijume iz analize.
    const crit = buildCriteriaCandidates(base);
    let res = run(crit.filter((c) => c.pick.odds >= 1.45 && c.pick.odds <= 2.45)
      .sort((a, b) => b.pick.prob - a.pick.prob));
    if (!res) {
      res = run(crit.filter((c) => c.pick.odds >= 1.35 && c.pick.odds <= 3.2)
        .sort((a, b) => b.pick.prob - a.pick.prob));
    }
    // Ako kriterijumi ne daju dovoljno parova, širi izbor (i dalje iz modela).
    if (!res) {
      const cands = makeCands(without.length >= 4 ? without : models, 1.45, 2.45)
        .sort((a, b) => b.pick.prob - a.pick.prob);
      res = run(cands);
    }
    if (!res) {
      res = run(makeCands(models, 1.30, 4.0).sort((a, b) => b.pick.prob - a.pick.prob));
    }
    if (!res) {
      res = run(makeCands(models, 1.30, 4.0).sort((a, b) => b.pick.odds - a.pick.odds));
    }
    if (res) res.legs.sort((a, b) => String(a.model.fixture.time || '').localeCompare(String(b.model.fixture.time || '')));
    return res;
  }

  /* Ludi tiket: kombinovani tipovi na isti meč, ali samo na mečevima gde je
   * ispunjen neki kriterijum iz analize: H2H 3+, H2H GG, H1 GG, H2H favorit,
   * niz pobeda, tim sa puno nerešenih, Under tim ili Over/Under formula.
   * Zato su npr. 1 + GG, 2 + 3+, HT/FT 1/1 + GG, nerešeno + GG i HT/FT X/X
   * vezani za stvarni H2H/statistički nalaz, a ne izabrani nasumično. */
  function buildLudiCriteriaCandidates(models) {
    const cands = [];
    models.forEach((m) => {
      const cp = m.comboP;
      const c = m.criteria || {};
      const h2h = c.h2h || { three: 0, gg: 0, h1gg: 0, favorite: null, total: 0 };
      const f = m.fixture;
      const fav = h2h.favorite;
      const streaks = c.streaks || [];
      const draws = c.drawTeams || [];
      const unders = c.underTeams || [];
      const ou = c.overUnder;
      const overCrit = (ou && ou.verdict === 'over') || h2h.three > 0;
      const underCrit = (ou && ou.verdict === 'under') || unders.length > 0;
      const drawCrit = draws.length > 0;
      const ggCrit = h2h.gg > 0;
      const h1ggCrit = h2h.h1gg > 0;
      const homeStrong = m.pHome >= 0.50;
      const awayStrong = m.pAway >= 0.47;
      const homeCrit = (fav && fav.team === f.home) || (streaks.some((s) => s.team === f.home && s.type === 'win') && homeStrong);
      const awayCrit = (fav && fav.team === f.away) || (streaks.some((s) => s.team === f.away && s.type === 'win') && awayStrong);
      const add = (parts, label, prob, reason) => {
        if (!(prob > 0.05)) return;
        cands.push({
          model: m, reason,
          pick: { parts, label, prob, odds: Math.max(1.1, round2(1 / Math.max(prob, 0.0001))) }
        });
      };
      if (homeStrong && (homeCrit || overCrit || ggCrit)) {
        if (ggCrit) add(['1', 'GG'], '1 + GG (domaćin pobeđuje i oba tima daju gol)', cp.p1_gg, 'H2H GG: ' + h2h.gg);
        if (overCrit) add(['1', '3+'], '1 + 3+ (domaćin pobeđuje i 3+ gola)', cp.p1_3,
          ou && ou.verdict === 'over' ? 'Over/Under formula ' + num(ou.value) : 'H2H 3+: ' + h2h.three);
        if (ggCrit || h1ggCrit) add(['HTFT:1/1', 'GG'], 'HT/FT 1/1 + GG (domaćin vodi na poluvremenu i pobeđuje + oba tima daju gol)', cp.p11_gg,
          h1ggCrit ? 'H2H H1 GG: ' + h2h.h1gg : 'H2H GG: ' + h2h.gg);
      }
      if (awayStrong && (awayCrit || overCrit || ggCrit)) {
        if (ggCrit) add(['2', 'GG'], '2 + GG (gost pobeđuje i oba tima daju gol)', cp.p2_gg, 'H2H GG: ' + h2h.gg);
        if (overCrit) add(['2', '3+'], '2 + 3+ (gost pobeđuje i 3+ gola)', cp.p2_3,
          ou && ou.verdict === 'over' ? 'Over/Under formula ' + num(ou.value) : 'H2H 3+: ' + h2h.three);
        if (ggCrit || h1ggCrit) add(['HTFT:2/2', 'GG'], 'HT/FT 2/2 + GG (gost vodi na poluvremenu i pobeđuje + oba tima daju gol)', cp.p22_gg,
          h1ggCrit ? 'H2H H1 GG: ' + h2h.h1gg : 'H2H GG: ' + h2h.gg);
      }
      if (drawCrit) {
        add(['X', 'GG'], 'X + GG (nerešeno i oba tima daju gol)', cp.pX_gg, 'Nerešeni: ' + draws[0].team + ' ' + draws[0].draws + '/' + draws[0].total);
        add(['HTFT:X/X'], 'Nerešeno, nerešeno (HT/FT X/X – nerešeno na poluvremenu i na kraju)', cp.pXX, 'Nerešeni: ' + draws[0].team + ' ' + draws[0].draws + '/' + draws[0].total);
      }
      if (overCrit && ggCrit) add(['3+', 'GG'], '3+ gola + GG (oba tima daju gol i 3+ gola)', cp.pGG_3, 'H2H 3+: ' + h2h.three + ', H2H GG: ' + h2h.gg);
      if (h1ggCrit || (overCrit && ggCrit)) add(['H1GG'], 'GG u prvom poluvremenu (H1 GG)', cp.pH1GG,
        h1ggCrit ? 'H2H H1 GG: ' + h2h.h1gg : 'H2H 3+ i GG');
      if (ggCrit && (overCrit || underCrit)) add(['H2GG'], 'GG u drugom poluvremenu (H2 GG)', cp.pH2GG, 'H2H GG: ' + h2h.gg);
    });
    return cands;
  }

  function buildLudiGenericCandidates(models) {
    const cands = [];
    models.forEach((m) => {
      const cp = m.comboP;
      const add = (parts, label, prob) => {
        if (!(prob > 0.05)) return;
        cands.push({
          model: m, reason: '',
          pick: { parts, label, prob, odds: Math.max(1.1, round2(1 / Math.max(prob, 0.0001))) }
        });
      };
      if (m.pHome >= 0.50) {
        add(['1', 'GG'], '1 + GG (domaćin pobeđuje i oba tima daju gol)', cp.p1_gg);
        add(['1', '3+'], '1 + 3+ (domaćin pobeđuje i 3+ gola)', cp.p1_3);
        add(['HTFT:1/1', 'GG'], 'HT/FT 1/1 + GG (domaćin vodi na poluvremenu i pobeđuje + oba tima daju gol)', cp.p11_gg);
      }
      if (m.pAway >= 0.47) {
        add(['2', 'GG'], '2 + GG (gost pobeđuje i oba tima daju gol)', cp.p2_gg);
        add(['2', '3+'], '2 + 3+ (gost pobeđuje i 3+ gola)', cp.p2_3);
        add(['HTFT:2/2', 'GG'], 'HT/FT 2/2 + GG (gost vodi na poluvremenu i pobeđuje + oba tima daju gol)', cp.p22_gg);
      }
    });
    return cands;
  }

  function selectLudiLegs(cands) {
    const familyOf = (c) => {
      const parts = c.pick.parts || [];
      if (parts.some((p) => String(p).indexOf('HTFT:') === 0)) return 'htft';
      if (parts.length > 1) return 'combo';
      if (parts.indexOf('H1GG') !== -1 || parts.indexOf('H2GG') !== -1) return 'gg';
      if (parts.indexOf('GG') !== -1) return 'gg';
      if (parts.indexOf('3+') !== -1) return 'three';
      return 'other';
    };
    const pickLegs = (minOdds, maxOdds, target) => {
      const list = cands
        .filter((c) => c.pick.odds >= minOdds && c.pick.odds <= maxOdds)
        .sort((a, b) => b.pick.prob - a.pick.prob);
      const legs = [], used = {};
      // Prvo najverovatnija kombinacija iz svake porodice (HT/FT, kombinacija,
      // GG/3+), da Ludi tiket bude raznovrstan.
      ['htft', 'combo', 'gg', 'three'].forEach((fam) => {
        if (legs.length >= target) return;
        const cand = list.find((c) => familyOf(c) === fam && !used[c.model.fixture.key]);
        if (cand) { legs.push(cand); used[cand.model.fixture.key] = true; }
      });
      for (let i = 0; i < list.length && legs.length < target; i++) {
        const c = list[i];
        if (used[c.model.fixture.key]) continue;
        legs.push(c); used[c.model.fixture.key] = true;
      }
      return legs;
    };
    let legs = pickLegs(2.4, 5.5, 3);
    if (legs.length < 3) {
      const used = {};
      legs.forEach((c) => { used[c.model.fixture.key] = true; });
      const more = cands
        .filter((c) => c.pick.odds >= 2.0 && c.pick.odds <= 8 && !used[c.model.fixture.key])
        .sort((a, b) => b.pick.prob - a.pick.prob);
      for (let i = 0; i < more.length && legs.length < 3; i++) {
        if (used[more[i].model.fixture.key]) continue;
        legs.push(more[i]); used[more[i].model.fixture.key] = true;
      }
    }
    if (legs.length < 2) legs = pickLegs(1.8, 7, 2);
    return legs;
  }

  function buildLudiTicket(models) {
    // Prvo Ludi tiket iz kriterijuma analize; generičke kombinacije su samo rezerva.
    let legs = selectLudiLegs(buildLudiCriteriaCandidates(models));
    if (legs.length < 2) legs = selectLudiLegs(buildLudiGenericCandidates(models));
    if (legs.length < 2) return null;
    legs.sort((a, b) => String(a.model.fixture.time || '').localeCompare(String(b.model.fixture.time || '')));
    const total = round2(legs.reduce((t, c) => t * c.pick.odds, 1));
    return { legs, total };
  }

  /* ---------- Analiza (tekst) ---------- */

  function formatAnalysis(model, pick) {
    const f = model.fixture;
    const parts = [];
    parts.push(f.home + ' – ' + f.away + ' (' + (f.league || 'Takmičenje') + (f.time ? ', ' + f.time : '') + ').');
    const h = model.homeStats;
    const a = model.awayStats;
    if (h) {
      parts.push('Domaćin je na poslednjih ' + h.n + (h.venue === 'home' ? ' utakmica kod kuće' : ' utakmica') +
        ' postizao ' + num(h.scored) + ', a primao ' + num(h.conceded) + ' gola po meču (forma ' +
        h.wins + '-' + h.draws + '-' + h.losses + ').');
    } else {
      parts.push('Za domaćina nema dovoljno rezultata u bazi, pa je korišćen opšti model.');
    }
    if (a) {
      parts.push('Gost je na poslednjih ' + a.n + (a.venue === 'away' ? ' utakmica u gostima' : ' utakmica') +
        ' postizao ' + num(a.scored) + ', a primao ' + num(a.conceded) + ' gola po meču (forma ' +
        a.wins + '-' + a.draws + '-' + a.losses + ').');
    } else {
      parts.push('Za gosta nema dovoljno rezultata u bazi, pa je korišćen opšti model.');
    }
    const h2h = model.h2h;
    if (h2h && h2h.total) {
      parts.push('Međusobni susreti u dostupnoj bazi (poslednjih ' + h2h.total + '): ' + h2h.homeWins +
        ' pobeda domaćina, ' + h2h.draws + ' nerešenih i ' + h2h.awayWins + ' pobeda gosta, prosek ' +
        num(h2h.goalsAvg) + ' gola po meču.');
    } else {
      parts.push('U dostupnim rezultatima nema međusobnih susreta za ovaj par.');
    }
    parts.push('Model očekuje ' + num(model.lambdaH) + ' gol domaćina i ' + num(model.lambdaA) +
      ' gol gosta. Verovatnoća tipa je oko ' + Math.round(pick.prob * 100) + '%, pa je procenjena kvota ' +
      num(pick.odds) + '.');
    parts.push('Predlog: ' + pick.label + '.');
    return parts.join(' ');
  }

  /* ---------- Prikaz ---------- */

  function outcomeBadge(outcome, score) {
    const map = {
      dobitak: ['outcome-win', 'Dobitak'],
      gubitak: ['outcome-loss', 'Gubitak'],
      vraceno: ['outcome-void', 'Vraćeno']
    };
    const item = map[outcome] || ['outcome-pending', 'Na čekanju'];
    const badge = '<span class="outcome-badge ' + item[0] + '">' + item[1] + '</span>';
    if (!score) return badge;
    return '<span class="outcome-result">' + badge +
      '<span class="outcome-score">(' + esc(String(score)) + ')</span></span>';
  }

  function tipCountText(n) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + ' tip';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' tipa';
    return n + ' tipova';
  }

  function singleCardHtml(single, outcome) {
    const m = single.match || {};
    const shareId = 'auto-single-' + (m.home || '') + '-' + (m.away || '') + '-' + (m.date || '');
    const shareText = [
      m.home + ' – ' + m.away, single.label ? 'Tip: ' + single.label : '',
      'Kvota: ' + Number(single.odds).toFixed(2),
      m.date ? 'Početak: ' + fmtKickoff(m.date, m.time) : '',
      single.analysis || ''
    ].filter(Boolean).join('\n\n');
    if (shareText) {
      window.__SHARE_TEXTS = window.__SHARE_TEXTS || {};
      window.__SHARE_TEXTS[shareId] = shareText;
    }
    return (
      '<article class="tip-card auto-card" id="' + esc(shareId) + '">' +
        '<div class="tip-top"><span class="auto-badges"><span class="auto-badge">Dnevni free tip</span>' +
          (outcome ? outcomeBadge(outcome) : '') + '</span>' +
          '<span class="tip-comp">' + esc(m.league || 'Takmičenje') + '</span></div>' +
        '<h3 class="tip-title">' + esc(m.home) + ' – ' + esc(m.away) + '</h3>' +
        '<div class="tip-pick"><div><span>Tip</span><strong>' + esc(single.label) + '</strong></div>' +
          '<div class="tip-odds"><span>Kvota</span><strong>' + Number(single.odds).toFixed(2) + '</strong></div></div>' +
        '<p class="tip-analysis">' + esc(single.analysis || '') + '</p>' +
        '<div class="tip-foot"><span class="tip-kickoff">' + CLOCK_ICON +
          esc(fmtKickoff(m.date, m.time)) + '</span>' +
          '<span class="tip-published">Automatski iz dnevne ponude</span>' +
          '<button type="button" class="share-btn" data-share-id="' + esc(shareId) + '" onclick="window.shareAnalysisText(this.dataset.shareId, this)">' + SHARE_ICON + ' Podeli</button>' +
        '</div>' +
      '</article>'
    );
  }

  function legsHtml(legs) {
    return legs.map((leg) => {
      const m = leg.match || {};
      return (
        '<div class="ticket-leg">' +
          '<div class="ticket-leg-head"><strong>' + esc(m.home) + ' – ' + esc(m.away) + '</strong>' +
            '<span class="ticket-leg-odds">' + Number(leg.odds).toFixed(2) + '</span></div>' +
          '<div class="ticket-leg-meta"><span>Tip: <b>' + esc(leg.label) + '</b></span>' +
            '<span class="tip-kickoff">' + CLOCK_ICON + esc(fmtKickoff(m.date, m.time)) + '</span></div>' +
          (leg.reason ? '<div class="ticket-leg-meta"><span>Kriterijum: <b>' + esc(leg.reason) + '</b></span></div>' : '') +
        '</div>'
      );
    }).join('');
  }

  function ticketCardHtml(title, badge, ticket, outcome, extraClass, footLabel, shareId, shareText) {
    const legs = ticket.legs || [];
    if (!legs.length) return '';
    const first = legs[0].match || {};
    if (shareId && shareText) {
      window.__SHARE_TEXTS = window.__SHARE_TEXTS || {};
      window.__SHARE_TEXTS[shareId] = shareText;
    }
    return (
      '<article class="tip-card ticket-card auto-card' + (extraClass ? ' ' + extraClass : '') + '"' + (shareId ? ' id="' + esc(shareId) + '"' : '') + '>' +
        '<div class="tip-top"><span class="auto-badges"><span class="ticket-badge">' + esc(badge) + '</span>' +
          (outcome ? outcomeBadge(outcome) : '') + '</span>' +
          '<span class="tip-comp">' + tipCountText(legs.length) + '</span></div>' +
        '<h3 class="tip-title">' + esc(title) + '</h3>' +
        '<div class="ticket-legs">' + legsHtml(legs) + '</div>' +
        '<div class="ticket-total"><span>Ukupna kvota</span><strong>' + Number(ticket.total).toFixed(2) + '</strong></div>' +
        '<div class="tip-foot"><span class="tip-kickoff">' + CLOCK_ICON +
          esc(fmtKickoff(first.date, first.time)) + '</span>' +
          '<span class="tip-published">' + esc(footLabel || 'Procenjene kvote') + '</span>' +
          (shareId && shareText ? '<button type="button" class="share-btn" data-share-id="' + esc(shareId) + '" onclick="window.shareAnalysisText(this.dataset.shareId, this)">' + SHARE_ICON + ' Podeli</button>' : '') +
        '</div>' +
      '</article>'
    );
  }

  function comboCountText(n) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + ' kombinacija';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' kombinacije';
    return n + ' kombinacija';
  }

  function legDetail(leg) {
    const m = leg.match || {};
    return m.home + ' – ' + m.away + ': ' + leg.label + ' @ ' + Number(leg.odds).toFixed(2) +
      (leg.reason ? ' (' + leg.reason + ')' : '');
  }

  function historyLegsHtml(legs, legOutcomes) {
    return legs.map((leg, i) => {
      const oc = Array.isArray(legOutcomes) ? legOutcomes[i] : null;
      return (
        '<div class="auto-history-leg">' +
          '<span class="auto-history-leg-text">' + esc(legDetail(leg)) + '</span>' +
          (oc && oc !== 'na cekanju' ? outcomeBadge(oc) : '') +
        '</div>'
      );
    }).join('');
  }

  function historyRowHtml(tag, isLudi, mainText, legs, outcome, legOutcomes, share, score) {
    const detail = legs && legs.length
      ? '<div class="auto-history-legs">' + historyLegsHtml(legs, legOutcomes) + '</div>'
      : '';
    const shareBtn = share && share.id && share.text
      ? '<button type="button" class="share-btn" data-share-id="' + esc(share.id) + '" onclick="window.shareAnalysisText(this.dataset.shareId, this)">' + SHARE_ICON + ' Podeli</button>'
      : '';
    return (
      '<div class="auto-history-row"' + (share && share.id ? ' id="' + esc(share.id) + '"' : '') + '>' +
        '<div class="auto-history-row-main">' +
          '<span class="auto-history-tag' + (isLudi ? ' is-ludi' : '') + '">' + esc(tag) + '</span>' +
          '<span>' + esc(mainText) + '</span>' + detail +
        '</div>' +
        '<div class="auto-history-side">' + outcomeBadge(outcome, score) + shareBtn + '</div>' +
      '</div>'
    );
  }

  function registerShare(id, text) {
    if (!id || !text) return null;
    window.__SHARE_TEXTS = window.__SHARE_TEXTS || {};
    window.__SHARE_TEXTS[id] = text;
    return { id: id, text: text };
  }

  function historyItemHtml(o) {
    const out = o.outcomes || {};
    const rows = [];
    const dayKey = String(o.offer_date || '');
    if (o.single_tip) {
      const m = o.single_tip.match || {};
      const singleId = 'auto-single-' + (m.home || '') + '-' + (m.away || '') + '-' + (m.date || '');
      const singleShare = registerShare(singleId, [
        m.home + ' – ' + m.away, o.single_tip.label ? 'Tip: ' + o.single_tip.label : '',
        'Kvota: ' + Number(o.single_tip.odds).toFixed(2),
        m.date ? 'Početak: ' + fmtKickoff(m.date, m.time) : '',
        o.single_tip.analysis || ''
      ].filter(Boolean).join('\n\n'));
      rows.push(historyRowHtml('Dnevni tip', false,
        m.home + ' – ' + m.away + ': ' + o.single_tip.label + ' @ ' + Number(o.single_tip.odds).toFixed(2),
        null, out.single, null, singleShare, out.single === 'na cekanju' ? '' : out.singleScore));
    }
    if (!rows.length) return '';
    return (
      '<article class="auto-history-item" data-feed="auto" data-feed-date="' + esc(dayKey) + '">' +
        '<div class="auto-history-head"><strong>' + esc(fmtDateSr(o.offer_date)) + '</strong></div>' +
        rows.join('') +
      '</article>'
    );
  }

  function sortFeedList(list) {
    if (!list) return;
    Array.prototype.slice.call(list.children)
      .filter((n) => n.hasAttribute && n.hasAttribute('data-feed-date'))
      .sort((a, b) => String(b.getAttribute('data-feed-date') || '').localeCompare(String(a.getAttribute('data-feed-date') || '')))
      .forEach((n) => list.appendChild(n));
  }

  function renderFeed(today, offer, offers, failed) {
    const listEl = byId('freeFeedList');
    if (!listEl) return;
    Array.prototype.slice.call(listEl.querySelectorAll('[data-feed="auto"], [data-feed="loading"]')).forEach((n) => n.remove());
    const all = (offers || []).slice();
    if (offer && offer.offer_date && !all.some((o) => o && o.offer_date === offer.offer_date)) all.push(offer);
    const items = all
      .filter((o) => o && o.single_tip)
      .sort((a, b) => String(b.offer_date || '').localeCompare(String(a.offer_date || '')));
    if (!items.length) {
      listEl.insertAdjacentHTML('beforeend',
        '<p class="auto-loading" data-feed="auto">' + (failed
          ? 'Dnevna ponuda trenutno nije dostupna. Proveri internet vezu i osveži stranu.'
          : 'Danas nema utakmica u dnevnoj ponudi za automatski izbor.') + '</p>');
      return;
    }
    listEl.insertAdjacentHTML('beforeend', items.map(historyItemHtml).join(''));
    sortFeedList(listEl);
  }

  function ticketShareText(headline, ticket) {
    const legs = ticket.legs || [];
    return [
      headline,
      'Ukupna kvota: ' + Number(ticket.total).toFixed(2),
      legs.map((leg, i) => (i + 1) + ') ' + legDetail(leg)).join('\n')
    ].filter(Boolean).join('\n\n');
  }

  function statFor(rows, key) {
    let wins = 0, losses = 0, voided = 0;
    rows.forEach((o) => {
      const v = (o && o.outcomes) || {};
      const outcome = v[key];
      if (outcome === 'dobitak') wins++;
      else if (outcome === 'gubitak') losses++;
      else if (outcome === 'vraceno') voided++;
    });
    const resolved = wins + losses;
    return { wins, losses, voided, resolved, pct: resolved ? Math.round((wins / resolved) * 100) : null };
  }

  function renderStats(rows) {
    const el = byId('autoFreeStats');
    if (!el) return;
    const list = (rows || []).filter(Boolean);
    const single = statFor(list, 'single');
    const dailyText = 'Uspešnost dnevnih predloga: ' +
      (single.resolved
        ? single.pct + '% (' + single.wins + ' dobitaka od ' + single.resolved + ' rešenih)'
        : 'još nema rešenih.');
    el.hidden = false;
    el.innerHTML =
      '<p class="auto-stats-line">' + esc(dailyText) + '</p>';
  }

  async function fetchStatsRows() {
    if (!HAS_DB) return [];
    try {
      const rows = await supa('/rest/v1/daily_offers?select=offer_date,outcomes,resolved&order=offer_date.desc&limit=365');
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      return [];
    }
  }

  function render(today, offer, offers, failed) {
    const dateEl = byId('autoFreeDate');
    if (dateEl) dateEl.textContent = fmtDateSr(offer ? offer.offer_date : today);
    renderFeed(today, offer, offers, failed);
  }

  /* ---------- Beleženje ishoda ---------- */

  function marketResult(part, r) {
    const fhRaw = r.ft_home, faRaw = r.ft_away;
    if (fhRaw === '' || faRaw === '' || fhRaw == null || faRaw == null) return null;
    const fh = Number(fhRaw), fa = Number(faRaw);
    if (!isFinite(fh) || !isFinite(fa)) return null;
    const hasHt = r.ht_home !== '' && r.ht_away !== '' && r.ht_home != null && r.ht_away != null;
    const hh = hasHt ? Number(r.ht_home) : NaN, ha = hasHt ? Number(r.ht_away) : NaN;
    const tot = fh + fa;
    switch (part) {
      case '1': return fh > fa;
      case 'X': return fh === fa;
      case '2': return fh < fa;
      case '1X': return fh >= fa;
      case 'X2': return fa >= fh;
      case '12': return fh !== fa;
      case 'GG': return fh > 0 && fa > 0;
      case '3+': return tot >= 3;
      case '4+': return tot >= 4;
      case '5+': return tot >= 5;
      case 'U25': return tot <= 2;
      case 'HTFT:1/1': return hasHt ? (hh > ha && fh > fa) : null;
      case 'HTFT:2/2': return hasHt ? (hh < ha && fh < fa) : null;
      case 'HTFT:1/2': return hasHt ? (hh > ha && fh < fa) : null;
      case 'HTFT:2/1': return hasHt ? (hh < ha && fh > fa) : null;
      case 'HTFT:X/1': return hasHt ? (hh === ha && fh > fa) : null;
      case 'HTFT:X/2': return hasHt ? (hh === ha && fh < fa) : null;
      case 'HTFT:X/X': return hasHt ? (hh === ha && fh === fa) : null;
      case 'H1GG': return hasHt ? (hh > 0 && ha > 0) : null;
      case 'H2GG': return hasHt ? ((fh - hh) > 0 && (fa - ha) > 0) : null;
      default: return null;
    }
  }

  async function loadApiResults() {
    try {
      const res = await fetch(API_RESULTS_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      return data && typeof data === 'object' ? data : null;
    } catch (err) {
      return null;
    }
  }

  function loadResultsForOffers(offers) {
    const need = {};
    offers.forEach((o) => {
      ['single_tip', 'standard_ticket', 'ludi_ticket'].forEach((k) => {
        const part = o[k];
        if (!part) return;
        const legs = k === 'single_tip' ? [part] : (part.legs || []);
        legs.forEach((leg) => {
          const m = (leg && leg.match) || {};
          if (m.folder && m.season) need[m.folder + '|' + m.season] = { folder: m.folder, season: m.season };
        });
      });
    });
    const csvPromise = mapLimit(Object.keys(need), Math.min(CONCURRENCY, 6), async (key) => {
      const item = need[key];
      const rows = parseCsv(await getText(BASE + item.folder + '/results_' + item.season + '.csv'));
      return {
        folder: item.folder,
        rows: rows.filter((x) => x.ft_home !== '' && x.ft_away !== '' && x.ft_home != null && x.ft_away != null)
      };
    }).then((settled) => settled.filter((x) => x.status === 'fulfilled').map((x) => x.value));
    return Promise.all([csvPromise, loadApiResults()]).then((res) => {
      const items = res[0];
      const api = res[1];
      if (api && api.results && typeof api.results === 'object' && Object.keys(api.results).length) {
        items.push({ api: true, results: api.results });
      }
      return items;
    });
  }

  function isVoidResult(r) {
    return !!(r && VOID_STATUS[String(r.status || '').trim().toUpperCase()]);
  }

  function buildResultsIndex(settled) {
    const index = new Map();
    const add = (folder, r) => {
      const key = folder + '|' + norm(r.home) + '|' + norm(r.away);
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(r);
    };
    settled.forEach((item) => {
      if (item.api) {
        Object.keys(item.results || {}).forEach((k) => {
          const parts = String(k).split('|');
          const r = item.results[k] || {};
          const folder = parts[0] || r.folder || '';
          const home = parts[1] || r.home || '';
          const away = parts[2] || r.away || '';
          const date = parts[3] || r.date || '';
          if (!folder || !home || !away) return;
          add(folder, Object.assign({}, r, { home, away, date: r.date || date }));
        });
        return;
      }
      (item.rows || []).forEach((r) => add(item.folder, r));
    });
    return index;
  }

  function findResult(index, match) {
    const m = match || {};
    const key = (m.folder || '') + '|' + norm(m.home) + '|' + norm(m.away);
    const rows = index.get(key);
    if (!rows || !rows.length) return null;
    const target = String(m.date || '').slice(0, 10);
    const exact = rows.find((r) => String(r.date || '').slice(0, 10) === target);
    if (exact) return exact;
    // Dozvoli pomeraj termina ±1 dan (ali ne starije susrete).
    const t = Date.parse(target + 'T00:00:00Z');
    if (!isFinite(t)) return null;
    const near = rows.filter((r) => {
      const d = Date.parse(String(r.date || '').slice(0, 10) + 'T00:00:00Z');
      return isFinite(d) && Math.abs(d - t) <= 86400000;
    });
    return near.length === 1 ? near[0] : null;
  }

  function resolveLegOutcomes(legs, index, isLudi) {
    return legs.map((leg) => {
      const r = findResult(index, leg.match);
      if (!r) return 'na cekanju';
      if (isVoidResult(r)) return 'vraceno';
      const parts = isLudi ? (leg.parts || []) : [leg.market];
      let lost = false, unknown = false;
      parts.forEach((part) => {
        const v = marketResult(part, r);
        if (v === false) lost = true;
        else if (v === null) unknown = true;
      });
      if (lost) return 'gubitak';
      if (unknown) return 'vraceno';
      return 'dobitak';
    });
  }

  function legsOutcomeFromLegs(legOutcomes) {
    if (!legOutcomes || !legOutcomes.length) return 'na cekanju';
    if (legOutcomes.some((v) => v === 'gubitak')) return 'gubitak';
    if (legOutcomes.some((v) => v === 'na cekanju')) return 'na cekanju';
    if (legOutcomes.some((v) => v === 'vraceno')) return 'vraceno';
    return 'dobitak';
  }

  function resolveLegsOutcome(legs, index, isLudi) {
    return legsOutcomeFromLegs(resolveLegOutcomes(legs, index, isLudi));
  }

  function scoreText(r) {
    if (!r) return '';
    const h = r.ft_home, a = r.ft_away;
    if (h === '' || a === '' || h == null || a == null) return '';
    return String(h) + ':' + String(a);
  }

  function mergeLegOutcomes(existing, next) {
    return next.map((v, i) => {
      const old = Array.isArray(existing) ? existing[i] : null;
      if (old && old !== 'na cekanju') return old;
      return v || 'na cekanju';
    });
  }

  function computeOutcomes(offer, index, backfillOnly) {
    const outcomes = Object.assign({}, offer.outcomes || {});
    if (offer.single_tip) {
      const r = findResult(index, offer.single_tip.match);
      if (r) {
        if (isVoidResult(r)) {
          if (!backfillOnly) outcomes.single = 'vraceno';
        } else {
          if (!backfillOnly) {
            const v = marketResult(offer.single_tip.market, r);
            outcomes.single = v === true ? 'dobitak' : v === false ? 'gubitak' : 'vraceno';
          }
          const sc = scoreText(r);
          if (sc) outcomes.singleScore = sc;
        }
      } else if (!backfillOnly && (!outcomes.single || outcomes.single === 'na cekanju')) {
        outcomes.single = 'na cekanju';
      }
    }
    if (offer.standard_ticket) {
      const legOut = resolveLegOutcomes(offer.standard_ticket.legs || [], index, false);
      if (!backfillOnly) {
        const nextTicket = legsOutcomeFromLegs(legOut);
        if (nextTicket !== 'na cekanju' || !outcomes.ticket || outcomes.ticket === 'na cekanju') outcomes.ticket = nextTicket;
      }
      if (!Array.isArray(outcomes.ticketLegs) || outcomes.ticketLegs.length !== legOut.length) outcomes.ticketLegs = legOut;
      else outcomes.ticketLegs = mergeLegOutcomes(outcomes.ticketLegs, legOut);
    }
    if (offer.ludi_ticket) {
      const legOut = resolveLegOutcomes(offer.ludi_ticket.legs || [], index, true);
      if (!backfillOnly) {
        const nextLudi = legsOutcomeFromLegs(legOut);
        if (nextLudi !== 'na cekanju' || !outcomes.ludi || outcomes.ludi === 'na cekanju') outcomes.ludi = nextLudi;
      }
      if (!Array.isArray(outcomes.ludiLegs) || outcomes.ludiLegs.length !== legOut.length) outcomes.ludiLegs = legOut;
      else outcomes.ludiLegs = mergeLegOutcomes(outcomes.ludiLegs, legOut);
    }
    const present = [];
    if (offer.single_tip) present.push('single');
    if (offer.standard_ticket) present.push('ticket');
    if (offer.ludi_ticket) present.push('ludi');
    const resolved = present.length > 0 && present.every((k) => outcomes[k] && outcomes[k] !== 'na cekanju');
    return { outcomes, resolved };
  }

  async function fetchOffers() {
    if (!HAS_DB) return [];
    try {
      const rows = await supa('/rest/v1/daily_offers?select=*&order=offer_date.desc&limit=' + HISTORY_LIMIT);
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      return [];
    }
  }

  async function ensureOffer(data) {
    if (!HAS_DB) {
      return {
        offer_date: data.offer_date, single_tip: data.single_tip,
        standard_ticket: data.standard_ticket, ludi_ticket: data.ludi_ticket,
        outcomes: {}, resolved: false
      };
    }
    try {
      const existing = await supa('/rest/v1/daily_offers?select=*&offer_date=eq.' + encodeURIComponent(data.offer_date));
      if (Array.isArray(existing) && existing.length) return existing[0];
      const saved = await supa('/rest/v1/rpc/save_daily_offer', {
        method: 'POST',
        body: {
          p_offer_date: data.offer_date, p_single: data.single_tip,
          p_ticket: data.standard_ticket, p_ludi: data.ludi_ticket
        }
      });
      return Array.isArray(saved) && saved.length ? saved[0] : null;
    } catch (err) {
      return null;
    }
  }

  async function saveOutcomes(offer, outcomes, resolved) {
    if (!HAS_DB || !offer.id) return null;
    try {
      const rows = await supa('/rest/v1/rpc/set_daily_offer_outcomes', {
        method: 'POST',
        body: { p_id: offer.id, p_outcomes: outcomes, p_resolved: resolved }
      });
      return Array.isArray(rows) && rows.length ? rows[0] : null;
    } catch (err) {
      return null;
    }
  }

  async function resolveOffers(offers, today) {
    if (!HAS_DB) return offers;
    const recent = addDaysStr(today, -2);
    const pending = offers.filter((o) => {
      if (!o || !o.id || String(o.offer_date) > today) return false;
      const out = o.outcomes || {};
      const missingLegs = (o.standard_ticket && !Array.isArray(out.ticketLegs)) ||
        (o.ludi_ticket && !Array.isArray(out.ludiLegs));
      const missingScore = Boolean(o.single_tip && out.single && out.single !== 'na cekanju' && !out.singleScore);
      if (!o.resolved || missingLegs || missingScore) return true;
      const legPending = Boolean(
        (o.standard_ticket && out.ticket === 'na cekanju') ||
        (o.ludi_ticket && out.ludi === 'na cekanju') ||
        (Array.isArray(out.ticketLegs) && out.ticketLegs.some((v) => v === 'na cekanju')) ||
        (Array.isArray(out.ludiLegs) && out.ludiLegs.some((v) => v === 'na cekanju'))
      );
      return legPending && String(o.offer_date) >= recent;
    });
    if (!pending.length) return offers;
    let settled;
    try {
      settled = await loadResultsForOffers(pending);
    } catch (err) {
      return offers;
    }
    const index = buildResultsIndex(settled);
    for (let i = 0; i < pending.length; i++) {
      const o = pending[i];
      const res = computeOutcomes(o, index, !!o.resolved);
      const sameOutcomes = JSON.stringify(res.outcomes) === JSON.stringify(o.outcomes || {});
      if (sameOutcomes && res.resolved === !!o.resolved) continue;
      const saved = await saveOutcomes(o, res.outcomes, res.resolved);
      o.outcomes = saved && saved.outcomes ? saved.outcomes : res.outcomes;
      o.resolved = saved ? !!saved.resolved : res.resolved;
    }
    return offers;
  }

  /* ---------- Učitavanje i generisanje ---------- */

  function matchInfo(f) {
    return {
      date: f.date, time: f.time || '', home: f.home, away: f.away,
      league: f.league || '', folder: f.folder || '', season: f.season || ''
    };
  }

  function fixtureKeyOf(m) {
    const x = m || {};
    if (!x.home || !x.away) return '';
    return String(x.date || '').slice(0, 10) + '|' + norm(x.home) + '|' + norm(x.away);
  }

  async function buildOffer() {
    const summary = JSON.parse(await getText(BASE + 'build_summary.json'));
    const leagues = Array.isArray(summary.leagues) ? summary.leagues : [];
    const season = summary.season || '2627';

    const fixtureSettled = await mapLimit(leagues, CONCURRENCY, async (league) => {
      const rows = parseCsv(await getText(BASE + league.folder + '/fixtures_' + season + '.csv'));
      return rows.map((x) => Object.assign({}, x, { league: league.league, folder: league.folder, season }));
    });
    const allFixtures = fixtureSettled.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));

    // Danas; ako nema utakmica, prvi sledeći dan sa utakmicama (do 3 dana).
    const start = belgradeDate();
    let date = start;
    let fixtures = [];
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = addDaysStr(start, i);
      const list = allFixtures.filter((x) => String(x.date || '').slice(0, 10) === d);
      if (list.length) { date = d; fixtures = list; break; }
    }
    if (!fixtures.length) return null;

    fixtures = fixtures.map((x) => Object.assign({}, x, {
      key: norm(x.home) + '|' + norm(x.away) + '|' + String(x.date || '')
    }));
    fixtures.sort((a, b) => String(a.date).localeCompare(String(b.date)) ||
      String(a.time || '').localeCompare(String(b.time || '')) ||
      String(a.home).localeCompare(String(b.home)));

    // Rezultati tekuće sezone samo za lige koje danas igraju.
    const folders = {};
    fixtures.forEach((f) => { if (f.folder) folders[f.folder] = true; });
    const resultSettled = await mapLimit(Object.keys(folders), Math.min(CONCURRENCY, 8), async (folder) => {
      const rows = parseCsv(await getText(BASE + folder + '/results_' + season + '.csv'));
      return rows
        .filter((x) => x.ft_home !== '' && x.ft_away !== '' && x.ft_home != null && x.ft_away != null)
        .map((x) => ({
          date: x.date, home: x.home, away: x.away,
          ft_home: x.ft_home, ft_away: x.ft_away,
          ht_home: x.ht_home != null ? x.ht_home : '',
          ht_away: x.ht_away != null ? x.ht_away : ''
        }));
    });
    const results = dedupeResults(resultSettled.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])));

    const models = fixtures.map((f) => buildModel(f, results));
    const single = pickSingleTip(models);
    const ticket = single ? buildStandardTicket(models, single.model.fixture.key) : buildStandardTicket(models, null);
    const ludi = buildLudiTicket(models);

    const offer = { offer_date: date, single_tip: null, standard_ticket: null, ludi_ticket: null };
    if (single) {
      const m = matchInfo(single.model.fixture);
      offer.single_tip = {
        match: m, market: single.pick.key, label: single.pick.label,
        odds: single.pick.odds, prob: round2(single.pick.prob),
        analysis: formatAnalysis(single.model, single.pick)
      };
    }
    if (ticket) {
      offer.standard_ticket = {
        legs: ticket.legs.map((c) => ({
          match: matchInfo(c.model.fixture), market: c.pick.key,
          label: c.pick.label, odds: c.pick.odds, reason: c.reason || ''
        })),
        total: ticket.total
      };
    }
    if (ludi) {
      offer.ludi_ticket = {
        legs: ludi.legs.map((c) => ({
          match: matchInfo(c.model.fixture), parts: c.pick.parts,
          label: c.pick.label, odds: c.pick.odds, reason: c.reason || ''
        })),
        total: ludi.total
      };
    }
    return offer;
  }

  /* ---------- Admin: uklanjanje dnevnog tipa ---------- */

  async function loadModelsForDate(dateStr) {
    const summary = JSON.parse(await getText(BASE + 'build_summary.json'));
    const leagues = Array.isArray(summary.leagues) ? summary.leagues : [];
    const season = summary.season || '2627';
    const fixtureSettled = await mapLimit(leagues, CONCURRENCY, async (league) => {
      const rows = parseCsv(await getText(BASE + league.folder + '/fixtures_' + season + '.csv'));
      return rows.map((x) => Object.assign({}, x, { league: league.league, folder: league.folder, season }));
    });
    const allFixtures = fixtureSettled.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
    let fixtures = allFixtures.filter((x) => String(x.date || '').slice(0, 10) === dateStr);
    if (!fixtures.length) return [];
    fixtures = fixtures.map((x) => Object.assign({}, x, {
      key: norm(x.home) + '|' + norm(x.away) + '|' + String(x.date || '')
    }));
    fixtures.sort((a, b) => String(a.date).localeCompare(String(b.date)) ||
      String(a.time || '').localeCompare(String(b.time || '')) ||
      String(a.home).localeCompare(String(b.home)));
    const folders = {};
    fixtures.forEach((f) => { if (f.folder) folders[f.folder] = true; });
    const resultSettled = await mapLimit(Object.keys(folders), Math.min(CONCURRENCY, 8), async (folder) => {
      const rows = parseCsv(await getText(BASE + folder + '/results_' + season + '.csv'));
      return rows
        .filter((x) => x.ft_home !== '' && x.ft_away !== '' && x.ft_home != null && x.ft_away != null)
        .map((x) => ({
          date: x.date, home: x.home, away: x.away,
          ft_home: x.ft_home, ft_away: x.ft_away,
          ht_home: x.ht_home != null ? x.ht_home : '',
          ht_away: x.ht_away != null ? x.ht_away : ''
        }));
    });
    const results = dedupeResults(resultSettled.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])));
    return fixtures.map((f) => buildModel(f, results));
  }

  async function fetchGelukDailyTips(dateStr) {
    try {
      const res = await fetch(GELUK_SUPA_URL + '/rest/v1/daily_offers?select=offer_date,single_tip,morning_tip,afternoon_tip&offer_date=eq.' + encodeURIComponent(dateStr), {
        headers: { apikey: GELUK_SUPA_KEY, Authorization: 'Bearer ' + GELUK_SUPA_KEY },
        cache: 'no-store'
      });
      if (!res.ok) return null;
      const rows = await res.json();
      if (!Array.isArray(rows)) return null;
      const tips = [];
      rows.forEach((o) => {
        ['single_tip', 'morning_tip', 'afternoon_tip'].forEach((k) => {
          const t = o && o[k];
          if (t && t.match && !t.none) tips.push(t);
        });
      });
      return tips;
    } catch (err) {
      return null;
    }
  }

  function setAdminDailyMsg(text, isError) {
    const el = byId('adminDailyMsg');
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = '';
      el.classList.remove('form-success');
      return;
    }
    el.textContent = text;
    el.classList.toggle('form-success', !isError);
    el.hidden = false;
  }

  async function fetchCurrentDailyRow() {
    if (!HAS_DB) return null;
    try {
      const today = belgradeDate();
      const rows = await supa('/rest/v1/daily_offers?select=*&offer_date=gte.' + encodeURIComponent(today) + '&order=offer_date.asc&limit=3');
      const list = (Array.isArray(rows) ? rows : [])
        .filter((o) => o && String(o.offer_date || '') >= today)
        .sort((a, b) => String(a.offer_date).localeCompare(String(b.offer_date)));
      return list.length ? list[0] : null;
    } catch (err) {
      return null;
    }
  }

  async function refreshAdminDaily() {
    const infoEl = byId('adminDailyInfo');
    const btn = byId('adminDailyRemoveBtn');
    if (!infoEl && !btn) return;
    const row = await fetchCurrentDailyRow();
    const tip = row && row.single_tip;
    if (infoEl) {
      if (tip && tip.match) {
        infoEl.textContent = fmtDateSr(row.offer_date) + ': ' + tip.match.home + ' – ' + tip.match.away +
          ' · Tip: ' + (tip.label || '') +
          ' · Kvota: ' + Number(tip.odds || 0).toFixed(2);
      } else if (row) {
        infoEl.textContent = 'Za danas nema dnevnog tipa.';
      } else {
        infoEl.textContent = 'Danas još nema dnevnog tipa.';
      }
    }
    if (btn && !btn.dataset.busy) btn.hidden = !(tip && tip.match);
  }

  async function removeDailyTip() {
    if (!HAS_DB) { setAdminDailyMsg('Nema veze sa bazom.', true); return; }
    const btn = byId('adminDailyRemoveBtn');
    if (btn) { btn.dataset.busy = '1'; btn.disabled = true; }
    setAdminDailyMsg('', false);
    try {
      const row = await fetchCurrentDailyRow();
      const oldTip = row && row.single_tip;
      if (!row || !oldTip || !oldTip.match) {
        setAdminDailyMsg('Trenutno nema dnevnog tipa za uklanjanje.', true);
        return;
      }
      const dateStr = String(row.offer_date).slice(0, 10);
      const oldKey = fixtureKeyOf(oldTip.match);
      const oldMarket = String(oldTip.market || '');
      const removed = Array.isArray(row.removed_single) ? row.removed_single.slice() : [];
      const removedKeys = {};
      const removedExact = {};
      removed.forEach((r) => {
        if (!r || !r.key) return;
        removedKeys[r.key] = true;
        removedExact[r.key + '|' + String(r.market || '')] = true;
      });
      // Stari tip za danas ne sme ponovo da bude izabran.
      removedKeys[oldKey] = true;
      removedExact[oldKey + '|' + oldMarket] = true;

      let models = [];
      try { models = await loadModelsForDate(dateStr); } catch (err) { models = []; }
      const gelukTips = await fetchGelukDailyTips(dateStr);
      const gelukKeys = {};
      const gelukExact = {};
      (gelukTips || []).forEach((t) => {
        const k = fixtureKeyOf(t.match);
        if (!k) return;
        gelukKeys[k] = true;
        gelukExact[k + '|' + String(t.market || '')] = true;
      });

      // Prvo: drugi meč (ne isti kao uklonjeni tip ni kao GELUK dnevni tip).
      let picked = pickSingleTip(models, (m, p) => {
        const k = fixtureKeyOf(m.fixture);
        return !!removedKeys[k] || !!gelukKeys[k];
      });
      // Ako drugog meča nema: isti meč sme, ali ne isti tip.
      if (!picked) {
        picked = pickSingleTip(models, (m, p) => {
          const k = fixtureKeyOf(m.fixture);
          const exact = k + '|' + String(p.key || '');
          return !!removedExact[exact] || !!gelukExact[exact];
        });
      }

      const out = Object.assign({}, row.outcomes || {});
      delete out.single;
      delete out.singleScore;
      const nextRemoved = removed.concat([{ key: oldKey, market: oldMarket }]);

      let newSingle = null;
      if (picked) {
        newSingle = {
          match: matchInfo(picked.model.fixture),
          market: picked.pick.key,
          label: picked.pick.label,
          odds: picked.pick.odds,
          prob: round2(picked.pick.prob),
          analysis: formatAnalysis(picked.model, picked.pick)
        };
        out.single = 'na cekanju';
      }

      const saved = await supa('/rest/v1/rpc/replace_daily_offer_single', {
        method: 'POST',
        body: {
          p_offer_date: dateStr,
          p_single: newSingle,
          p_removed: nextRemoved,
          p_outcomes: out,
          p_resolved: false
        }
      });
      const savedRow = Array.isArray(saved) && saved.length ? saved[0] : null;
      if (!savedRow) throw new Error('Upis nije uspeo');

      if (newSingle) {
        setAdminDailyMsg('Novi dnevni tip je izabran: ' + newSingle.match.home + ' – ' + newSingle.match.away +
          ' (' + newSingle.label + ', kvota ' + Number(newSingle.odds).toFixed(2) + ').', false);
      } else {
        setAdminDailyMsg('Nema novog dnevnog tipa za danas — nema pogodnih mečeva.', true);
      }
      await refreshAdminDaily();
      try { await init(); } catch (err) { /* prikaz će se osvežiti pri sledećoj poseti */ }
    } catch (err) {
      setAdminDailyMsg('Uklanjanje nije uspelo. Pokušaj ponovo.', true);
    } finally {
      if (btn) { delete btn.dataset.busy; btn.disabled = false; }
    }
  }

  function wireAdminDaily() {
    const btn = byId('adminDailyRemoveBtn');
    if (btn && !btn.dataset.dailyWired) {
      btn.dataset.dailyWired = '1';
      btn.addEventListener('click', () => {
        if (!window.confirm('Ukloniti dnevni tip i izabrati novi?')) return;
        removeDailyTip();
      });
    }
    const section = byId('admin');
    if (section && !section.dataset.dailyObserved && typeof MutationObserver !== 'undefined') {
      section.dataset.dailyObserved = '1';
      const obs = new MutationObserver(() => {
        if (!section.hidden) refreshAdminDaily();
      });
      obs.observe(section, { attributes: true, attributeFilter: ['hidden'] });
    }
    if (section && !section.hidden) refreshAdminDaily();
  }

  window.MGDailyAdmin = { refresh: refreshAdminDaily, remove: removeDailyTip };

  function scrollToSharedTip() {
    const hash = (window.location.hash || '').replace(/^#/, '');
    if (!hash) return;
    const id = decodeURIComponent(hash);
    const el = document.getElementById(id);
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(); }
    el.classList.add('is-shared-highlight');
    setTimeout(() => el.classList.remove('is-shared-highlight'), 3000);
    const titleEl = el.querySelector('.tip-title, h3');
    const title = titleEl ? titleEl.textContent.trim() : '';
    if (title) document.title = title + ' — MILICA GELUK';
  }

  async function init() {
    wireAdminDaily();
    const listEl = byId('freeFeedList');
    if (!listEl) return;
    const today = belgradeDate();
    let offer = null, offers = [], failed = false;
    try {
      const built = await buildOffer();
      if (built) offer = await ensureOffer(built);
    } catch (err) {
      failed = true;
    }
    try {
      offers = await fetchOffers();
      if (offer && offer.id && !offers.some((o) => o.id === offer.id)) offers.unshift(offer);
      offers = await resolveOffers(offers, today);
      if (offer && offer.id) {
        const fresh = offers.find((o) => o.id === offer.id);
        if (fresh) offer = fresh;
      } else if (!offer) {
        offer = offers.find((o) => String(o.offer_date) === today) || null;
      }
    } catch (err) {
      // Istorija nije obavezna za prikaz današnje ponude.
    }
    render(today, offer, offers, failed);
    let statsRows = [];
    try { statsRows = await fetchStatsRows(); } catch (e) { statsRows = []; }
    if (!statsRows.length) statsRows = offers;
    renderStats(statsRows);
    scrollToSharedTip();
  }

  async function shareAnalysisText(id, btn) {
    const baseText = (window.__SHARE_TEXTS || {})[id] || '';
    if (!baseText) return;
    const shareUrl = SITE_URL + '#' + encodeURIComponent(id);
    const text = baseText.indexOf(SITE_URL) !== -1 ? baseText : baseText + '\n\n' + shareUrl;
    const original = btn ? btn.innerHTML : '';
    let shared = false;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MILICA GELUK Football Tips', text, url: shareUrl });
        shared = true;
      } catch (e) { /* korisnik otkazao ili nije podržano */ }
    }
    if (shared) {
      if (btn) { btn.innerHTML = SHARE_ICON + ' Podeljeno'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
      return;
    }
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e2) { copied = false; }
    }
    if (copied) {
      if (btn) { btn.innerHTML = SHARE_ICON + ' Kopirano'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
    } else {
      window.prompt('Kopiraj tekst:', text);
    }
  }
  if (!window.shareAnalysisText) window.shareAnalysisText = shareAnalysisText;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

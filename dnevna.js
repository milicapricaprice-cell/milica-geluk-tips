/* MILICA GELUK | Football Tips — dnevna automatska ponuda (free)
 *
 * Svakog dana sam bira iz dnevne ponude (Open Matchday):
 *  1) jedan free tip sa analizom,
 *  2) jedan tiket sa ukupnom kvotom 5-10,
 *  3) jedan "Ludi tiket" sa rizičnim tipovima.
 *
 * Kvote su procenjene iz statistike (forma, golovi, H2H, Poisson model).
 * Radi u pregledaču, bez servera. Ne dira podatke sajta.
 */
(function () {
  'use strict';

  const BASE = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/';
  const CONCURRENCY = 14;
  const DAYS_AHEAD = 3;
  const byId = (id) => document.getElementById(id);

  const CLOCK_ICON =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle>' +
    '<path d="M12 7v5l3 2"></path></svg>';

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

  function buildModel(fixture, results, htftRates) {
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
      mk('U25', 'Manje od 2,5 gola', pUnder25)
    ].filter((p) => p.prob > 0.01 && p.odds > 1.01);

    return {
      fixture, homeStats, awayStats, h2h: h2hFor(fixture, results),
      lambdaH, lambdaA, pHome, pDraw, pAway, pBtts, pOver25, pOver35, pOver45,
      htft12Odds: clamp(round2(1 / htftRates.p12), 8, 25),
      htft21Odds: clamp(round2(1 / htftRates.p21), 8, 25),
      picks
    };
  }

  /* ---------- Izbor: jedan tip, tiket 5-10, Ludi tiket ---------- */

  function pickSingleTip(models) {
    const withData = models.filter((m) => m.homeStats && m.awayStats);
    const evaluate = (list) => {
      let best = null;
      list.forEach((m) => {
        m.picks.forEach((p) => {
          if (p.prob >= 0.50 && p.prob <= 0.70) {
            const score = p.prob + (m.homeStats && m.awayStats ? 0.03 : 0);
            if (!best || score > best.score) best = { model: m, pick: p, score };
          }
        });
      });
      return best;
    };
    let best = evaluate(withData);
    if (!best) best = evaluate(models);
    if (!best) {
      models.forEach((m) => {
        m.picks.forEach((p) => {
          if (p.odds >= 1.4 && (!best || p.prob > best.pick.prob)) best = { model: m, pick: p, score: p.prob };
        });
      });
    }
    if (!best) {
      models.forEach((m) => {
        m.picks.forEach((p) => {
          if (!best || p.prob > best.pick.prob) best = { model: m, pick: p, score: p.prob };
        });
      });
    }
    return best;
  }

  function buildStandardTicket(models, excludeKey) {
    const makeCands = (list, minOdds, maxOdds) => {
      const out = [];
      list.forEach((m) => {
        m.picks.forEach((p) => {
          if (p.odds >= minOdds && p.odds <= maxOdds) out.push({ model: m, pick: p });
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
    let cands = makeCands(without.length >= 4 ? without : models, 1.45, 2.45)
      .sort((a, b) => b.pick.prob - a.pick.prob);
    let res = run(cands);
    if (!res) {
      cands = makeCands(models, 1.30, 4.0).sort((a, b) => b.pick.prob - a.pick.prob);
      res = run(cands);
    }
    if (!res) {
      cands = makeCands(models, 1.30, 4.0).sort((a, b) => b.pick.odds - a.pick.odds);
      res = run(cands);
    }
    if (res) res.legs.sort((a, b) => String(a.model.fixture.time || '').localeCompare(String(b.model.fixture.time || '')));
    return res;
  }

  function buildLudiTicket(models) {
    const cands = [];
    models.forEach((m) => {
      const pre = m.pHome >= m.pAway
        ? { label: 'HT/FT 1/2 (preokret: domaćin vodi na poluvremenu, gost pobeđuje)', type: 'preokret', odds: m.htft12Odds }
        : { label: 'HT/FT 2/1 (preokret: gost vodi na poluvremenu, domaćin pobeđuje)', type: 'preokret', odds: m.htft21Odds };
      cands.push({ model: m, pick: pre });
      const five = m.picks.find((p) => p.key === '5+');
      if (five && five.odds >= 3 && five.odds <= 20) {
        cands.push({ model: m, pick: { label: five.label, type: 'pet', odds: five.odds } });
      }
      const two = m.picks.find((p) => p.key === '2');
      if (two && two.prob < 0.34 && two.odds >= 3 && two.odds <= 9) {
        cands.push({ model: m, pick: { label: two.label, type: 'gost', odds: two.odds } });
      }
    });
    const filtered = cands
      .filter((c) => c.pick.odds >= 3.5 && c.pick.odds <= 20)
      .sort((a, b) => b.pick.odds - a.pick.odds);
    const legs = [], used = {}, types = {};
    for (let i = 0; i < filtered.length && legs.length < 3; i++) {
      const c = filtered[i];
      if (used[c.model.fixture.key]) continue;
      if (legs.length > 0 && types[c.pick.type]) continue;
      legs.push(c); used[c.model.fixture.key] = true; types[c.pick.type] = true;
    }
    if (legs.length < 3) {
      for (let i = 0; i < filtered.length && legs.length < 3; i++) {
        const c = filtered[i];
        if (used[c.model.fixture.key]) continue;
        legs.push(c); used[c.model.fixture.key] = true;
      }
    }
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

  function tipCountText(n) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + ' tip';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' tipa';
    return n + ' tipova';
  }

  function singleCardHtml(single) {
    const f = single.model.fixture;
    const p = single.pick;
    return (
      '<article class="tip-card auto-card">' +
        '<div class="tip-top"><span class="auto-badge">Dnevni free tip</span>' +
          '<span class="tip-comp">' + esc(f.league || 'Takmičenje') + '</span></div>' +
        '<h3 class="tip-title">' + esc(f.home) + ' – ' + esc(f.away) + '</h3>' +
        '<div class="tip-pick"><div><span>Tip</span><strong>' + esc(p.label) + '</strong></div>' +
          '<div class="tip-odds"><span>Kvota</span><strong>' + p.odds.toFixed(2) + '</strong></div></div>' +
        '<p class="tip-analysis">' + esc(formatAnalysis(single.model, p)) + '</p>' +
        '<div class="tip-foot"><span class="tip-kickoff">' + CLOCK_ICON +
          esc(fmtKickoff(f.date, f.time)) + '</span>' +
          '<span class="tip-published">Automatski iz dnevne ponude</span></div>' +
      '</article>'
    );
  }

  function legsHtml(legs) {
    return legs.map((c) => {
      const f = c.model.fixture;
      const p = c.pick;
      return (
        '<div class="ticket-leg">' +
          '<div class="ticket-leg-head"><strong>' + esc(f.home) + ' – ' + esc(f.away) + '</strong>' +
            '<span class="ticket-leg-odds">' + p.odds.toFixed(2) + '</span></div>' +
          '<div class="ticket-leg-meta"><span>Tip: <b>' + esc(p.label) + '</b></span>' +
            '<span class="tip-kickoff">' + CLOCK_ICON + esc(fmtKickoff(f.date, f.time)) + '</span></div>' +
        '</div>'
      );
    }).join('');
  }

  function ticketCardHtml(title, badge, ticket, extraClass) {
    const first = ticket.legs[0].model.fixture;
    return (
      '<article class="tip-card ticket-card auto-card' + (extraClass ? ' ' + extraClass : '') + '">' +
        '<div class="tip-top"><span class="ticket-badge">' + esc(badge) + '</span>' +
          '<span class="tip-comp">' + tipCountText(ticket.legs.length) + '</span></div>' +
        '<h3 class="tip-title">' + esc(title) + '</h3>' +
        '<div class="ticket-legs">' + legsHtml(ticket.legs) + '</div>' +
        '<div class="ticket-total"><span>Ukupna kvota</span><strong>' + ticket.total.toFixed(2) + '</strong></div>' +
        '<div class="tip-foot"><span class="tip-kickoff">' + CLOCK_ICON +
          esc(fmtKickoff(first.date, first.time)) + '</span>' +
          '<span class="tip-published">Procenjene kvote</span></div>' +
      '</article>'
    );
  }

  /* ---------- Učitavanje i generisanje ---------- */

  async function generate() {
    const summary = JSON.parse(await getText(BASE + 'build_summary.json'));
    const leagues = Array.isArray(summary.leagues) ? summary.leagues : [];
    const season = summary.season || '2627';

    const fixtureSettled = await mapLimit(leagues, CONCURRENCY, async (league) => {
      const rows = parseCsv(await getText(BASE + league.folder + '/fixtures_' + season + '.csv'));
      return rows.map((x) => Object.assign({}, x, { league: league.league, folder: league.folder }));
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
    if (!fixtures.length) return { date: start, fixtures: [], models: [] };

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

    // Koliko često se dešava preokret HT/FT 1/2 i 2/1 (za procenu kvote na Ludom tiketu).
    let htTotal = 0, ht12 = 0, ht21 = 0;
    results.forEach((x) => {
      if (x.ht_home === '' || x.ht_away === '' || x.ht_home == null || x.ht_away == null) return;
      htTotal++;
      const hh = Number(x.ht_home), ha = Number(x.ht_away), fh = Number(x.ft_home), fa = Number(x.ft_away);
      if (hh > ha && fh < fa) ht12++;
      if (hh < ha && fh > fa) ht21++;
    });
    const smooth = (count) => (htTotal ? (count + 2) / (htTotal + 40) : 0.06);
    const htftRates = { p12: smooth(ht12), p21: smooth(ht21) };

    const models = fixtures.map((f) => buildModel(f, results, htftRates));
    const single = pickSingleTip(models);
    const ticket = single ? buildStandardTicket(models, single.model.fixture.key) : buildStandardTicket(models, null);
    const ludi = buildLudiTicket(models);
    return { date, fixtures, models, single, ticket, ludi };
  }

  function render(data) {
    const grid = byId('autoFreeGrid');
    const dateEl = byId('autoFreeDate');
    if (!grid) return;
    if (dateEl) dateEl.textContent = fmtDateSr(data.date);

    if (!data.fixtures || !data.fixtures.length) {
      grid.innerHTML = '<p class="auto-loading">Danas nema utakmica u dnevnoj ponudi za automatski izbor.</p>';
      return;
    }
    const parts = [];
    if (data.single) parts.push(singleCardHtml(data.single));
    if (data.ticket) parts.push(ticketCardHtml('Dnevni tiket', 'Tiket • kvota 5–10', data.ticket, ''));
    if (data.ludi) parts.push(ticketCardHtml('Ludi tiket (rizični tipovi)', 'Ludi tiket', data.ludi, 'is-ludi'));

    if (!parts.length) {
      grid.innerHTML = '<p class="auto-loading">Dnevna ponuda trenutno ne može da napravi izbor. Pokušaj ponovo kasnije.</p>';
      return;
    }
    grid.innerHTML = parts.join('');
  }

  function init() {
    const grid = byId('autoFreeGrid');
    if (!grid) return;
    grid.innerHTML = '<p class="auto-loading">Učitavam dnevnu ponudu i rezultate…</p>';
    generate().then(render).catch(() => {
      grid.innerHTML = '<p class="auto-loading">Dnevna ponuda trenutno nije dostupna. Proveri internet vezu i osveži stranu.</p>';
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

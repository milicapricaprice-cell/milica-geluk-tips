/* MILICA GELUK | Football Tips — analiza utakmica
 *
 * Za izabrani datum izdvaja utakmice sa 3+ gola, GG i GG u prvom poluvremenu,
 * prikazuje H2H susrete i proračun za izabrani meč (forma, prvo poluvreme,
 * Over/Under formula).
 *
 * Podaci se učitavaju u pregledaču iz javnih baza:
 *  - Open Matchday (raspored i rezultati tekuće sezone)
 *  - OpenFootball (arhiva pet glavnih evropskih liga za H2H)
 * Radi bez servera. Ne koristi Supabase i ne dira podatke sajta.
 */
(function () {
  'use strict';

  const BASE = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/';
  const ARCHIVE_BASE = 'https://raw.githubusercontent.com/openfootball/football.json/master/';
  const ARCHIVE_LEAGUES = [
    { code: 'en.1', name: 'Engleska – Premier League' },
    { code: 'de.1', name: 'Nemačka – Bundesliga' },
    { code: 'es.1', name: 'Španija – La Liga', from: 2012 },
    { code: 'it.1', name: 'Italija – Serie A', from: 2013 },
    { code: 'fr.1', name: 'Francuska – Ligue 1', from: 2014 }
  ];
  const CONCURRENCY = 14;
  const fetchCache = new Map();
  let lastState = null;

  const byId = (id) => document.getElementById(id);

  const norm = (value) => String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let value = '';
    let quoted = false;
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
    if (fetchCache.has(url)) return fetchCache.get(url);
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status + ' – ' + url);
    const text = await res.text();
    fetchCache.set(url, text);
    return text;
  }

  // Izvršava zadatke sa ograničenim brojem paralelnih zahteva.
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

  function samePair(a, b, c, d) {
    return (norm(a) === norm(c) && norm(b) === norm(d)) || (norm(a) === norm(d) && norm(b) === norm(c));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function emptyNode(html) {
    const t = document.createElement('div');
    t.innerHTML = html;
    return t.firstChild;
  }

  /* ---------- Tabovi i status utakmice ---------- */

  function selectTab(tab) {
    const bar = byId('anTabs');
    if (!bar || !tab) return;
    Array.from(bar.querySelectorAll('.an-tab')).forEach((btn) => {
      const active = btn === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      const panel = byId(btn.getAttribute('data-panel') || '');
      if (panel) panel.hidden = !active;
    });
  }

  function initTabs() {
    const bar = byId('anTabs');
    if (!bar) return;
    bar.addEventListener('click', (event) => {
      const tab = event.target.closest ? event.target.closest('.an-tab') : null;
      if (tab && bar.contains(tab)) selectTab(tab);
    });
    bar.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      const tabs = Array.from(bar.querySelectorAll('.an-tab'));
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      event.preventDefault();
      const next = tabs[(idx + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      selectTab(next);
    });
  }

  function setTabCount(outputId, count) {
    const bar = byId('anTabs');
    if (!bar) return;
    const badge = bar.querySelector('[data-count-for="' + outputId + '"]');
    if (badge) badge.textContent = typeof count === 'number' ? String(count) : '–';
  }

  function resetTabCounts() {
    document.querySelectorAll('#anTabs [data-count-for]').forEach((badge) => { badge.textContent = '–'; });
  }

  function fixtureResult(fixture) {
    if (!lastState) return null;
    const date = String(fixture.date || '').slice(0, 10);
    if (!date) return null;
    return lastState.history.find((x) => String(x.date || '').slice(0, 10) === date
      && samePair(fixture.home, fixture.away, x.home, x.away)
      && x.ft_home !== '' && x.ft_away !== '' && x.ft_home != null && x.ft_away != null) || null;
  }

  function fixtureStateHtml(fixture) {
    const res = fixtureResult(fixture);
    if (res) return '<span class="an-state an-state-done">Prošlo • ' + String(res.ft_home) + ':' + String(res.ft_away) + '</span>';
    return '<span class="an-state an-state-pending">Na čekanju</span>';
  }

  function belgradeDate() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const pick = (type) => (parts.find((p) => p.type === type) || {}).value || '';
    return pick('year') + '-' + pick('month') + '-' + pick('day');
  }

  function archiveSeasons() {
    const now = belgradeDate();
    const year = Number(now.slice(0, 4)) || new Date().getFullYear();
    const month = Number(now.slice(5, 7)) || 1;
    const startYear = month >= 7 ? year : year - 1;
    const seasons = [];
    for (let y = 2010; y <= startYear; y++) seasons.push(y + '-' + String(y + 1).slice(-2));
    return seasons;
  }

  function meetingTags(x, includeH1) {
    const tags = [];
    const hasHt = x.ht_home !== '' && x.ht_away !== undefined && x.ht_away !== '';
    if (hasHt) tags.push('poluvreme ' + x.ht_home + ':' + x.ht_away);
    if (Number(x.ft_home) + Number(x.ft_away) >= 3) tags.push('3+');
    if (Number(x.ft_home) > 0 && Number(x.ft_away) > 0) tags.push('GG');
    if (includeH1 && hasHt && Number(x.ht_home) > 0 && Number(x.ht_away) > 0) tags.push('H1 GG');
    return tags;
  }

  function byDateDesc(a, b) {
    return String(b.date || '').localeCompare(String(a.date || ''));
  }

  /* ---------- Prikaz rezultata ---------- */

  function renderHits(container, items, options) {
    clear(container);
    if (!items.length) {
      container.appendChild(el('p', 'an-empty', options.empty));
      return;
    }
    items.forEach((entry) => {
      const fixture = entry.fixture;
      const rows = entry.rows;
      const card = el('div', 'an-match is-clickable');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', 'Otvori statistiku za ' + fixture.home + ' – ' + fixture.away);
      const open = () => openDetails(fixture);
      card.addEventListener('click', open);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
      });
      card.appendChild(el('h4', '', fixture.home + ' – ' + fixture.away));
      card.appendChild(el('div', 'an-meta', (fixture.league || 'Takmičenje') + ' • ' + (fixture.date || '') + (fixture.time ? ' • ' + fixture.time : '')));
      card.appendChild(emptyNode(fixtureStateHtml(fixture)));
      rows.forEach((x) => card.appendChild(el('div', 'an-result', options.rowText(x))));
      card.appendChild(el('span', 'an-badge', options.badge(rows.length, entry)));
      card.appendChild(el('div', 'an-cue', 'Dodirni za kompletnu statistiku i H2H'));
      container.appendChild(card);
    });
  }

  function renderH2h(fixtures, history) {
    const box = byId('anH2h');
    if (!box) return;
    clear(box);
    if (!fixtures.length) {
      box.appendChild(el('p', 'an-empty', 'Za izabrani datum nema utakmica za prikaz H2H susreta.'));
      return;
    }
    fixtures.forEach((f) => {
      const meetings = history
        .filter((x) => samePair(f.home, f.away, x.home, x.away))
        .sort(byDateDesc);
      const card = el('div', 'an-match');
      card.appendChild(el('h4', '', f.home + ' – ' + f.away));
      card.appendChild(el('div', 'an-meta', 'Susret: ' + (f.date || '') + (f.time ? ' · ' + f.time : '') + ' · ' + (f.league || 'Takmičenje')));
      card.appendChild(emptyNode(fixtureStateHtml(f)));
      if (!meetings.length) {
        card.appendChild(el('p', 'an-empty', 'Nema pronađenih međusobnih rezultata u dostupnim bazama.'));
      } else {
        meetings.forEach((x) => {
          const tags = meetingTags(x, false);
          card.appendChild(el('div', 'an-result',
            (x.date || 'Datum nije naveden') + ': ' + x.home + ' ' + x.ft_home + ':' + x.ft_away + ' ' + x.away +
            (tags.length ? ' · ' + tags.join(' · ') : '')));
        });
        card.appendChild(el('span', 'an-badge', meetings.length + ' pronađenih H2H susreta'));
      }
      box.appendChild(card);
    });
  }

  function renderFixtures(fixtures) {
    const box = byId('anFixtures');
    if (!box) return;
    clear(box);
    fixtures.forEach((f) => {
      const btn = el('button', 'an-fixture-btn',
        f.home + ' – ' + f.away + ' · ' + (f.league || 'Takmičenje') + (f.time ? ' · ' + f.time : ''));
      btn.type = 'button';
      btn.appendChild(emptyNode(fixtureStateHtml(f)));
      btn.addEventListener('click', () => openDetails(f));
      box.appendChild(btn);
    });
  }

  /* ---------- Nizovi timova i H2H favorit ---------- */

  const STREAK_MIN = 5;
  const H2H_RECENT = 6;
  const DRAWS_RECENT = 10;
  const DRAWS_MIN_GAMES = 5;
  const DRAWS_MIN = 4;
  const UNDER_RECENT = 5;
  const UNDER_MIN_GAMES = 3;
  const UNDER_MAX_AVG = 1.0;

  function dedupeGames(list) {
    const seen = new Set();
    return list.filter((x) => {
      const key = [x.date || '', norm(x.home), norm(x.away), x.ft_home, x.ft_away].join('|');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function matchLineFor(x, team) {
    const isHome = norm(x.home) === norm(team);
    const own = Number(isHome ? x.ft_home : x.ft_away);
    const opp = Number(isHome ? x.ft_away : x.ft_home);
    const outcome = own > opp ? 'pobeda' : own < opp ? 'poraz' : 'nerešeno';
    return (x.date || 'Datum nije naveden') + ': ' + x.home + ' ' + x.ft_home + ':' + x.ft_away + ' ' + x.away + ' (' + outcome + ')';
  }

  function teamGames(fixture, team, history) {
    const key = norm(team);
    return dedupeGames(history.filter((x) => {
      if (fixture.date && x.date && String(x.date).slice(0, 10) >= String(fixture.date).slice(0, 10)) return false;
      return (norm(x.home) === key || norm(x.away) === key) && x.ft_home !== '' && x.ft_away !== '';
    })).sort(byDateDesc);
  }

  function teamStreak(fixture, team, history) {
    const key = norm(team);
    const games = teamGames(fixture, team, history);
    if (games.length < STREAK_MIN) return null;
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
    if (count < STREAK_MIN) return null;
    const rows = games.slice(0, Math.min(Math.max(count, H2H_RECENT), 10)).map((x) => matchLineFor(x, team));
    return { team: team, type: first, count: count, rows: rows };
  }

  function h2hFavorite(fixture, history) {
    const meetings = dedupeGames(history.filter((x) => samePair(fixture.home, fixture.away, x.home, x.away))).sort(byDateDesc);
    if (meetings.length < 3) return null;
    const recent = meetings.slice(0, H2H_RECENT);
    let homeWins = 0;
    let awayWins = 0;
    let draws = 0;
    recent.forEach((x) => {
      const homeIsFixtureHome = norm(x.home) === norm(fixture.home);
      const homeGoals = Number(x.ft_home);
      const awayGoals = Number(x.ft_away);
      const fixtureHomeGoals = homeIsFixtureHome ? homeGoals : awayGoals;
      const fixtureAwayGoals = homeIsFixtureHome ? awayGoals : homeGoals;
      if (fixtureHomeGoals > fixtureAwayGoals) homeWins++;
      else if (fixtureHomeGoals < fixtureAwayGoals) awayWins++;
      else draws++;
    });
    if (homeWins >= 3 && homeWins - awayWins >= 2) {
      return { team: fixture.home, wins: homeWins, losses: awayWins, draws: draws, total: recent.length, rows: recent };
    }
    if (awayWins >= 3 && awayWins - homeWins >= 2) {
      return { team: fixture.away, wins: awayWins, losses: homeWins, draws: draws, total: recent.length, rows: recent };
    }
    return null;
  }

  // Veliki prelazak (preokret): na poluvremenu je vodio jedan tim, a na kraju je pobedio drugi
  // (HT/FT 1/2 ili 2/1) u međusobnom susretu.
  function h2hComeback(fixture, history) {
    return dedupeGames(history.filter((x) => {
      if (!samePair(fixture.home, fixture.away, x.home, x.away)) return false;
      if (x.ht_home === '' || x.ht_away === '' || x.ht_home == null || x.ht_away == null) return false;
      if (x.ft_home === '' || x.ft_away === '') return false;
      const htH = Number(x.ht_home);
      const htA = Number(x.ht_away);
      const ftH = Number(x.ft_home);
      const ftA = Number(x.ft_away);
      return (htH > htA && ftH < ftA) || (htH < htA && ftH > ftA);
    })).sort(byDateDesc);
  }

  // Tim sa puno nerešenih: bar 4 nerešene u poslednjih do 10 utakmica (minimum 5 odigranih).
  function teamDraws(fixture, team, history) {
    const games = teamGames(fixture, team, history).slice(0, DRAWS_RECENT);
    if (games.length < DRAWS_MIN_GAMES) return null;
    const draws = games.filter((x) => Number(x.ft_home) === Number(x.ft_away)).length;
    if (draws < DRAWS_MIN) return null;
    return { team: team, draws: draws, total: games.length, rows: games.map((x) => matchLineFor(x, team)) };
  }

  // Under tim: tim prima u proseku 0-1 gol po utakmici u poslednjih do 5 mečeva (minimum 3).
  function teamUnder(fixture, team, history) {
    const games = teamGames(fixture, team, history).slice(0, UNDER_RECENT);
    if (games.length < UNDER_MIN_GAMES) return null;
    const key = norm(team);
    const conceded = games.reduce((sum, x) => sum + Number(norm(x.home) === key ? x.ft_away : x.ft_home), 0);
    const avg = conceded / games.length;
    if (avg > UNDER_MAX_AVG) return null;
    return { team: team, avg: avg, conceded: conceded, total: games.length, rows: games.map((x) => matchLineFor(x, team)) };
  }

  /* ---------- Detalji i proračun za jedan meč ---------- */

  function openDetails(fixture) {
    if (!lastState) return;
    const detail = byId('anDetail');
    const card = byId('anDetailCard');
    if (!detail || !card) return;
    const history = lastState.history;

    clear(detail);
    card.hidden = false;
    detail.appendChild(el('h3', '', 'Statistika: ' + fixture.home + ' – ' + fixture.away));
    detail.appendChild(el('div', 'an-meta', 'Susret: ' + (fixture.date || '') + (fixture.time ? ' · ' + fixture.time : '') + ' · ' + (fixture.league || 'Takmičenje')));

    // Forma se gleda pre datuma ovog meča: domaćin kod kuće, gost u gostima.
    const beforeDate = history.filter((x) => !fixture.date || !x.date || String(x.date).slice(0, 10) < String(fixture.date).slice(0, 10));
    const homeGames = beforeDate
      .filter((x) => norm(x.home) === norm(fixture.home) && x.ft_home !== '' && x.ft_away !== '')
      .sort(byDateDesc).slice(0, 5);
    const awayGames = beforeDate
      .filter((x) => norm(x.away) === norm(fixture.away) && x.ft_home !== '' && x.ft_away !== '')
      .sort(byDateDesc).slice(0, 5);

    const average = (arr, key) => (arr.length ? arr.reduce((sum, x) => sum + Number(x[key]), 0) / arr.length : null);
    const num = (value) => value.toFixed(2).replace('.', ',');

    const stats = el('div', 'an-block');
    stats.appendChild(el('h4', '', 'OVER / UNDER – formula iz poslednjih 5 utakmica'));

    const homeScored = average(homeGames, 'ft_home');
    const homeConceded = average(homeGames, 'ft_away');
    const awayScored = average(awayGames, 'ft_away');
    const awayConceded = average(awayGames, 'ft_home');

    stats.appendChild(el('p', '', 'Domaćin – poslednjih ' + homeGames.length + ' utakmica kod kuće:'));
    stats.appendChild(el('p', '', 'Postignuti golovi: ' + (homeScored === null ? 'nema dovoljno podataka' : num(homeScored)) + ' gola po utakmici (' + homeGames.length + ' utakmica)'));
    stats.appendChild(el('p', '', 'Primljeni golovi: ' + (homeConceded === null ? 'nema dovoljno podataka' : num(homeConceded)) + ' gola po utakmici (' + homeGames.length + ' utakmica)'));

    const homeHtGames = homeGames.filter((x) => x.ht_home !== '' && x.ht_away !== '');
    const homeHtWins = homeHtGames.filter((x) => Number(x.ht_home) > Number(x.ht_away)).length;
    const htRate = homeHtGames.length ? (homeHtWins / homeHtGames.length) * 100 : null;
    const htBox = el('div', 'an-ht');
    htBox.appendChild(el('strong', '', 'PRVO POLUVREME – domaćin kod kuće'));
    htBox.appendChild(el('p', 'an-ht-info', htRate === null
      ? 'Nema dostupnih rezultata na poluvremenu za domaće utakmice ovog tima.'
      : 'Domaćin je vodio na poluvremenu u ' + homeHtWins + ' od ' + homeHtGames.length + ' utakmica (' + htRate.toFixed(0) + '%).'));
    htBox.appendChild(el('p', 'an-sub', 'Ovo pokazuje koliko često je domaćin bio u vođstvu na poluvremenu u poslednjih do 5 domaćih utakmica. Računaju se samo utakmice za koje postoji rezultat poluvremena.'));
    homeHtGames.forEach((x) => {
      const state = Number(x.ht_home) > Number(x.ht_away) ? 'vodio na poluvremenu'
        : Number(x.ht_home) === Number(x.ht_away) ? 'nerešeno na poluvremenu' : 'gubio na poluvremenu';
      htBox.appendChild(el('div', 'an-ht-line', (x.date || 'Datum nije naveden') + ' – ' + x.ht_home + ':' + x.ht_away + ' (' + state + ')'));
    });
    stats.appendChild(htBox);

    stats.appendChild(el('p', '', 'Gost – poslednjih ' + awayGames.length + ' utakmica u gostima:'));
    stats.appendChild(el('p', '', 'Postignuti golovi: ' + (awayScored === null ? 'nema dovoljno podataka' : num(awayScored)) + ' gola po utakmici (' + awayGames.length + ' utakmica)'));
    stats.appendChild(el('p', '', 'Primljeni golovi: ' + (awayConceded === null ? 'nema dovoljno podataka' : num(awayConceded)) + ' gola po utakmici (' + awayGames.length + ' utakmica)'));

    const awayHtGames = awayGames.filter((x) => x.ht_home !== '' && x.ht_away !== '');
    const awayHtWins = awayHtGames.filter((x) => Number(x.ht_away) > Number(x.ht_home)).length;
    const awayHtDraws = awayHtGames.filter((x) => Number(x.ht_away) === Number(x.ht_home)).length;
    const awayHtLosses = awayHtGames.filter((x) => Number(x.ht_away) < Number(x.ht_home)).length;
    const awayHtBox = el('div', 'an-ht');
    awayHtBox.appendChild(el('strong', '', 'PRVO POLUVREME – gost u gostima'));
    awayHtBox.appendChild(el('p', 'an-ht-info', awayHtGames.length
      ? 'Gost je vodio u ' + awayHtWins + ', igrao nerešeno u ' + awayHtDraws + ', a gubio u ' + awayHtLosses + ' od ' + awayHtGames.length + ' utakmica na poluvremenu.'
      : 'Nema dostupnih rezultata na poluvremenu za gostujuće utakmice ovog tima.'));
    awayHtBox.appendChild(el('p', 'an-sub', 'Prikazuje kako se gost ponašao na poluvremenu u poslednjih do 5 utakmica na gostujućem terenu. Računaju se samo utakmice za koje postoji rezultat poluvremena.'));
    awayHtGames.forEach((x) => {
      const state = Number(x.ht_away) > Number(x.ht_home) ? 'gost vodio na poluvremenu'
        : Number(x.ht_away) === Number(x.ht_home) ? 'nerešeno na poluvremenu' : 'gost gubio na poluvremenu';
      awayHtBox.appendChild(el('div', 'an-ht-line', (x.date || 'Datum nije naveden') + ' – ' + x.ht_home + ':' + x.ht_away + ' (' + state + ')'));
    });
    stats.appendChild(awayHtBox);

    if (homeGames.length && awayGames.length) {
      const lower = homeConceded + awayScored;
      const upper = homeScored + awayConceded;
      const result = (lower + upper) / 2;
      const calc = el('div', 'an-formula');
      calc.appendChild(el('h4', '', 'PRORAČUN – Over / Under 2,5'));
      calc.appendChild(el('p', '', 'Manje vrednosti: ' + num(homeConceded) + ' + ' + num(awayScored) + ' = ' + num(lower)));
      calc.appendChild(el('p', '', 'Veće vrednosti: ' + num(homeScored) + ' + ' + num(awayConceded) + ' = ' + num(upper)));
      calc.appendChild(el('p', '', 'Srednja vrednost: (' + num(lower) + ' + ' + num(upper) + ') / 2 = ' + num(result)));
      const verdict = result > 2.7 ? 'Rezultat iznad 2,7 – po ovoj formuli OVER 2.5.'
        : result < 2.3 ? 'Rezultat ispod 2,3 – po ovoj formuli UNDER 2.5.'
          : 'Rezultat između 2,3 i 2,7 – rizična zona, najbolje preskočiti.';
      calc.appendChild(el('p', 'an-verdict', verdict));
      stats.appendChild(calc);
    } else {
      stats.appendChild(el('p', '', 'Nema dovoljno dostupnih rezultata za obračun formule. Potrebno je do 5 domaćih utakmica domaćina i do 5 gostujućih utakmica gosta; prosek se računa samo iz pronađenih utakmica.'));
    }
    detail.appendChild(stats);

    const meetings = history
      .filter((x) => samePair(fixture.home, fixture.away, x.home, x.away))
      .sort(byDateDesc);
    if (!meetings.length) {
      detail.appendChild(el('p', 'an-hint', 'U dostupnim bazama nisu pronađeni međusobni rezultati za ovaj par. To ne znači da se klubovi ranije nisu sastajali.'));
    } else {
      detail.appendChild(el('h4', '', 'Međusobni susreti (H2H)'));
      detail.appendChild(el('p', 'an-hint', 'Dodatno: pronađeno ' + meetings.length + ' međusobnih utakmica u dostupnim bazama (ovo nije deo Over/Under formule).'));
      const list = el('div', 'an-block');
      meetings.forEach((x) => {
        const tags = meetingTags(x, true);
        list.appendChild(el('div', 'an-result',
          (x.date || 'Datum nije naveden') + ': ' + x.home + ' ' + x.ft_home + ':' + x.ft_away + ' ' + x.away +
          (tags.length ? ' · ' + tags.join(' · ') : '')));
      });
      detail.appendChild(list);
    }
    if (detail.scrollIntoView) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- Učitavanje i obrada ---------- */

  function resetOutputs() {
    const card = byId('anDetailCard');
    const detail = byId('anDetail');
    if (card) card.hidden = true;
    if (detail) clear(detail);
    lastState = null;
  }

  async function run() {
    const btn = byId('anRun');
    const statusEl = byId('anStatus');
    const dateInput = byId('anDate');
    const outThree = byId('anThree');
    const outGg = byId('anGg');
    const outHtgg = byId('anHtgg');
    const outStreaks = byId('anStreaks');
    const outH2hFav = byId('anH2hFav');
    const outComeback = byId('anComeback');
    const outDraws = byId('anDraws');
    const outUnder = byId('anUnder');
    const fixtureBox = byId('anFixtures');
    const h2hOut = byId('anH2h');
    if (!btn || !statusEl || !dateInput) return;
    const date = dateInput.value;
    if (!date) { statusEl.textContent = 'Izaberi datum.'; return; }
    const windowDate = byId('anWindowDate');
    if (windowDate) windowDate.textContent = date.split('-').reverse().join('.') + '.';

    resetOutputs();
    resetTabCounts();
    btn.disabled = true;
    statusEl.textContent = '1/3 Učitavam spisak takmičenja…';
    if (outThree) outThree.textContent = 'Učitavam i obrađujem utakmice…';
    if (outGg) outGg.textContent = 'Učitavam…';
    if (outHtgg) outHtgg.textContent = 'Učitavam…';
    if (outStreaks) outStreaks.textContent = 'Učitavam…';
    if (outH2hFav) outH2hFav.textContent = 'Učitavam…';
    if (outComeback) outComeback.textContent = 'Učitavam…';
    if (outDraws) outDraws.textContent = 'Učitavam…';
    if (outUnder) outUnder.textContent = 'Učitavam…';
    if (fixtureBox) fixtureBox.textContent = 'Učitavam…';
    if (h2hOut) h2hOut.textContent = 'Učitavam…';

    try {
      const summary = JSON.parse(await getText(BASE + 'build_summary.json'));
      const leagues = Array.isArray(summary.leagues) ? summary.leagues : [];
      const season = summary.season || '2627';
      statusEl.textContent = '1/3 Pronađeno ' + leagues.length + ' takmičenja. Učitavam rasporede…';

      const fixtureSettled = await mapLimit(leagues, CONCURRENCY, async (league) => {
        const rows = parseCsv(await getText(BASE + league.folder + '/fixtures_' + season + '.csv'));
        return rows
          .filter((x) => (x.date || '').slice(0, 10) === date)
          .map((x) => Object.assign({}, x, { league: league.league, folder: league.folder }));
      });
      const fixtures = fixtureSettled.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
      const failedFixtures = fixtureSettled.filter((x) => x.status === 'rejected').length;

      if (!fixtures.length) {
        ['anThree', 'anGg', 'anHtgg', 'anStreaks', 'anH2hFav', 'anComeback', 'anDraws', 'anUnder', 'anFixtures', 'anH2h'].forEach((id) => setTabCount(id, 0));
        if (outThree) outThree.textContent = 'Nema utakmica za izabrani datum u rasporedu ove baze.';
        if (outGg) outGg.textContent = 'Nema utakmica za izabrani datum.';
        if (outHtgg) outHtgg.textContent = 'Nema utakmica za izabrani datum.';
        if (outStreaks) outStreaks.textContent = 'Nema utakmica za izabrani datum.';
        if (outH2hFav) outH2hFav.textContent = 'Nema utakmica za izabrani datum.';
        if (outComeback) outComeback.textContent = 'Nema utakmica za izabrani datum.';
        if (outDraws) outDraws.textContent = 'Nema utakmica za izabrani datum.';
        if (outUnder) outUnder.textContent = 'Nema utakmica za izabrani datum.';
        if (fixtureBox) fixtureBox.textContent = 'Nema utakmica za izabrani datum.';
        if (h2hOut) h2hOut.textContent = 'Nema utakmica za izabrani datum.';
        statusEl.textContent = 'Završeno. Učitano ' + (leagues.length - failedFixtures) + '/' + leagues.length +
          ' takmičenja; ' + failedFixtures + ' rasporeda nije dostupno.';
        return;
      }

      statusEl.textContent = '2/3 Pronađeno ' + fixtures.length + ' utakmica. Proveravam prethodne međusobne rezultate…';
      const names = new Set();
      fixtures.forEach((f) => { names.add(norm(f.home)); names.add(norm(f.away)); });
      const involvesTeam = (x) => names.has(norm(x.home)) || names.has(norm(x.away));

      // Rezultati tekuće sezone (Open Matchday).
      const currentSettled = await mapLimit(leagues, CONCURRENCY, async (league) => {
        const rows = parseCsv(await getText(BASE + league.folder + '/results_' + season + '.csv'));
        return rows
          .map((x) => Object.assign({}, x, {
            ht_home: x.ht_home != null && x.ht_home !== '' ? x.ht_home : (x.half_time_home || x.htHome || ''),
            ht_away: x.ht_away != null && x.ht_away !== '' ? x.ht_away : (x.half_time_away || x.htAway || ''),
            league: league.league,
            source: 'Open Matchday'
          }))
          .filter((x) => x.ft_home !== '' && x.ft_away !== '' && involvesTeam(x));
      });
      const currentHistory = currentSettled.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
      const failedResults = currentSettled.filter((x) => x.status === 'rejected').length;

      // Arhiva (OpenFootball) za H2H i formu u glavnim evropskim ligama.
      const seasons = archiveSeasons();
      const archiveTasks = [];
      ARCHIVE_LEAGUES.forEach((league) => {
        // Neke starije sezone ne postoje u arhivi, pa ih preskačemo unapred.
        seasons.filter((s) => Number(s.slice(0, 4)) >= (league.from || 2010)).forEach((s) => archiveTasks.push({
          url: ARCHIVE_BASE + s + '/' + league.code + '.json',
          league: league.name
        }));
      });
      statusEl.textContent = '2/3 Učitavam istorijsku arhivu (glavne evropske lige, od 2010. godine)…';
      const archiveSettled = await mapLimit(archiveTasks, CONCURRENCY, async (task) => {
        const data = JSON.parse(await getText(task.url));
        const matches = (data.matches || []).filter((m) => m.score && m.score.ft && m.score.ft.length === 2);
        return matches
          .map((m) => ({
            date: m.date, home: m.team1, away: m.team2,
            ft_home: m.score.ft[0], ft_away: m.score.ft[1],
            ht_home: (m.score.ht && m.score.ht.length === 2) ? m.score.ht[0] : '',
            ht_away: (m.score.ht && m.score.ht.length === 2) ? m.score.ht[1] : '',
            league: task.league, source: 'OpenFootball'
          }))
          .filter((x) => involvesTeam(x));
      });
      const archiveHistory = archiveSettled.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
      const failedArchive = archiveSettled.filter((x) => x.status === 'rejected').length;

      const history = currentHistory.concat(archiveHistory);
      lastState = { fixtures, history, date };

      // H2H pregled za svaku utakmicu izabranog datuma.
      renderH2h(fixtures, history);
      renderFixtures(fixtures);
      setTabCount('anFixtures', fixtures.length);
      setTabCount('anH2h', fixtures.length);

      // Izdvajanje parova: 3+, GG i GG prvo poluvreme (H1 GG).
      const hits = [];
      const ggHits = [];
      const htGgHits = [];
      const streakHits = [];
      const favHits = [];
      const comebackHits = [];
      const drawHits = [];
      const underHits = [];
      fixtures.forEach((f) => {
        const h = history.filter((x) => samePair(f.home, f.away, x.home, x.away));
        const qualifying = h.filter((x) => Number(x.ft_home) + Number(x.ft_away) >= 3).sort(byDateDesc);
        const gg = h.filter((x) => Number(x.ft_home) > 0 && Number(x.ft_away) > 0).sort(byDateDesc);
        const htgg = h.filter((x) => x.ht_home !== '' && x.ht_away !== '' && Number(x.ht_home) > 0 && Number(x.ht_away) > 0).sort(byDateDesc);
        if (qualifying.length) hits.push({ fixture: f, rows: qualifying });
        if (gg.length) ggHits.push({ fixture: f, rows: gg });
        if (htgg.length) htGgHits.push({ fixture: f, rows: htgg });
        const streaks = [f.home, f.away].map((team) => teamStreak(f, team, history)).filter(Boolean);
        if (streaks.length) {
          streakHits.push({ fixture: f, rows: streaks.reduce((all, s) => all.concat(s.rows), []), streaks: streaks });
        }
        const fav = h2hFavorite(f, history);
        if (fav) {
          favHits.push({
            fixture: f,
            rows: fav.rows.map((x) => (x.date || 'Datum nije naveden') + ': ' + x.home + ' ' + x.ft_home + ':' + x.ft_away + ' ' + x.away),
            favorite: fav
          });
        }
        const comeback = h2hComeback(f, history);
        if (comeback.length) comebackHits.push({ fixture: f, rows: comeback });
        const drawTeams = [f.home, f.away].map((team) => teamDraws(f, team, history)).filter(Boolean);
        if (drawTeams.length) {
          drawHits.push({ fixture: f, rows: drawTeams.reduce((all, d) => all.concat(d.rows), []), drawTeams: drawTeams });
        }
        const underTeams = [f.home, f.away].map((team) => teamUnder(f, team, history)).filter(Boolean);
        if (underTeams.length) {
          underHits.push({ fixture: f, rows: underTeams.reduce((all, u) => all.concat(u.rows), []), underTeams: underTeams });
        }
      });

      if (outThree) {
        renderHits(outThree, hits, {
          empty: 'Nije pronađen nijedan par sa H2H utakmicom od 3+ gola u dostupnoj bazi.',
          rowText: (x) => (x.date || 'Datum nije naveden') + ': ' + x.home + ' ' + x.ft_home + ':' + x.ft_away + ' ' + x.away +
            '  (' + (Number(x.ft_home) + Number(x.ft_away)) + ' gola)',
          badge: (n) => n + ' pronađenih H2H utakmica 3+'
        });
        setTabCount('anThree', hits.length);
      }
      if (outGg) {
        renderHits(outGg, ggHits, {
          empty: 'Nije pronađen nijedan par sa H2H utakmicom u kojoj su oba tima dala gol.',
          rowText: (x) => (x.date || 'Datum nije naveden') + ': ' + x.home + ' ' + x.ft_home + ':' + x.ft_away + ' ' + x.away + ' (GG)',
          badge: (n) => n + ' pronađenih GG utakmica'
        });
        setTabCount('anGg', ggHits.length);
      }
      if (outHtgg) {
        renderHits(outHtgg, htGgHits, {
          empty: 'Nema pronađenih H2H utakmica sa GG u prvom poluvremenu u dostupnim podacima. Napomena: mnogi izvori ne čuvaju rezultat na poluvremenu.',
          rowText: (x) => (x.date || 'Datum nije naveden') + ': poluvreme ' + x.home + ' ' + x.ht_home + ':' + x.ht_away + ' ' + x.away + ' (GG na poluvremenu) • kraj ' + x.ft_home + ':' + x.ft_away,
          badge: (n) => n + ' pronađenih H1 GG utakmica'
        });
        setTabCount('anHtgg', htGgHits.length);
      }

      if (outStreaks) {
        renderHits(outStreaks, streakHits, {
          empty: 'Nije pronađen nijedan tim sa nizom od bar 5 pobeda ili poraza pred izabrani datum.',
          rowText: (x) => x,
          badge: (n, entry) => entry.streaks.map((s) => s.team + ' – ' + s.count + (s.type === 'win' ? ' pobeda u nizu' : ' poraza u nizu')).join(' • ')
        });
        setTabCount('anStreaks', streakHits.length);
      }
      if (outH2hFav) {
        renderHits(outH2hFav, favHits, {
          empty: 'Nije pronađen nijedan par sa jasnim H2H favoritom u dostupnim podacima.',
          rowText: (x) => x,
          badge: (n, entry) => {
            const fav = entry.favorite;
            return fav.team + ' – H2H favorit (' + fav.wins + ' pobeda od ' + fav.total + ' poslednjih susreta)';
          }
        });
        setTabCount('anH2hFav', favHits.length);
      }

      if (outComeback) {
        renderHits(outComeback, comebackHits, {
          empty: 'Nije pronađen nijedan par sa H2H preokretom na poluvremenu (HT/FT 1/2 ili 2/1) u dostupnim podacima.',
          rowText: (x) => (x.date || 'Datum nije naveden') + ': ' + x.home + ' ' + x.ft_home + ':' + x.ft_away + ' ' + x.away +
            ' (poluvreme ' + x.ht_home + ':' + x.ht_away + ' – preokret)',
          badge: (n) => n + ' H2H preokreta (HT/FT 1/2 ili 2/1)'
        });
        setTabCount('anComeback', comebackHits.length);
      }
      if (outDraws) {
        renderHits(outDraws, drawHits, {
          empty: 'Nije pronađen nijedan tim sa bar 4 nerešene u poslednjih do 10 utakmica (minimum 5 odigranih).',
          rowText: (x) => x,
          badge: (n, entry) => entry.drawTeams.map((d) => d.team + ' – ' + d.draws + ' nerešenih u poslednjih ' + d.total + ' utakmica').join(' • ')
        });
        setTabCount('anDraws', drawHits.length);
      }
      if (outUnder) {
        renderHits(outUnder, underHits, {
          empty: 'Nije pronađen nijedan tim koji u poslednjih do 5 utakmica prima u proseku 0-1 gol po meču (minimum 3 odigrane).',
          rowText: (x) => x,
          badge: (n, entry) => entry.underTeams.map((u) => u.team + ' – prima ' + u.avg.toFixed(2).replace('.', ',') + ' gola po utakmici (' + u.total + ' meča)').join(' • ')
        });
        setTabCount('anUnder', underHits.length);
      }

      const warnings = (failedFixtures || failedResults || failedArchive)
        ? '\nUpozorenje: ' + failedFixtures + ' rasporeda, ' + failedResults + ' tekućih rezultata i ' + failedArchive + ' arhivskih fajlova nisu bili dostupni.'
        : '';
      const lastSeason = seasons[seasons.length - 1] || '2026-27';
      statusEl.textContent = '3/3 Završeno. Raspored: ' + fixtures.length + ' utakmica. Prikazano: ' + hits.length +
        ' parova 3+, ' + ggHits.length + ' GG parova, ' + htGgHits.length + ' H1 GG parova, ' + streakHits.length +
        ' parova sa nizom tima, ' + favHits.length + ' H2H favorita, ' + comebackHits.length + ' parova sa velikim prelazom, ' +
        drawHits.length + ' parova sa timom koji igra puno nerešenih i ' + underHits.length + ' Under parova. H2H pregled prikazan za ' + fixtures.length + ' parova.\n' +
        'Istorijski rezultati: ' + archiveHistory.length + ' pronađenih zapisa iz arhive + ' + currentHistory.length + ' iz tekuće baze.\n' +
        'Arhiva pokriva Englesku, Nemačku, Španiju, Italiju i Francusku od 2010/11. do ' + lastSeason + '; ostale lige imaju samo dostupne rezultate iz tekuće baze.' +
        warnings +
        '\nPrikazani parovi 3+ imaju najmanje jedan H2H susret sa 3 ili više golova. Podaci nisu potpuna svetska istorija. GG znači da su oba tima postigla najmanje po jedan gol. GG prvo poluvreme (H1 GG) prikazuje samo utakmice za koje je izvor sačuvao rezultat na poluvremenu; takvih podataka može biti manje.';
    } catch (err) {
      const message = err && err.message ? err.message : String(err);
      resetTabCounts();
      statusEl.textContent = 'Greška pri učitavanju podataka: ' + message + '\nProveri internet vezu i pokušaj ponovo.';
      if (outThree) outThree.textContent = 'Pretraga nije završena.';
      if (outGg) outGg.textContent = 'Pretraga nije završena.';
      if (outHtgg) outHtgg.textContent = 'Pretraga nije završena.';
      if (outStreaks) outStreaks.textContent = 'Pretraga nije završena.';
      if (outH2hFav) outH2hFav.textContent = 'Pretraga nije završena.';
      if (outComeback) outComeback.textContent = 'Pretraga nije završena.';
      if (outDraws) outDraws.textContent = 'Pretraga nije završena.';
      if (outUnder) outUnder.textContent = 'Pretraga nije završena.';
      if (fixtureBox) fixtureBox.textContent = 'Pretraga nije završena.';
      if (h2hOut) h2hOut.textContent = 'Pretraga nije završena.';
    } finally {
      btn.disabled = false;
    }
  }

  function init() {
    const dateInput = byId('anDate');
    if (!dateInput) return;
    if (!dateInput.value) dateInput.value = belgradeDate();
    const btn = byId('anRun');
    if (btn) btn.addEventListener('click', run);
    initTabs();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

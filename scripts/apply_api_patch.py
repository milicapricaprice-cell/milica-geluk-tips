import pathlib

p = pathlib.Path('dnevna.js')
s = p.read_text(encoding='utf-8')

reps = []
reps.append((
"""  const BASE = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/';
  const CONCURRENCY = 14;""",
"""  const BASE = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/';
  const API_RESULTS_URL = './rezultati-api.json';
  const VOID_STATUS = { PST: 1, CANC: 1, ABD: 1, AWD: 1, WO: 1, INTR: 1 };
  const CONCURRENCY = 14;"""
))

reps.append((
"""  function loadResultsForOffers(offers) {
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
    return mapLimit(Object.keys(need), Math.min(CONCURRENCY, 6), async (key) => {
      const item = need[key];
      const rows = parseCsv(await getText(BASE + item.folder + '/results_' + item.season + '.csv'));
      return {
        folder: item.folder,
        rows: rows.filter((x) => x.ft_home !== '' && x.ft_away !== '' && x.ft_home != null && x.ft_away != null)
      };
    }).then((settled) => settled.filter((x) => x.status === 'fulfilled').map((x) => x.value));
  }

  function buildResultsIndex(settled) {
    const index = new Map();
    settled.forEach((item) => {
      (item.rows || []).forEach((r) => {
        const key = item.folder + '|' + norm(r.home) + '|' + norm(r.away);
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(r);
      });
    });
    return index;
  }""",
"""  async function loadApiResults() {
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
  }"""
))

reps.append((
"""  function resolveLegOutcomes(legs, index, isLudi) {
    return legs.map((leg) => {
      const r = findResult(index, leg.match);
      if (!r) return 'na cekanju';
      const parts = isLudi ? (leg.parts || []) : [leg.market];""",
"""  function resolveLegOutcomes(legs, index, isLudi) {
    return legs.map((leg) => {
      const r = findResult(index, leg.match);
      if (!r) return 'na cekanju';
      if (isVoidResult(r)) return 'vraceno';
      const parts = isLudi ? (leg.parts || []) : [leg.market];"""
))

reps.append((
"""  function scoreText(r) {
    if (!r) return '';
    const h = r.ft_home, a = r.ft_away;
    if (h === '' || a === '' || h == null || a == null) return '';
    return String(h) + ':' + String(a);
  }

  function computeOutcomes(offer, index, backfillOnly) {
    const outcomes = Object.assign({}, offer.outcomes || {});
    if (offer.single_tip) {
      const r = findResult(index, offer.single_tip.match);
      if (r) {
        if (!backfillOnly) {
          const v = marketResult(offer.single_tip.market, r);
          outcomes.single = v === true ? 'dobitak' : v === false ? 'gubitak' : 'vraceno';
        }
        const sc = scoreText(r);
        if (sc) outcomes.singleScore = sc;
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
    }
    if (offer.ludi_ticket) {
      const legOut = resolveLegOutcomes(offer.ludi_ticket.legs || [], index, true);
      if (!backfillOnly) {
        const nextLudi = legsOutcomeFromLegs(legOut);
        if (nextLudi !== 'na cekanju' || !outcomes.ludi || outcomes.ludi === 'na cekanju') outcomes.ludi = nextLudi;
      }
      if (!Array.isArray(outcomes.ludiLegs) || outcomes.ludiLegs.length !== legOut.length) outcomes.ludiLegs = legOut;
    }""",
"""  function scoreText(r) {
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
    }"""
))

reps.append((
"""    const pending = offers.filter((o) => {
      if (!o || !o.id || String(o.offer_date) > today) return false;
      const out = o.outcomes || {};
      const missingLegs = (o.standard_ticket && !Array.isArray(out.ticketLegs)) ||
        (o.ludi_ticket && !Array.isArray(out.ludiLegs));
      const missingScore = Boolean(o.single_tip && out.single && out.single !== 'na cekanju' && !out.singleScore);
      return !o.resolved || missingLegs || missingScore;
    });""",
"""    const recent = addDaysStr(today, -2);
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
    });"""
))

for old, new in reps:
    assert s.count(old) == 1, 'nije nadjeno tacno jednom: ' + old[:60]
    s = s.replace(old, new, 1)
p.write_text(s, encoding='utf-8')

h = pathlib.Path('index.html')
t = h.read_text(encoding='utf-8')
old_html = '<script src="./dnevna.js?v=15"></script>'
assert t.count(old_html) == 1, 'dnevna.js?v=15 nije nadjen'
h.write_text(t.replace(old_html, '<script src="./dnevna.js?v=16"></script>', 1), encoding='utf-8')
print('PATCH_OK')

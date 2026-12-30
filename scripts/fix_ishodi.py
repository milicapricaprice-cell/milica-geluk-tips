p = 'dnevna.js'
s = open(p, encoding='utf-8').read()
old = """    if (offer.single_tip && !backfillOnly) {
      const r = findResult(index, offer.single_tip.match);
      const v = r ? marketResult(offer.single_tip.market, r) : null;
      outcomes.single = v === true ? 'dobitak' : v === false ? 'gubitak' : (r ? 'vraceno' : 'na cekanju');
    }
    if (offer.standard_ticket) {
      const legOut = resolveLegOutcomes(offer.standard_ticket.legs || [], index, false);
      if (!backfillOnly) outcomes.ticket = legsOutcomeFromLegs(legOut);
      if (!Array.isArray(outcomes.ticketLegs) || outcomes.ticketLegs.length !== legOut.length) outcomes.ticketLegs = legOut;
    }
    if (offer.ludi_ticket) {
      const legOut = resolveLegOutcomes(offer.ludi_ticket.legs || [], index, true);
      if (!backfillOnly) outcomes.ludi = legsOutcomeFromLegs(legOut);
      if (!Array.isArray(outcomes.ludiLegs) || outcomes.ludiLegs.length !== legOut.length) outcomes.ludiLegs = legOut;
    }"""
new = """    if (offer.single_tip && !backfillOnly) {
      const r = findResult(index, offer.single_tip.match);
      if (r) {
        const v = marketResult(offer.single_tip.market, r);
        outcomes.single = v === true ? 'dobitak' : v === false ? 'gubitak' : 'vraceno';
      } else if (!outcomes.single || outcomes.single === 'na cekanju') {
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
    }"""
if old in s:
    s = s.replace(old, new)
elif new not in s:
    raise SystemExit('old block not found')
open(p, 'w', encoding='utf-8').write(s)
h = 'index.html'
t = open(h, encoding='utf-8').read()
if './dnevna.js?v=13' in t:
    t = t.replace('./dnevna.js?v=13', './dnevna.js?v=14')
open(h, 'w', encoding='utf-8').write(t)
print('patched')

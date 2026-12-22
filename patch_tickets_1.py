# -*- coding: utf-8 -*-
# Patch 1/2: app.js — VIP tiket (2 tipa)
import io

def patch(path, pairs):
    s = io.open(path, encoding='utf-8').read()
    for old, new in pairs:
        n = s.count(old)
        if n != 1:
            raise SystemExit('%s: expected 1 match, got %d for: %r' % (path, n, old[:80]))
        s = s.replace(old, new)
    io.open(path, 'w', encoding='utf-8').write(s)

app = []

# 1. state
app.append((r'''    vipTips: [],
    adminTips: [],''', r'''    vipTips: [],
    vipTickets: [],
    adminTips: [],
    adminTickets: [],'''))

# 2. supa: fetchVipTickets / fetchAllTickets
app.append((r'''    async fetchAllTips() {
      const rows = await supaRest('tips?select=*&order=created_at.desc');''', r'''    async fetchVipTickets() {
      // RLS vraća VIP tikete samo članovima sa aktivnom članarinom i adminima.
      const rows = await supaRest('vip_tickets?select=*&status=eq.published&order=created_at.desc');
      return Array.isArray(rows) ? rows : [];
    },

    async fetchAllTickets() {
      const rows = await supaRest('vip_tickets?select=*&order=created_at.desc');
      return Array.isArray(rows) ? rows : [];
    },

    async fetchAllTips() {
      const rows = await supaRest('tips?select=*&order=created_at.desc');'''))

# 3. supa: saveVipTicket / deleteVipTicket
app.append((r'''    async fetchProfiles() {
      const rows = await supaRest('profiles?select=*&order=created_at.desc');''', r'''    async saveVipTicket(payload, id) {
      const clean = Object.assign({}, payload, {
        leg1_odds: Number(payload.leg1_odds),
        leg2_odds: Number(payload.leg2_odds),
        total_odds: Number(payload.total_odds)
      });
      if (id) {
        const rows = await supaRest(`vip_tickets?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: clean,
          headers: { Prefer: 'return=representation' }
        });
        return Array.isArray(rows) ? rows[0] : rows;
      }
      const rows = await supaRest('vip_tickets', {
        method: 'POST',
        body: clean,
        headers: { Prefer: 'return=representation' }
      });
      return Array.isArray(rows) ? rows[0] : rows;
    },

    async deleteVipTicket(id) {
      await supaRest(`vip_tickets?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    },

    async fetchProfiles() {
      const rows = await supaRest('profiles?select=*&order=created_at.desc');'''))

# 4. demo seed
app.append((r'''    return { version: 1, users, memberships, tips };''', r'''    return { version: 1, users, memberships, tips, tickets: [] };'''))

# 5. loadDemoDb
app.append((r'''        if (db && db.version === 1 && Array.isArray(db.users) && Array.isArray(db.tips) && Array.isArray(db.memberships)) {
          return db;
        }''', r'''        if (db && db.version === 1 && Array.isArray(db.users) && Array.isArray(db.tips) && Array.isArray(db.memberships)) {
          if (!Array.isArray(db.tickets)) db.tickets = [];
          return db;
        }'''))

# 6. demo fetch methods
app.append((r'''    async fetchAllTips() {
      demoRequireAdmin();''', r'''    async fetchVipTickets() {
      const user = demoUser();
      if (!user) return [];
      const db = loadDemoDb();
      const allowed = user.role === 'admin' || Boolean(demoFindMembership(db, user.id));
      if (!allowed) return [];
      return clone(db.tickets.filter((t) => t.status === 'published'));
    },

    async fetchAllTickets() {
      demoRequireAdmin();
      return clone(loadDemoDb().tickets).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },

    async fetchAllTips() {
      demoRequireAdmin();'''))

# 7. demo save/delete
app.append((r'''    async fetchProfiles() {
      demoRequireAdmin();''', r'''    async saveVipTicket(payload, id) {
      const admin = demoRequireAdmin();
      const db = loadDemoDb();
      const now = new Date().toISOString();
      if (id) {
        const ticket = db.tickets.find((t) => t.id === id);
        if (!ticket) throw demoError('VIP tiket nije pronađen.');
        Object.assign(ticket, payload, { updated_at: now });
        saveDemoDb(db);
        return clone(ticket);
      }
      const ticket = Object.assign({ id: makeId() }, payload, {
        created_by: admin.id, created_at: now, updated_at: now
      });
      db.tickets.push(ticket);
      saveDemoDb(db);
      return clone(ticket);
    },

    async deleteVipTicket(id) {
      demoRequireAdmin();
      const db = loadDemoDb();
      db.tickets = db.tickets.filter((t) => t.id !== id);
      saveDemoDb(db);
    },

    async fetchProfiles() {
      demoRequireAdmin();'''))

# 8. refreshTips
app.append((r'''  async function refreshTips() {
    const free = await backend.fetchFreeTips();
    state.freeTips = sortTipsNewest(free);
    if (canSeeVip()) {
      try {
        state.vipTips = sortTips(await backend.fetchVipTips());
      } catch (e) {
        state.vipTips = [];
      }
    } else {
      state.vipTips = [];
    }
  }''', r'''  async function refreshTips() {
    const free = await backend.fetchFreeTips();
    state.freeTips = sortTipsNewest(free);
    if (canSeeVip()) {
      try {
        state.vipTips = sortTips(await backend.fetchVipTips());
      } catch (e) {
        state.vipTips = [];
      }
      try {
        const tickets = await backend.fetchVipTickets();
        state.vipTickets = Array.isArray(tickets) ? tickets : [];
      } catch (e) {
        state.vipTickets = [];
      }
    } else {
      state.vipTips = [];
      state.vipTickets = [];
    }
  }'''))

# 9. loadAdminData
app.append((r'''    if (!isAdmin()) {
      state.adminTips = [];
      state.profiles = [];
      state.memberships = [];
      return;
    }
    try {
      const [tips, profiles, memberships] = await Promise.all([
        backend.fetchAllTips(),
        backend.fetchProfiles(),
        backend.fetchAllMemberships()
      ]);
      state.adminTips = tips || [];
      state.profiles = profiles || [];
      state.memberships = memberships || [];
    } catch (err) {''', r'''    if (!isAdmin()) {
      state.adminTips = [];
      state.adminTickets = [];
      state.profiles = [];
      state.memberships = [];
      return;
    }
    try {
      const [tips, profiles, memberships, tickets] = await Promise.all([
        backend.fetchAllTips(),
        backend.fetchProfiles(),
        backend.fetchAllMemberships(),
        backend.fetchAllTickets()
      ]);
      state.adminTips = tips || [];
      state.profiles = profiles || [];
      state.memberships = memberships || [];
      state.adminTickets = tickets || [];
    } catch (err) {'''))

# 10. ticketStart + ticketCardHtml
app.append((r'''  function renderFreeTips() {''', r'''  function ticketStart(ticket) {
    const times = [ticket.leg1_kickoff_at, ticket.leg2_kickoff_at]
      .filter(Boolean)
      .map((v) => new Date(v).getTime())
      .filter((n) => !isNaN(n));
    if (!times.length) return null;
    return new Date(Math.min.apply(null, times)).toISOString();
  }

  function ticketCardHtml(ticket) {
    const title = String(ticket.title || '').trim() || 'VIP tiket (2 tipa)';
    const leg = (match, selection, odds, kickoff) => (
      '<div class="ticket-leg">' +
        '<div class="ticket-leg-head"><strong>' + esc(match) + '</strong>' +
          '<span class="ticket-leg-odds">' + Number(odds || 0).toFixed(2) + '</span></div>' +
        '<div class="ticket-leg-meta"><span>Tip: <b>' + esc(selection) + '</b></span>' +
          '<span class="tip-kickoff">' + CLOCK_ICON + esc(fmtDateTime(kickoff)) + '</span></div>' +
      '</div>'
    );
    return (
      '<article class="tip-card is-vip ticket-card">' +
        '<div class="tip-top"><span class="ticket-badge">VIP tiket • 2 tipa</span></div>' +
        '<h3 class="tip-title">' + esc(title) + '</h3>' +
        '<div class="ticket-legs">' +
          leg(ticket.leg1_match, ticket.leg1_selection, ticket.leg1_odds, ticket.leg1_kickoff_at) +
          leg(ticket.leg2_match, ticket.leg2_selection, ticket.leg2_odds, ticket.leg2_kickoff_at) +
        '</div>' +
        '<div class="ticket-total"><span>Ukupna kvota</span><strong>' + Number(ticket.total_odds || 0).toFixed(2) + '</strong></div>' +
        '<div class="tip-foot"><span class="tip-published">Objavljeno: ' + esc(fmtDateTime(ticket.created_at)) + '</span></div>' +
      '</article>'
    );
  }

  function renderFreeTips() {'''))

# 11. renderVip
app.append((r'''    if (canSeeVip()) {
      if (status) status.textContent = isAdmin() && !hasActiveMembership() ? 'Admin pristup' : 'Pristup odobren';
      if (!state.vipTips.length) {
        area.innerHTML =
          '<div class="empty-state"><strong>Nema objavljenih VIP tipova.</strong>' +
          'VIP tipovi koje administrator objavi pojaviće se ovde.</div>';
        return;
      }
      area.innerHTML = state.vipTips.map(tipCardHtml).join('');
    } else {''', r'''    if (canSeeVip()) {
      if (status) status.textContent = isAdmin() && !hasActiveMembership() ? 'Admin pristup' : 'Pristup odobren';
      const tickets = state.vipTickets || [];
      if (!tickets.length && !state.vipTips.length) {
        area.innerHTML =
          '<div class="empty-state"><strong>Nema objavljenih VIP tipova.</strong>' +
          'VIP tipovi koje administrator objavi pojaviće se ovde.</div>';
        return;
      }
      area.innerHTML = tickets.map(ticketCardHtml).join('') + state.vipTips.map(tipCardHtml).join('');
    } else {'''))

# 12. ticketRowHtml
app.append((r'''  function findProfile(userId) {''', r'''  function ticketRowHtml(ticket) {
    const title = String(ticket.title || '').trim() || 'VIP tiket (2 tipa)';
    const legLine = (n, match, selection, odds, kickoff) =>
      '<span class="sub">' + n + ') ' + esc(match) + ' — ' + esc(selection) + ' @ ' + Number(odds || 0).toFixed(2) +
      (kickoff ? ' • ' + esc(fmtDateTime(kickoff)) : '') + '</span>';
    return (
      '<tr>' +
        '<td><span class="cell-title">' + esc(title) + '</span>' +
          legLine(1, ticket.leg1_match, ticket.leg1_selection, ticket.leg1_odds, ticket.leg1_kickoff_at) +
          legLine(2, ticket.leg2_match, ticket.leg2_selection, ticket.leg2_odds, ticket.leg2_kickoff_at) +
        '</td>' +
        '<td><strong>' + Number(ticket.total_odds || 0).toFixed(2) + '</strong></td>' +
        '<td>' + esc(fmtDateTime(ticketStart(ticket))) + '</td>' +
        '<td><span class="pill ' + (ticket.status === 'published' ? 'pill-active' : 'pill-draft') + '">' + (ticket.status === 'published' ? 'Objavljen' : 'Nacrt') + '</span></td>' +
        '<td><div class="cell-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-edit-ticket="' + esc(ticket.id) + '">Izmeni</button>' +
          '<button class="btn btn-danger btn-sm" type="button" data-delete-ticket="' + esc(ticket.id) + '">Obriši</button>' +
        '</div></td>' +
      '</tr>'
    );
  }

  function findProfile(userId) {'''))

# 13. admin tickets table render
app.append((r'''    // Tabela korisnika
    const usersBody = $('#adminUsersBody');''', r'''    // Tabela VIP tiketa (2 tipa)
    const ticketsBody = $('#adminTicketsBody');
    const ticketsCount = $('#adminTicketsCount');
    if (ticketsCount) ticketsCount.textContent = srPlural(state.adminTickets.length, 'tiket', 'tiketa', 'tiketa');
    if (ticketsBody) {
      ticketsBody.innerHTML = state.adminTickets.length
        ? state.adminTickets.map(ticketRowHtml).join('')
        : '<tr><td colspan="5" class="table-empty">Još nema VIP tiketa. Napravi prvi tiket pomoću forme iznad.</td></tr>';
    }

    // Tabela korisnika
    const usersBody = $('#adminUsersBody');'''))

# 14. onLogout reset
app.append((r'''    state.vipTips = [];
    state.adminTips = [];
    state.profiles = [];
    state.memberships = [];
    resetTipForm();
    resetMembershipForm();''', r'''    state.vipTips = [];
    state.vipTickets = [];
    state.adminTips = [];
    state.adminTickets = [];
    state.profiles = [];
    state.memberships = [];
    resetTipForm();
    resetMembershipForm();
    resetTicketForm();'''))

# 15. ticket form functions
app.append((r'''  /* ---------- Admin: članarine ---------- */''', r'''  /* ---------- Admin: VIP tiket (2 tipa) ---------- */
  function parseOddsInput(sel) {
    const el = $(sel);
    if (!el) return NaN;
    return Number(String(el.value || '').trim().replace(',', '.'));
  }

  function ticketTotalValue() {
    const o1 = parseOddsInput('#ticketOdds1');
    const o2 = parseOddsInput('#ticketOdds2');
    if (!Number.isFinite(o1) || !Number.isFinite(o2) || o1 <= 1 || o2 <= 1) return null;
    return Math.round(o1 * o2 * 100) / 100;
  }

  function updateTicketTotal() {
    const el = $('#ticketTotalOdds');
    if (!el) return;
    const total = ticketTotalValue();
    el.textContent = total === null ? '—' : total.toFixed(2);
  }

  function resetTicketHints() {
    [['#ticketKickoff1', '#ticketTimeHint1'], ['#ticketKickoff2', '#ticketTimeHint2']].forEach((item) => {
      const kickoff = $(item[0]);
      const hint = $(item[1]);
      if (kickoff) kickoff.removeAttribute('data-auto');
      if (hint) hint.textContent = 'Unesi par i vreme se povlači iz rasporeda.';
    });
  }

  function resetTicketForm() {
    const form = $('#ticketForm');
    if (form) form.reset();
    const idEl = $('#ticketId'); if (idEl) idEl.value = '';
    const titleEl = $('#ticketFormTitle'); if (titleEl) titleEl.textContent = 'Novi VIP tiket (2 tipa)';
    const submitEl = $('#ticketSubmitBtn'); if (submitEl) submitEl.textContent = 'Objavi tiket';
    const cancelEl = $('#ticketCancelBtn'); if (cancelEl) cancelEl.hidden = true;
    showFormError('#ticketFormError', '');
    resetTicketHints();
    updateTicketTotal();
  }

  function setKickoffInput(sel, value) {
    const el = $(sel);
    if (!el) return;
    el.value = toLocalInput(value);
    el.removeAttribute('data-auto');
  }

  function startEditTicket(id) {
    const ticket = state.adminTickets.find((t) => t.id === id);
    if (!ticket) return;
    resetTicketForm();
    $('#ticketId').value = ticket.id;
    $('#ticketTitle').value = ticket.title || '';
    $('#ticketMatch1').value = ticket.leg1_match || '';
    $('#ticketSelection1').value = ticket.leg1_selection || '';
    $('#ticketOdds1').value = ticket.leg1_odds != null ? Number(ticket.leg1_odds) : '';
    setKickoffInput('#ticketKickoff1', ticket.leg1_kickoff_at);
    $('#ticketMatch2').value = ticket.leg2_match || '';
    $('#ticketSelection2').value = ticket.leg2_selection || '';
    $('#ticketOdds2').value = ticket.leg2_odds != null ? Number(ticket.leg2_odds) : '';
    setKickoffInput('#ticketKickoff2', ticket.leg2_kickoff_at);
    $('#ticketStatus').value = ticket.status === 'draft' ? 'draft' : 'published';
    $('#ticketFormTitle').textContent = 'Izmena VIP tiketa';
    $('#ticketSubmitBtn').textContent = 'Sačuvaj izmene';
    $('#ticketCancelBtn').hidden = false;
    showFormError('#ticketFormError', '');
    updateTicketTotal();
    const form = $('#ticketForm');
    if (form && form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function onTicketSubmit(event) {
    event.preventDefault();
    if (!isAdmin()) return;
    showFormError('#ticketFormError', '');

    const id = $('#ticketId').value || null;
    const isEdit = Boolean(id);
    const titleRaw = $('#ticketTitle').value.trim();
    const o1 = parseOddsInput('#ticketOdds1');
    const o2 = parseOddsInput('#ticketOdds2');
    const payload = {
      title: titleRaw || 'VIP tiket (2 tipa)',
      leg1_match: $('#ticketMatch1').value.trim(),
      leg1_selection: $('#ticketSelection1').value.trim(),
      leg2_match: $('#ticketMatch2').value.trim(),
      leg2_selection: $('#ticketSelection2').value.trim(),
      leg1_kickoff_at: null,
      leg2_kickoff_at: null,
      status: $('#ticketStatus').value === 'draft' ? 'draft' : 'published'
    };

    if (!payload.leg1_match) return showFormError('#ticketFormError', 'Unesi 1. par / meč.');
    if (!payload.leg1_selection) return showFormError('#ticketFormError', 'Unesi 1. tip (opciju).');
    if (!Number.isFinite(o1) || o1 <= 1 || o1 > 1000) {
      return showFormError('#ticketFormError', '1. kvota mora biti broj veći od 1 (npr. 1.65).');
    }
    if (!payload.leg2_match) return showFormError('#ticketFormError', 'Unesi 2. par / meč.');
    if (!payload.leg2_selection) return showFormError('#ticketFormError', 'Unesi 2. tip (opciju).');
    if (!Number.isFinite(o2) || o2 <= 1 || o2 > 1000) {
      return showFormError('#ticketFormError', '2. kvota mora biti broj veći od 1 (npr. 1.65).');
    }

    const kickoffs = [['#ticketKickoff1', 'leg1_kickoff_at', '1.'], ['#ticketKickoff2', 'leg2_kickoff_at', '2.']];
    for (let i = 0; i < kickoffs.length; i++) {
      const raw = $(kickoffs[i][0]).value;
      if (!raw) continue;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return showFormError('#ticketFormError', kickoffs[i][2] + ' datum početka meča nije ispravan.');
      payload[kickoffs[i][1]] = d.toISOString();
    }

    payload.leg1_odds = Math.round(o1 * 100) / 100;
    payload.leg2_odds = Math.round(o2 * 100) / 100;
    payload.total_odds = Math.round(o1 * o2 * 100) / 100;

    const submit = $('#ticketSubmitBtn');
    setBusy(submit, true, 'Čuvanje…');
    try {
      await backend.saveVipTicket(payload, id);
      resetTicketForm();
      await reloadData();
      showToast(isEdit ? 'VIP tiket je izmenjen.' : (payload.status === 'published' ? 'VIP tiket je objavljen.' : 'Nacrt tiketa je sačuvan.'));
    } catch (err) {
      showFormError('#ticketFormError', friendlyError(err));
    } finally {
      setBusy(submit, false, isEdit ? 'Sačuvaj izmene' : 'Objavi tiket');
    }
  }

  async function onDeleteTicket(id) {
    if (!isAdmin()) return;
    const ticket = state.adminTickets.find((t) => t.id === id);
    if (!ticket) return;
    const title = String(ticket.title || '').trim() || 'VIP tiket (2 tipa)';
    if (!window.confirm('Obrisati VIP tiket „' + title + '“? Ova akcija se ne može poništiti.')) return;
    try {
      await backend.deleteVipTicket(id);
      const idEl = $('#ticketId');
      if (idEl && idEl.value === id) resetTicketForm();
      await reloadData();
      showToast('VIP tiket je obrisan.');
    } catch (err) {
      showToast(friendlyError(err), true);
    }
  }

  /* ---------- Admin: članarine ---------- */'''))

# 16. admin tabs map
app.append((r'''        const panels = { tips: '#adminTipsPanel', users: '#adminUsersPanel', members: '#adminMembersPanel', messages: '#adminMessagesPanel', requests: '#adminRequestsPanel' };''', r'''        const panels = { tips: '#adminTipsPanel', tiket: '#adminTicketPanel', users: '#adminUsersPanel', members: '#adminMembersPanel', messages: '#adminMessagesPanel', requests: '#adminRequestsPanel' };'''))

# 17. ticket form listeners
app.append((r'''    const tipCancel = $('#tipCancelBtn');
    if (tipCancel) tipCancel.addEventListener('click', resetTipForm);''', r'''    const tipCancel = $('#tipCancelBtn');
    if (tipCancel) tipCancel.addEventListener('click', resetTipForm);
    const ticketForm = $('#ticketForm');
    if (ticketForm) ticketForm.addEventListener('submit', onTicketSubmit);
    const ticketCancel = $('#ticketCancelBtn');
    if (ticketCancel) ticketCancel.addEventListener('click', resetTicketForm);
    ['#ticketOdds1', '#ticketOdds2'].forEach((sel) => {
      const input = $(sel);
      if (input) input.addEventListener('input', updateTicketTotal);
    });'''))

# 18. reset ticket form on init
app.append((r'''    resetMembershipForm();

    // Delegirani klikovi (dinamički elementi)''', r'''    resetMembershipForm();
    resetTicketForm();

    // Delegirani klikovi (dinamički elementi)'''))

# 19. delegated clicks
app.append((r'''      const deleteTipBtn = e.target.closest('[data-delete-tip]');
      if (deleteTipBtn) { onDeleteTip(deleteTipBtn.dataset.deleteTip); return; }''', r'''      const deleteTipBtn = e.target.closest('[data-delete-tip]');
      if (deleteTipBtn) { onDeleteTip(deleteTipBtn.dataset.deleteTip); return; }

      const editTicketBtn = e.target.closest('[data-edit-ticket]');
      if (editTicketBtn) { startEditTicket(editTicketBtn.dataset.editTicket); return; }

      const deleteTicketBtn = e.target.closest('[data-delete-ticket]');
      if (deleteTicketBtn) { onDeleteTicket(deleteTicketBtn.dataset.deleteTicket); return; }'''))

patch('app.js', app)
print('app.js patched')

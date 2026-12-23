/* MILICA GELUK | Football Tips — kontakt forma, zahtevi za članstvo i admin poruke
 *
 * Radi uz app.js i koristi isti Supabase projekat (anon/publishable ključ + sesija korisnika).
 * Ne menja postojeće tabele, tipove, članarine ni VIP logiku.
 */
(function () {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;
  const SESSION_KEY = 'mg_supabase_session_v1';
  const PLAN_NAMES = { weekly: 'Nedeljna', monthly: 'Mesečna' };
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function fmtDate(value) {
    if (!value) return '—';
    const m = String(value).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return esc(String(value));
    return `${m[3]}.${m[2]}.${m[1]}.`;
  }

  const dtFormatter = new Intl.DateTimeFormat('sr-RS', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  function fmtDateTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '—';
    return dtFormatter.format(d);
  }

  function srPlural(n, one, few, many) {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + ' ' + one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' ' + few;
    return n + ' ' + many;
  }

  function getSession() {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (s && s.access_token && s.user && s.user.id) return s;
    } catch (e) { /* neispravna sesija */ }
    return null;
  }

  function extractMessage(data, fallback) {
    if (!data) return fallback;
    if (typeof data === 'string') return data;
    return data.message || data.error_description || data.msg || data.error || data.hint || fallback;
  }

  async function rest(path, opts) {
    const options = opts || {};
    const session = getSession();
    const token = options.token || (session && session.access_token) || SUPABASE_ANON_KEY;
    const headers = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.prefer) headers.Prefer = options.prefer;

    let res;
    try {
      res = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
      });
    } catch (e) {
      const err = new Error('Nema veze sa serverom. Proveri internet vezu.');
      err.network = true;
      throw err;
    }

    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }

    if (!res.ok) {
      const err = new Error(extractMessage(data, 'Greška (' + res.status + ')'));
      err.status = res.status;
      err.code = data && data.code;
      throw err;
    }
    return data;
  }

  function toast(message, isError) {
    if (window.MGApp && typeof window.MGApp.showToast === 'function') {
      window.MGApp.showToast(message, !!isError);
      return;
    }
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('is-error', Boolean(isError));
    el.hidden = false;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { el.hidden = true; }, 4200);
  }

  /* ---------- Kontakt forma ---------- */

  function setContactStatus(text, isError) {
    const el = $('#contactStatus');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; el.classList.remove('is-error', 'is-success'); return; }
    el.textContent = text;
    el.hidden = false;
    el.classList.toggle('is-error', Boolean(isError));
    el.classList.toggle('is-success', !isError);
  }

  function initContactForm() {
    const form = $('#contactForm');
    if (!form) return;

    const alt = $('#contactAlt');
    const contactEmail = String(CFG.CONTACT_EMAIL || '').trim();
    if (alt && EMAIL_RE.test(contactEmail)) {
      alt.hidden = false;
      alt.innerHTML = 'Ili piši direktno na mejl: <a href="mailto:' + esc(contactEmail) + '">' + esc(contactEmail) + '</a>';
    }

    const submit = $('#contactSubmit');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setContactStatus('', false);
      const name = String(($('#contactName') || {}).value || '').trim();
      const email = String(($('#contactEmail') || {}).value || '').trim();
      const message = String(($('#contactMessage') || {}).value || '').trim();

      if (name.length < 1) return setContactStatus('Unesi ime.', true);
      if (name.length > 120) return setContactStatus('Ime je predugačko (najviše 120 znakova).', true);
      if (!EMAIL_RE.test(email)) return setContactStatus('Unesi ispravan email.', true);
      if (message.length < 1) return setContactStatus('Unesi poruku.', true);
      if (message.length > 4000) return setContactStatus('Poruka je predugačka (najviše 4000 znakova).', true);
      if (!IS_SUPABASE) return setContactStatus('Slanje trenutno nije moguće: baza nije povezana. Pokušaj ponovo kasnije.', true);

      const label = submit ? submit.textContent : '';
      if (submit) { submit.disabled = true; submit.textContent = 'Šaljem…'; }
      try {
        await rest('contact_messages', {
          method: 'POST',
          body: { full_name: name, email: email, message: message }
        });
        form.reset();
        setContactStatus('Poruka je poslata.', false);
      } catch (err) {
        const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
        setContactStatus('Poruka nije poslata. ' + reason, true);
      } finally {
        if (submit) { submit.disabled = false; submit.textContent = label || 'Pošalji poruku'; }
      }
    });
  }

  /* ---------- Uputstvo za uplatu ---------- */

  function paymentInfoHtml() {
    const paypal = String(CFG.PAYPAL_EMAIL || CFG.CONTACT_EMAIL || '').trim();
    if (!EMAIL_RE.test(paypal)) return '';
    const mailLink = '<a href="mailto:' + esc(paypal) + '">' + esc(paypal) + '</a>';
    return (
      '<div class="payment-box">' +
        '<strong>Uplata članarine:</strong>' +
        '<ol class="payment-steps">' +
          '<li>Nedeljna (7 dana): 1.000 RSD. Mesečna (30 dana): 3.000 RSD.</li>' +
          '<li>Iz inostranstva: uplata na PayPal ' + mailLink + ', pošalji kao Friends and family. U napomenu napiši svoje ime i plan.</li>' +
          '<li class="payment-rs"><strong>Iz Srbije:</strong> uplata preko PayPal-a nije moguća, pa nas kontaktiraj za uplatu (email ' + mailLink + ' ili kontakt forma ispod). Javićemo ti kako da uplatiš.</li>' +
          '<li>Posle uplate pošalji potvrdu na ' + mailLink + ' ili kroz kontakt formu, pa ćemo odobriti članstvo. Članstvo traje od dana odobrenja.</li>' +
        '</ol>' +
      '</div>'
    );
  }

  function renderPaymentInfo() {
    const el = $('#paymentInfo');
    if (!el) return;
    const html = paymentInfoHtml();
    el.innerHTML = html;
    el.hidden = !html;
  }

  function hidePaymentInfo() {
    const el = $('#paymentInfo');
    if (!el) return;
    el.hidden = true;
    el.innerHTML = '';
  }

  /* ---------- Ishodi VIP tipova (javna statistika, znakovi ishoda i istorija) ---------- */

  function outcomeBadgeHtml(outcome) {
    const key = String(outcome || 'na cekanju');
    const map = {
      dobitak: ['outcome-win', 'Dobitak'],
      gubitak: ['outcome-loss', 'Gubitak'],
      vraceno: ['outcome-void', 'Vraćeno'],
      'na cekanju': ['outcome-pending', 'Na čekanju']
    };
    const item = map[key] || map['na cekanju'];
    return '<span class="outcome-badge ' + item[0] + '">' + item[1] + '</span>';
  }

  async function refreshVipStats() {
    const el = $('#vipStats');
    if (!IS_SUPABASE) return;
    try {
      const rows = await rest('rpc/public_vip_history', { method: 'POST', body: {} });
      const list = Array.isArray(rows) ? rows : [];
      let ticketList = [];
      try {
        const tRows = await rest('rpc/public_vip_ticket_history', { method: 'POST', body: {} });
        ticketList = Array.isArray(tRows) ? tRows : [];
      } catch (e) { ticketList = []; }
      if (el) {
        const wins = list.filter((r) => r.outcome === 'dobitak').length;
        const losses = list.filter((r) => r.outcome === 'gubitak').length;
        const resolved = wins + losses;
        const pct = resolved ? Math.round((wins / resolved) * 100) : null;
        el.innerHTML =
          '<div class="vip-stats-line"><strong>Uspešnost VIP tipova:</strong> ' +
            (resolved ? esc(pct) + '% (' + wins + ' dobitaka od ' + resolved + ' rešenih)' : 'Još nema rešenih VIP tipova.') +
          '</div>' +
          (list.length ? '<div class="vip-outcomes"><span>Ishodi VIP tipova:</span> ' + list.map((r) => outcomeBadgeHtml(r.outcome)).join(' ') + '</div>' : '');
        const topEl = $('#vipStatsTop');
        if (topEl) topEl.innerHTML = el.innerHTML;
        el.hidden = false;
      }

      const hist = $('#vipHistory');
      if (hist) {
        const hasAny = list.length || ticketList.length;
        hist.hidden = !hasAny;
        let html = '';
        if (list.length) {
          html +=
            '<div class="vip-history-box">' +
              '<h3>Istorija VIP tipova</h3>' +
              '<div class="vip-history-list">' +
                list.map((t) => (
                  '<article class="vip-history-item">' +
                    '<div class="vip-history-head"><strong>' + esc(t.title || 'VIP tip') + '</strong>' + outcomeBadgeHtml(t.outcome) + '</div>' +
                    '<div class="vip-history-sub">' + esc(t.match || '') + ' • Tip: ' + esc(t.selection || '') + ' • Kvota: ' + Number(t.odds || 0).toFixed(2) + '</div>' +
                    '<div class="vip-history-date">' + (t.outcome_at ? 'Ishod: ' + esc(fmtDate(t.outcome_at)) : 'Datum: ' + esc(fmtDate(t.created_at))) + '</div>' +
                  '</article>'
                )).join('') +
              '</div>' +
            '</div>';
        }
        if (ticketList.length) {
          const tWins = ticketList.filter((r) => r.outcome === 'dobitak').length;
          const tLosses = ticketList.filter((r) => r.outcome === 'gubitak').length;
          const tResolved = tWins + tLosses;
          const tPct = tResolved ? Math.round((tWins / tResolved) * 100) : null;
          html +=
            '<div class="vip-history-box">' +
              '<h3>Istorija VIP tiketa (2 tipa)</h3>' +
              '<div class="vip-stats-line"><strong>Uspešnost VIP tiketa:</strong> ' +
                (tResolved ? esc(tPct) + '% (' + tWins + ' dobitaka od ' + tResolved + ' rešenih)' : 'Još nema rešenih VIP tiketa.') +
              '</div>' +
              '<div class="vip-history-list">' +
                ticketList.map((t) => (
                  '<article class="vip-history-item">' +
                    '<div class="vip-history-head"><strong>' + esc(t.title || 'VIP tiket (2 tipa)') + '</strong>' + outcomeBadgeHtml(t.outcome) + '</div>' +
                    '<div class="vip-history-sub">1) ' + esc(t.leg1_match || '') + ' — ' + esc(t.leg1_selection || '') + ' @ ' + Number(t.leg1_odds || 0).toFixed(2) +
                      ' • 2) ' + esc(t.leg2_match || '') + ' — ' + esc(t.leg2_selection || '') + ' @ ' + Number(t.leg2_odds || 0).toFixed(2) +
                      ' • Ukupna: ' + Number(t.total_odds || 0).toFixed(2) + '</div>' +
                    '<div class="vip-history-date">' + (t.outcome_at ? 'Ishod: ' + esc(fmtDate(t.outcome_at)) : 'Datum: ' + esc(fmtDate(t.created_at))) + '</div>' +
                  '</article>'
                )).join('') +
              '</div>' +
            '</div>';
        }
        hist.innerHTML = html;
      }
    } catch (err) {
      if (el) el.hidden = true;
    }
  }

  /* ---------- Zahtev za članstvo (korisnik) ---------- */

  async function refreshMyRequests() {
    const box = $('#myRequestsBox');
    if (!box) return;
    const session = getSession();
    if (!session || !IS_SUPABASE) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    try {
      const rows = await rest('membership_requests?select=*&user_id=eq.' + encodeURIComponent(session.user.id) + '&order=created_at.desc');
      const list = Array.isArray(rows) ? rows : [];
      if (!list.length) {
        box.hidden = true;
        box.innerHTML = '';
        return;
      }
      box.hidden = false;
      box.innerHTML = list.map((r) => {
        const status = r.status === 'odobren' ? 'Odobren' : r.status === 'odbijen' ? 'Odbijen' : 'Na čekanju';
        const cls = r.status === 'odobren' ? 'pill-active' : r.status === 'odbijen' ? 'pill-rejected' : 'pill-pending';
        return (
          '<div class="req-item">' +
            '<div class="req-item-head">' +
              '<strong>Zahtev za članstvo: ' + esc(PLAN_NAMES[r.plan] || r.plan) + '</strong>' +
              '<span class="pill ' + cls + '">' + esc(status) + '</span>' +
            '</div>' +
            '<div class="req-item-sub">Poslat: ' + esc(fmtDateTime(r.created_at)) + '</div>' +
          '</div>'
        );
      }).join('') + (list.some((r) => r.status === 'na cekanju') ? paymentInfoHtml() : '');
    } catch (err) {
      /* Bez prikaza greške da ne smeta ostatku sajta. */
    }
  }

  async function handlePlanClick(planId) {
    const planName = PLAN_NAMES[planId] || planId;
    const session = getSession();
    if (!session) {
      toast('Prvo se prijavi ili registruj, pa pošalji zahtev za članstvo.');
      if (window.MGApp && typeof window.MGApp.openAuth === 'function') window.MGApp.openAuth('login');
      return;
    }
    if (!IS_SUPABASE) {
      toast('Slanje zahteva trenutno nije moguće: baza nije povezana.', true);
      return;
    }
    try {
      const uid = encodeURIComponent(session.user.id);
      const memberships = await rest('memberships?select=*&user_id=eq.' + uid);
      const today = todayStr();
      const active = Array.isArray(memberships) && memberships.find((m) => (
        m.status === 'active' && String(m.starts_at).slice(0, 10) <= today && String(m.expires_at).slice(0, 10) >= today
      ));
      if (active) {
        toast('Već imaš aktivno članstvo do ' + fmtDate(active.expires_at) + '.');
        return;
      }

      const pending = await rest('membership_requests?select=*&user_id=eq.' + uid + '&status=eq.' + encodeURIComponent('na cekanju'));
      if (Array.isArray(pending) && pending.some((r) => r.plan === planId)) {
        toast('Već imaš zahtev za plan „' + planName + '“ na čekanju. Čekaj odobrenje.');
        renderPaymentInfo();
        await refreshMyRequests();
        return;
      }

      const profileRows = await rest('profiles?select=*&id=eq.' + uid);
      const profile = Array.isArray(profileRows) && profileRows[0] ? profileRows[0] : {};
      const fullName = String(profile.full_name || '').trim();
      const email = String(profile.email || session.user.email || '').trim();

      try {
        await rest('membership_requests', {
          method: 'POST',
          body: { user_id: session.user.id, email: email, full_name: fullName, plan: planId, status: 'na cekanju' }
        });
      } catch (err) {
        if (err && (err.code === '23505' || err.status === 409)) {
          toast('Već imaš zahtev za plan „' + planName + '“ na čekanju. Čekaj odobrenje.');
          renderPaymentInfo();
          await refreshMyRequests();
          return;
        }
        throw err;
      }
      renderPaymentInfo();
      toast('Zahtev je poslat. Čekaj odobrenje, javićemo ti se.');
      await refreshMyRequests();
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      toast('Zahtev nije poslat. ' + reason, true);
    }
  }
  window.handlePlanClick = handlePlanClick;

  function initPlanRequests() {
    // Hvatamo klik pre postojeće app.js obrade za plan dugmad.
    document.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-plan-cta]');
      if (!btn) return;
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
      handlePlanClick(btn.dataset.planCta);
    }, true);
  }

  function watchSession() {
    const header = $('#headerActions');
    if (header && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        if (!getSession()) hidePaymentInfo();
        refreshVipStats();
        refreshMyRequests();
      });
      observer.observe(header, { childList: true, subtree: true, characterData: true });
    }
    window.addEventListener('storage', (event) => {
      if (!event || event.key === SESSION_KEY) {
        if (!getSession()) hidePaymentInfo();
        refreshVipStats();
        refreshMyRequests();
      }
    });
  }

  /* ---------- Admin: poruke ---------- */

  async function loadAdminMessages() {
    const list = $('#adminMessagesList');
    const count = $('#adminMessagesCount');
    if (!list) return;
    const session = getSession();
    if (!session) return;
    list.innerHTML = '<p class="an-empty">Učitavanje…</p>';
    try {
      const rows = await rest('contact_messages?select=*&order=created_at.desc');
      const data = Array.isArray(rows) ? rows : [];
      if (count) count.textContent = srPlural(data.length, 'poruka', 'poruke', 'poruka');
      if (!data.length) {
        list.innerHTML = '<p class="an-empty">Još nema poruka sa kontakt forme.</p>';
        return;
      }
      list.innerHTML = data.map((m) => (
        '<article class="msg-card' + (m.is_read ? ' is-read' : '') + '" data-message-id="' + esc(m.id) + '">' +
          '<div class="msg-head">' +
            '<div>' +
              '<strong>' + esc(m.full_name || 'Bez imena') + '</strong>' +
              ' <span class="msg-email">&lt;<a href="mailto:' + esc(m.email) + '">' + esc(m.email) + '</a>&gt;</span>' +
            '</div>' +
            '<span class="pill ' + (m.is_read ? 'pill-draft' : 'pill-pending') + '">' + (m.is_read ? 'Pročitano' : 'Nepročitano') + '</span>' +
          '</div>' +
          '<div class="msg-date">' + esc(fmtDateTime(m.created_at)) + '</div>' +
          '<p class="msg-text">' + esc(m.message) + '</p>' +
          (m.is_read ? '' : '<button class="btn btn-ghost btn-sm" type="button" data-mark-read="' + esc(m.id) + '">Označi kao pročitanu</button>') +
        '</article>'
      )).join('');
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      list.innerHTML = '<p class="an-empty">Poruke nije moguće učitati. ' + esc(reason) + '</p>';
    }
  }

  async function markMessageRead(id) {
    try {
      await rest('contact_messages?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: { is_read: true }
      });
      await loadAdminMessages();
      toast('Poruka je označena kao pročitana.');
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      toast('Poruka nije označena. ' + reason, true);
    }
  }

  /* ---------- Admin: zahtevi za članstvo ---------- */

  async function loadAdminRequests() {
    const list = $('#adminRequestsList');
    const doneList = $('#adminDoneList');
    const count = $('#adminRequestsCount');
    const doneCount = $('#adminDoneCount');
    if (!list) return;
    const session = getSession();
    if (!session) return;
    list.innerHTML = '<p class="an-empty">Učitavanje…</p>';
    if (doneList) doneList.innerHTML = '<p class="an-empty">Učitavanje…</p>';
    try {
      const rows = await rest('membership_requests?select=*&order=created_at.desc');
      const all = Array.isArray(rows) ? rows : [];
      const pending = all.filter((r) => r.status === 'na cekanju');
      const done = all.filter((r) => r.status !== 'na cekanju');
      if (count) count.textContent = srPlural(pending.length, 'zahtev na čekanju', 'zahteva na čekanju', 'zahteva na čekanju');
      if (doneCount) doneCount.textContent = srPlural(done.length, 'rešen zahtev', 'rešena zahteva', 'rešenih zahteva');
      const cardHtml = (r, isPending) => {
        const status = r.status === 'odobren' ? 'Odobren' : r.status === 'odbijen' ? 'Odbijen' : 'Na čekanju';
        const cls = r.status === 'odobren' ? 'pill-active' : r.status === 'odbijen' ? 'pill-rejected' : 'pill-pending';
        const who = r.full_name ? r.full_name : 'Bez imena';
        return (
          '<article class="req-card' + (isPending ? '' : ' is-done') + '" data-request-id="' + esc(r.id) + '">' +
            '<div class="req-card-head">' +
              '<div><strong>' + esc(who) + '</strong> <span class="msg-email">&lt;' + esc(r.email || '—') + '&gt;</span></div>' +
              '<span class="pill ' + cls + '">' + esc(status) + '</span>' +
            '</div>' +
            '<div class="req-meta">Plan: ' + esc(PLAN_NAMES[r.plan] || r.plan) + ' • Datum: ' + esc(fmtDateTime(r.created_at)) + '</div>' +
            (isPending
              ? '<div class="req-actions">' +
                  '<button class="btn btn-primary btn-sm" type="button" data-approve-request="' + esc(r.id) + '">Odobri</button>' +
                  '<button class="btn btn-danger btn-sm" type="button" data-reject-request="' + esc(r.id) + '">Odbij</button>' +
                '</div>'
              : '<div class="req-meta req-done-date">Rešeno: ' + esc(fmtDateTime(r.updated_at || r.created_at)) + '</div>') +
          '</article>'
        );
      };
      list.innerHTML = pending.length
        ? pending.map((r) => cardHtml(r, true)).join('')
        : '<p class="an-empty">Nema zahteva na čekanju.</p>';
      if (doneList) {
        doneList.innerHTML = done.length
          ? done.map((r) => cardHtml(r, false)).join('')
          : '<p class="an-empty">Još nema rešenih zahteva.</p>';
      }
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      list.innerHTML = '<p class="an-empty">Zahteve nije moguće učitati. ' + esc(reason) + '</p>';
      if (doneList) doneList.innerHTML = '<p class="an-empty">Zahteve nije moguće učitati.</p>';
    }
  }

  async function saveTipOutcome(id, button) {
    const select = document.querySelector('[data-outcome-select="' + id + '"]');
    if (!select) return;
    const outcome = select.value;
    const label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Čuvam…'; }
    try {
      await rest('tips?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: { outcome: outcome, outcome_at: outcome === 'na cekanju' ? null : new Date().toISOString() }
      });
      toast('Ishod tipa je sačuvan.');
      if (window.MGApp && typeof window.MGApp.reloadData === 'function') {
        try { await window.MGApp.reloadData(); } catch (e) { /* nije obavezno */ }
      }
      await refreshVipStats();
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      toast('Ishod nije sačuvan. ' + reason, true);
      if (button) { button.disabled = false; button.textContent = label || 'Sačuvaj'; }
    }
  }

  async function saveTicketOutcome(id, button) {
    const select = document.querySelector('[data-ticket-outcome-select="' + id + '"]');
    if (!select) return;
    const outcome = select.value;
    const label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Čuvam…'; }
    try {
      await rest('vip_tickets?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: { outcome: outcome, outcome_at: outcome === 'na cekanju' ? null : new Date().toISOString() }
      });
      toast('Ishod VIP tiketa je sačuvan.');
      if (window.MGApp && typeof window.MGApp.reloadData === 'function') {
        try { await window.MGApp.reloadData(); } catch (e) { /* nije obavezno */ }
      }
      await refreshVipStats();
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      toast('Ishod nije sačuvan. ' + reason, true);
      if (button) { button.disabled = false; button.textContent = label || 'Sačuvaj'; }
    }
  }

  async function approveRequest(id, button) {
    const label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Odobravam…'; }
    try {
      await rest('rpc/approve_membership_request', { method: 'POST', body: { req_id: id } });
      toast('Zahtev je odobren. Članarina je napravljena.');
      await loadAdminRequests();
      if (window.MGApp && typeof window.MGApp.reloadData === 'function') {
        try { await window.MGApp.reloadData(); } catch (e) { /* novo osvežavanje nije obavezno */ }
      }
      await loadAdminRequests();
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      toast('Zahtev nije odobren. ' + reason, true);
      if (button) { button.disabled = false; button.textContent = label || 'Odobri'; }
    }
  }

  async function rejectRequest(id, button) {
    const label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Odbijam…'; }
    try {
      await rest('membership_requests?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: { status: 'odbijen' }
      });
      toast('Zahtev je odbijen.');
      await loadAdminRequests();
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      toast('Zahtev nije odbijen. ' + reason, true);
      if (button) { button.disabled = false; button.textContent = label || 'Odbij'; }
    }
  }

  /* ---------- Admin: posete sajta ---------- */

  let visitsTimer = null;

  function stopVisitsTimer() {
    if (visitsTimer) { clearInterval(visitsTimer); visitsTimer = null; }
  }

  function visitsCardHtml(label, value, sub) {
    return '<div class="visit-card" style="flex:1 1 180px;display:grid;gap:4px;padding:14px 16px;border:1px solid var(--line,rgba(255,255,255,0.09));border-radius:14px;background:rgba(255,255,255,0.03)">' +
      '<span style="font-size:12px;color:var(--muted,#9fb4ad)">' + esc(label) + '</span>' +
      '<strong style="font-size:26px;font-weight:800;color:var(--text,#e9efe9)">' + esc(value) + '</strong>' +
      '<span style="font-size:12px;color:var(--muted,#9fb4ad)">' + esc(sub) + '</span>' +
    '</div>';
  }

  async function loadAdminVisits() {
    const box = $('#adminVisitsStats');
    const updated = $('#adminVisitsUpdated');
    if (!box) return;
    const session = getSession();
    if (!session || !IS_SUPABASE) {
      box.innerHTML = '<p class="an-empty">Prijavi se kao admin da vidiš posete.</p>';
      if (updated) updated.textContent = '';
      return;
    }
    if (!box.querySelector('.visit-card')) box.innerHTML = '<p class="an-empty">Učitavanje…</p>';
    try {
      const stats = await rest('rpc/admin_visit_stats', { method: 'POST', body: {} });
      const s = stats || {};
      const num = (v) => Number(v || 0);
      const visitorsText = (n) => srPlural(n, 'jedinstven posetilac', 'jedinstvena posetioca', 'jedinstvenih posetilaca');
      box.innerHTML =
        '<div style="display:flex;flex-wrap:wrap;gap:10px">' +
          visitsCardHtml('Današnje posete', num(s.today_visits), visitorsText(num(s.today_visitors))) +
          visitsCardHtml('Ovog meseca', num(s.month_visits), visitorsText(num(s.month_visitors))) +
          visitsCardHtml('Poslednjih 7 dana', num(s.week_visits), visitorsText(num(s.week_visitors))) +
          visitsCardHtml('Trenutno online', num(s.online_visitors), 'aktivni u poslednjih 5 minuta') +
        '</div>';
      if (updated) updated.textContent = 'Ažurirano ' + dtFormatter.format(new Date());
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      box.innerHTML = '<p class="an-empty">Statistiku poseta nije moguće učitati. ' + esc(reason) + '</p>';
      if (updated) updated.textContent = '';
    }
  }

  function initAdminTabs() {
    $$('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const name = tab.dataset.tab;
        const panels = { tips: '#adminTipsPanel', tiket: '#adminTicketPanel', users: '#adminUsersPanel', members: '#adminMembersPanel', messages: '#adminMessagesPanel', requests: '#adminRequestsPanel', posete: '#adminVisitsPanel' };
        Object.keys(panels).forEach((key) => {
          const panel = $(panels[key]);
          if (panel) panel.hidden = key !== name;
        });
        stopVisitsTimer();
        if (name === 'messages') loadAdminMessages();
        if (name === 'requests') loadAdminRequests();
        if (name === 'posete') {
          loadAdminVisits();
          visitsTimer = setInterval(() => {
            const panel = $('#adminVisitsPanel');
            const section = $('#admin');
            if (panel && !panel.hidden && section && !section.hidden) loadAdminVisits();
            else stopVisitsTimer();
          }, 25000);
        }
      });
    });
  }

  function initAdminActions() {
    document.addEventListener('click', (event) => {
      const readBtn = event.target.closest('[data-mark-read]');
      if (readBtn) { markMessageRead(readBtn.dataset.markRead); return; }
      const approveBtn = event.target.closest('[data-approve-request]');
      if (approveBtn) { approveRequest(approveBtn.dataset.approveRequest, approveBtn); return; }
      const rejectBtn = event.target.closest('[data-reject-request]');
      if (rejectBtn) { rejectRequest(rejectBtn.dataset.rejectRequest, rejectBtn); return; }
      const saveOutcomeBtn = event.target.closest('[data-save-outcome]');
      if (saveOutcomeBtn) { saveTipOutcome(saveOutcomeBtn.dataset.saveOutcome, saveOutcomeBtn); return; }
      const saveTicketOutcomeBtn = event.target.closest('[data-save-ticket-outcome]');
      if (saveTicketOutcomeBtn) { saveTicketOutcome(saveTicketOutcomeBtn.dataset.saveTicketOutcome, saveTicketOutcomeBtn); return; }
    });
  }

  function init() {
    initContactForm();
    hidePaymentInfo();
    initPlanRequests();
    initAdminTabs();
    initAdminActions();
    watchSession();
    refreshVipStats();
    refreshMyRequests();
    const vipArea = $('#vipArea');
    if (vipArea && typeof MutationObserver !== 'undefined') {
      let vipTimer = null;
      const vipObs = new MutationObserver(() => { clearTimeout(vipTimer); vipTimer = setTimeout(refreshVipStats, 150); });
      vipObs.observe(vipArea, { childList: true });
    }
  }

  window.loadAdminMessages = loadAdminMessages;
  window.loadAdminRequests = loadAdminRequests;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

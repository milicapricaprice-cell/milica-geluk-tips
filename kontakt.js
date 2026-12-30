/* MILICA GELUK | Football Tips — kontakt forma i admin poruke
 *
 * Radi uz app.js i koristi isti Supabase projekat (anon/publishable ključ + sesija korisnika).
 */
(function () {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;
  const SESSION_KEY = 'mg_supabase_session_v1';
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
    } catch (err) {
      const reason = err && err.message ? err.message : 'Pokušaj ponovo.';
      toast('Ishod nije sačuvan. ' + reason, true);
      if (button) { button.disabled = false; button.textContent = label || 'Sačuvaj'; }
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
        const panels = { tips: '#adminTipsPanel', users: '#adminUsersPanel', messages: '#adminMessagesPanel', posete: '#adminVisitsPanel' };
        Object.keys(panels).forEach((key) => {
          const panel = $(panels[key]);
          if (panel) panel.hidden = key !== name;
        });
        stopVisitsTimer();
        if (name === 'messages') loadAdminMessages();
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
      const saveOutcomeBtn = event.target.closest('[data-save-outcome]');
      if (saveOutcomeBtn) { saveTipOutcome(saveOutcomeBtn.dataset.saveOutcome, saveOutcomeBtn); return; }
    });
  }

  function init() {
    initContactForm();
    initAdminTabs();
    initAdminActions();
  }

  window.loadAdminMessages = loadAdminMessages;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/* MILICA GELUK | Football Tips — kontakt forma, VIP statistika, admin panel */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const CFG = window.APP_CONFIG || {};
  const CONTACT_EMAIL = CFG.CONTACT_EMAIL || 'milicapricaprice@gmail.com';
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;

  const SESSION_KEY = 'mg_supabase_session_v1';

  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }

  function authHeaders(extra) {
    const s = readSession();
    const token = (s && s.access_token) ? s.access_token : SUPABASE_ANON_KEY;
    const h = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token };
    if (extra) Object.assign(h, extra);
    return h;
  }

  async function supaFetch(path, opts) {
    const options = opts || {};
    const headers = authHeaders(options.headers || {});
    if (options.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(SUPABASE_URL + path, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
      });
    } catch (e) {
      throw new Error('Nema veze sa serverom.');
    }
    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!res.ok) {
      const err = new Error((data && (data.message || data.error || data.msg)) || ('Greška (' + res.status + ')'));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function isAdmin() {
    const s = readSession();
    // app.js drži state.profile; ovde proveravamo preko globala ako postoji
    if (window.MGApp && window.MGApp.isAdmin) return window.MGApp.isAdmin();
    return false;
  }

  /* ---------- Kontakt forma ---------- */
  function renderContactForm() {
    const box = $('#contactForm');
    if (!box) return;
    box.innerHTML =
      '<form id="contactFormEl" novalidate>' +
        '<div class="field"><span>Ime</span><input type="text" id="cfName" maxlength="80" placeholder="Tvoje ime"></div>' +
        '<div class="field"><span>Email</span><input type="email" id="cfEmail" placeholder="tvoj@email.com" required></div>' +
        '<div class="field"><span>Poruka</span><textarea id="cfMessage" rows="4" maxlength="1000" placeholder="Napiši poruku…" required></textarea></div>' +
        '<p class="form-error" id="cfError" role="alert" hidden></p>' +
        '<button type="submit" class="btn btn-primary" id="cfSubmit">Pošalji</button>' +
      '</form>';
    const form = $('#contactFormEl');
    if (form) form.addEventListener('submit', onContactSubmit);
  }

  async function onContactSubmit(e) {
    e.preventDefault();
    const name = ($('#cfName') || {}).value || '';
    const email = (($('#cfEmail') || {}).value || '').trim();
    const message = (($('#cfMessage') || {}).value || '').trim();
    const errEl = $('#cfError');
    if (!email || !message) {
      if (errEl) { errEl.textContent = 'Unesi email i poruku.'; errEl.hidden = false; }
      return;
    }
    const submit = $('#cfSubmit');
    if (submit) submit.disabled = true;
    try {
      await supaFetch('/rest/v1/contact_messages', {
        method: 'POST',
        body: { name: name.trim() || null, email, message }
      });
      if (errEl) { errEl.textContent = 'Poruka je poslata. Hvala!'; errEl.hidden = false; errEl.classList.add('form-success'); }
      const f = $('#contactFormEl'); if (f) f.reset();
    } catch (err) {
      if (errEl) { errEl.textContent = err.message || 'Greška pri slanju.'; errEl.hidden = false; }
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  /* ---------- VIP statistika ---------- */
  async function refreshVipStats() {
    const container = $('#vipStats');
    const topContainer = $('#vipStatsTop');
    if (!container && !topContainer) return;
    if (!IS_SUPABASE) return;
    try {
      const tips = await supaFetch('/rest/v1/tips?select=*&access=eq.vip&order=created_at.desc', {});
      const list = Array.isArray(tips) ? tips : [];
      const total = list.length;
      const resolved = list.filter((t) => t.result && t.result !== 'pending');
      const wins = resolved.filter((t) => t.result === 'win' || t.result === 'won').length;
      const losses = resolved.filter((t) => t.result === 'loss' || t.result === 'lost').length;
      const pending = total - resolved.length;
      const hitRate = resolved.length ? Math.round((wins / resolved.length) * 100) : 0;
      const html =
        '<div class="vip-stats">' +
          '<span class="vip-stat"><strong>' + total + '</strong> tipova</span>' +
          '<span class="vip-stat"><strong>' + wins + '</strong> dobitnih</span>' +
          '<span class="vip-stat"><strong>' + losses + '</strong> gubitnih</span>' +
          '<span class="vip-stat"><strong>' + pending + '</strong> na čekanju</span>' +
          '<span class="vip-stat"><strong>' + hitRate + '%</strong> uspešnost</span>' +
        '</div>';
      if (container) { container.hidden = false; container.innerHTML = html; }
      if (topContainer) { topContainer.innerHTML = html; }
    } catch (e) {
      // tiho
    }
  }
  window.refreshVipStats = refreshVipStats;

  /* ---------- Admin: učitavanje poruka i zahteva ---------- */
  async function loadAdminMessages() {
    const list = $('#adminMessagesList');
    if (!list) return;
    if (!IS_SUPABASE) { list.innerHTML = '<p class="muted">Supabase nije konfigurisan.</p>'; return; }
    try {
      const rows = await supaFetch('/rest/v1/contact_messages?select=*&order=created_at.desc', {});
      const arr = Array.isArray(rows) ? rows : [];
      const count = $('#adminMessagesCount');
      if (count) count.textContent = String(arr.length);
      if (!arr.length) { list.innerHTML = '<p class="muted">Nema poruka.</p>'; return; }
      list.innerHTML = arr.map((r) =>
        '<div class="admin-msg-card">' +
          '<div class="admin-msg-head"><strong>' + escapeHtml(r.name || 'Anonimno') + '</strong> <span class="muted">' + escapeHtml(r.email || '') + '</span> <span class="muted">' + fmtDate(r.created_at) + '</span></div>' +
          '<p class="admin-msg-body">' + escapeHtml(r.message || '') + '</p>' +
        '</div>'
      ).join('');
    } catch (e) {
      list.innerHTML = '<p class="form-error">' + escapeHtml(e.message || 'Greška') + '</p>';
    }
  }

  async function loadAdminRequests() {
    const pending = $('#adminRequestsList');
    const done = $('#adminDoneList');
    if (!pending && !done) return;
    if (!IS_SUPABASE) return;
    try {
      const rows = await supaFetch('/rest/v1/membership_requests?select=*&order=created_at.desc', {});
      const arr = Array.isArray(rows) ? rows : [];
      const pend = arr.filter((r) => !r.resolved);
      const res = arr.filter((r) => r.resolved);
      const c1 = $('#adminRequestsCount'); if (c1) c1.textContent = String(pend.length);
      const c2 = $('#adminDoneCount'); if (c2) c2.textContent = String(res.length);
      if (pending) {
        pending.innerHTML = pend.length ? pend.map(renderRequestCard).join('') : '<p class="muted">Nema zahteva na čekanju.</p>';
      }
      if (done) {
        done.innerHTML = res.length ? res.map(renderRequestCard).join('') : '<p class="muted">Nema rešenih zahteva.</p>';
      }
    } catch (e) {
      if (pending) pending.innerHTML = '<p class="form-error">' + escapeHtml(e.message || 'Greška') + '</p>';
    }
  }

  function renderRequestCard(r) {
    return '<div class="admin-req-card">' +
      '<div><strong>' + escapeHtml(r.plan || '') + '</strong> — ' + escapeHtml(r.user_email || r.email || '') + '</div>' +
      '<div class="muted">' + fmtDate(r.created_at) + '</div>' +
    '</div>';
  }

  window.loadAdminMessages = loadAdminMessages;
  window.loadAdminRequests = loadAdminRequests;

  /* ---------- Helpers ---------- */
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function fmtDate(v) {
    if (!v) return '';
    try { return new Date(v).toLocaleDateString('sr-RS'); } catch (e) { return String(v); }
  }

  /* ---------- Init ---------- */
  function init() {
    renderContactForm();
    refreshVipStats();
    // osveži statistiku periodično
    setInterval(refreshVipStats, 60000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/* MILICA GELUK | Football Tips — obaveštenja za prijavljene korisnike
 *
 * Radi bez servera i bez plaćenih servisa:
 *  - zvonce u zaglavlju sa crvenim brojem novih stavki (samo za prijavljene),
 *  - panel sa listom novih tipova, dnevne ponude, analize i VIP kvota,
 *  - browser obaveštenje dok je stranica otvorena (korisnik sam dozvoli).
 *
 * Ne prikazuje sadržaj VIP analize: za VIP stavke pokazuje samo naziv tipa i kvote
 * (preko bezbedne funkcije public_vip_alerts).
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  var SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  var IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;
  var SESSION_KEY = 'mg_supabase_session_v1';
  var SEEN_PREFIX = 'mg_notif_seen_v1_';
  var POLL_MS = 60000;

  var state = {
    userId: null,
    accessToken: null,
    seenAt: null,
    items: [],
    knownKeys: null,
    open: false,
    timer: null,
    loading: false
  };

  function $(sel) { return document.querySelector(sel); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtDate(v) {
    var m = String(v || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[3] + '.' + m[2] + '.' + m[1] + '.' : '';
  }
  function fmtWhen(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var now = new Date();
    var ms = now.getTime() - d.getTime();
    if (ms < 60000) return 'upravo';
    if (ms < 3600000) return Math.floor(ms / 60000) + ' min';
    if (ms < 86400000) return Math.floor(ms / 3600000) + ' h';
    return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear() + '. ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function norm(v) { return String(v == null ? '' : v).replace(',', '.'); }
  function money(v) { var n = Number(norm(v)); return isFinite(n) && n > 0 ? n.toFixed(2) : ''; }

  function readSession() {
    try {
      var raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (s && s.access_token && s.user && s.user.id) return s;
    } catch (e) { /* ignorisano */ }
    return null;
  }
  function writeSession(s) {
    try { window.localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) { /* ignorisano */ }
  }
  function getSeenKey(uid) { return SEEN_PREFIX + uid; }
  function loadSeen(uid) {
    try { return window.localStorage.getItem(getSeenKey(uid)); } catch (e) { return null; }
  }
  function saveSeen(uid, iso) {
    try { window.localStorage.setItem(getSeenKey(uid), iso); } catch (e) { /* ignorisano */ }
  }

  async function ensureFreshSession(s) {
    var nowSec = Math.floor(Date.now() / 1000);
    if (s.expires_at && s.expires_at - 60 > nowSec) return s;
    if (!s.refresh_token) return s;
    try {
      var res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token })
      });
      if (!res.ok) return s;
      var data = await res.json();
      if (!data || !data.access_token) return s;
      var user = data.user || {};
      var next = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || s.refresh_token,
        expires_at: data.expires_at || (Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600)),
        user: { id: (user.id || s.user.id), email: user.email || s.user.email || '' }
      };
      writeSession(next);
      return next;
    } catch (e) {
      return s;
    }
  }

  async function getJson(path, opts) {
    var s = opts || {};
    var res = await fetch(SUPABASE_URL + path, {
      method: s.method || 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + (state.accessToken || SUPABASE_ANON_KEY),
        'Content-Type': 'application/json'
      },
      body: s.body !== undefined ? JSON.stringify(s.body) : undefined
    });
    var text = await res.text();
    var data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return data;
  }

  function buildItems(freeTips, offers, vipRows) {
    var items = [];
    (freeTips || []).forEach(function (t) {
      if (!t || !t.created_at) return;
      items.push({
        key: 'free:' + t.id,
        type: 'free',
        createdAt: t.created_at,
        title: 'Nov besplatan tip',
        body: String(t.match || '') + ' — ' + String(t.selection || '') + (t.odds ? ' (kvota ' + money(t.odds) + ')' : ''),
        href: '#tipovi'
      });
    });
    (offers || []).forEach(function (o) {
      if (!o || !o.offer_date || !o.created_at) return;
      items.push({
        key: 'daily:' + o.offer_date,
        type: 'daily',
        createdAt: o.created_at,
        title: 'Nov dnevni tip, tiket i Ludi tiket',
        body: 'Dnevna ponuda za ' + fmtDate(o.offer_date) + ' je objavljena.',
        href: '#tipovi'
      });
      items.push({
        key: 'analiza:' + o.offer_date,
        type: 'analysis',
        createdAt: o.created_at,
        title: 'Nova analiza za ' + fmtDate(o.offer_date),
        body: 'Analiza utakmica za ' + fmtDate(o.offer_date) + ' je dostupna.',
        href: '#analiza'
      });
    });
    (vipRows || []).forEach(function (v) {
      if (!v || !v.created_at) return;
      if (v.kind === 'tiket') {
        var parts = [];
        if (v.leg1_selection) parts.push(String(v.leg1_selection) + ' — kvota ' + money(v.leg1_odds));
        if (v.leg2_selection) parts.push(String(v.leg2_selection) + ' — kvota ' + money(v.leg2_odds));
        if (v.total_odds) parts.push('ukupna kvota ' + money(v.total_odds));
        items.push({
          key: 'vip:tiket:' + v.id,
          type: 'vip',
          createdAt: v.created_at,
          title: 'Postavljen je novi VIP tiket',
          body: 'Kvote: ' + parts.join(' • ') + '. Sadržaj tiketa je vidljiv samo VIP članovima.',
          href: '#vip'
        });
      } else {
        items.push({
          key: 'vip:tip:' + v.id,
          type: 'vip',
          createdAt: v.created_at,
          title: 'Postavljen je novi VIP tip',
          body: (v.selection ? 'Tip: ' + String(v.selection) + ' — ' : '') + 'kvota ' + money(v.odds) + '. Sadržaj analize je vidljiv samo VIP članovima.',
          href: '#vip'
        });
      }
    });
    items.sort(function (a, b) { return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); });
    return items;
  }

  async function fetchItems() {
    var results = await Promise.allSettled([
      getJson('/rest/v1/tips?select=id,match,selection,odds,created_at&status=eq.published&access=eq.free&order=created_at.desc&limit=20'),
      getJson('/rest/v1/daily_offers?select=offer_date,created_at&order=offer_date.desc&limit=14'),
      getJson('/rest/v1/rpc/public_vip_alerts', { method: 'POST', body: {} })
    ]);
    var freeTips = results[0].status === 'fulfilled' && Array.isArray(results[0].value) ? results[0].value : [];
    var offers = results[1].status === 'fulfilled' && Array.isArray(results[1].value) ? results[1].value : [];
    var vipRows = results[2].status === 'fulfilled' && Array.isArray(results[2].value) ? results[2].value : [];
    return buildItems(freeTips, offers, vipRows);
  }

  function newItems() {
    if (!state.seenAt) return [];
    var seen = new Date(state.seenAt).getTime();
    if (!isFinite(seen)) return [];
    return state.items.filter(function (i) { return new Date(i.createdAt).getTime() > seen; });
  }

  function updateBadge() {
    var count = newItems().length;
    var badge = $('#notifCount');
    var bell = $('#notifBell');
    if (badge) {
      badge.textContent = count ? (count > 99 ? '99+' : String(count)) : '';
      badge.hidden = !count;
    }
    if (bell) {
      bell.classList.toggle('has-new', count > 0);
      bell.setAttribute('aria-label', count ? ('Obaveštenja (' + count + ' novih)') : 'Obaveštenja');
    }
  }

  function browserNotifyAllowed() {
    return typeof window.Notification === 'function' && window.Notification.permission === 'granted';
  }

  function showBrowserNotification(item) {
    if (!browserNotifyAllowed()) return;
    try {
      var n = new window.Notification(item.title, { body: item.body, icon: '', tag: 'mg-' + item.key });
      n.onclick = function () {
        try { window.focus(); } catch (e) { /* ignorisano */ }
        var target = document.querySelector(item.href);
        if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        n.close();
      };
    } catch (e) { /* ignorisano */ }
  }

  function paintPanel() {
    var panel = $('#notifPanel');
    if (!panel) return;
    var items = state.items.slice(0, 30);
    var newSet = {};
    newItems().forEach(function (i) { newSet[i.key] = true; });
    var canPush = typeof window.Notification === 'function';
    var perm = canPush ? window.Notification.permission : 'unsupported';
    var head =
      '<div class="notif-head"><strong>Obaveštenja</strong>' +
        '<button type="button" class="notif-close" id="notifClose" aria-label="Zatvori">×</button></div>';
    var pushBtn = '';
    if (canPush && perm !== 'granted') {
      pushBtn = '<button type="button" class="notif-push-btn" id="notifPushBtn" disabled>' +
        (perm === 'denied' ? 'Obaveštenja u pregledaču su blokirana' : 'Uključi obaveštenja u pregledaču') + '</button>';
    } else if (canPush) {
      pushBtn = '<p class="notif-push-on">Obaveštenja u pregledaču su uključena (rade dok je sajt otvoren).</p>';
    }
    var listHtml;
    if (state.loading && !items.length) {
      listHtml = '<p class="notif-empty">Učitavam obaveštenja…</p>';
    } else if (!items.length) {
      listHtml = '<p class="notif-empty">Još nema obaveštenja. Kada se pojave novi tipovi, dnevna ponuda, analiza ili VIP tiket, videćeš ih ovde.</p>';
    } else {
      listHtml = '<div class="notif-list">' + items.map(function (i) {
        var icon = i.type === 'vip' ? '★' : (i.type === 'analysis' ? '📊' : (i.type === 'daily' ? '⚽' : '•'));
        return '<a class="notif-item' + (newSet[i.key] ? ' is-new' : '') + '" href="' + esc(i.href) + '" data-notif-href="' + esc(i.href) + '">' +
          '<span class="notif-icon" aria-hidden="true">' + icon + '</span>' +
          '<span class="notif-text"><strong>' + esc(i.title) + '</strong><span>' + esc(i.body) + '</span>' +
          '<em>' + esc(fmtWhen(i.createdAt)) + '</em></span>' +
        '</a>';
      }).join('') + '</div>';
    }
    panel.innerHTML = head + listHtml + (pushBtn ? '<div class="notif-push">' + pushBtn + '</div>' : '');
    var pushEl = $('#notifPushBtn');
    if (pushEl) {
      pushEl.addEventListener('click', function () {
        if (typeof window.Notification !== 'function') return;
        try {
          var p = window.Notification.requestPermission(function () { paintPanel(); });
          if (p && typeof p.then === 'function') p.then(function () { paintPanel(); }).catch(function () {});
        } catch (e) { /* ignorisano */ }
      });
    }
    var closeBtn = $('#notifClose');
    if (closeBtn) closeBtn.addEventListener('click', closePanel);
  }

  function openPanel() {
    var panel = $('#notifPanel');
    if (!panel) return;
    // Klik na zvonce otvara listu i označava sve kao viđeno (broj nestaje).
    var now = new Date().toISOString();
    state.seenAt = now;
    if (state.userId) saveSeen(state.userId, now);
    state.open = true;
    panel.hidden = false;
    var bell = $('#notifBell');
    if (bell) bell.setAttribute('aria-expanded', 'true');
    paintPanel();
    updateBadge();
  }

  function closePanel() {
    var panel = $('#notifPanel');
    state.open = false;
    if (panel) panel.hidden = true;
    var bell = $('#notifBell');
    if (bell) bell.setAttribute('aria-expanded', 'false');
  }

  function togglePanel() {
    if (state.open) closePanel();
    else openPanel();
  }

  async function refresh(opts) {
    var silent = Boolean(opts && opts.silent);
    if (!IS_SUPABASE) return;
    var session = readSession();
    if (!session) { reset(); return; }
    if (state.userId !== session.user.id) {
      // Nov prijavljen korisnik: prvo učitavanje samo beleži početno vreme.
      state.userId = session.user.id;
      state.accessToken = session.access_token;
      state.items = [];
      state.knownKeys = null;
      var seen = loadSeen(session.user.id);
      if (!seen) {
        seen = new Date().toISOString();
        saveSeen(session.user.id, seen);
      }
      state.seenAt = seen;
      closePanel();
    }
    var fresh = await ensureFreshSession(session);
    state.accessToken = fresh.access_token;
    if (state.loading) return;
    state.loading = true;
    try {
      var items = await fetchItems();
      var previous = state.knownKeys;
      state.items = items;
      var keys = {};
      items.forEach(function (i) { keys[i.key] = true; });
      // Browser obaveštenje samo za stavke koje su se pojavile dok je stranica otvorena.
      if (previous && !silent) {
        items.filter(function (i) { return !previous[i.key]; })
          .sort(function (a, b) { return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(); })
          .slice(-3)
          .forEach(showBrowserNotification);
      }
      state.knownKeys = keys;
    } catch (e) {
      // Mrežna greška: zadrži postojeću listu.
    } finally {
      state.loading = false;
    }
    updateBadge();
    if (state.open) paintPanel();
  }

  function reset() {
    state.userId = null;
    state.accessToken = null;
    state.items = [];
    state.knownKeys = null;
    state.seenAt = null;
    closePanel();
  }

  function mountPanel() {
    if ($('#notifPanel')) return;
    var panel = document.createElement('div');
    panel.id = 'notifPanel';
    panel.className = 'notif-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Obaveštenja');
    document.body.appendChild(panel);
  }

  function wire() {
    document.addEventListener('click', function (e) {
      var bell = e.target.closest && e.target.closest('#notifBell');
      if (bell) { togglePanel(); return; }
      var item = e.target.closest && e.target.closest('.notif-item');
      if (item) {
        var href = item.getAttribute('data-notif-href') || item.getAttribute('href');
        closePanel();
        if (href) {
          var target = document.querySelector(href);
          if (target && target.scrollIntoView) {
            e.preventDefault();
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            try { history.replaceState(null, '', href); } catch (err) { /* ignorisano */ }
          }
        }
        return;
      }
      if (state.open && !(e.target.closest && e.target.closest('#notifPanel'))) closePanel();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.open) closePanel();
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refresh({ silent: false });
    });
    if (state.timer) clearInterval(state.timer);
    state.timer = setInterval(function () { if (!document.hidden) refresh({ silent: false }); }, POLL_MS);
  }

  window.MGNotif = {
    refresh: function () { refresh({ silent: false }); },
    reset: reset
  };

  function start() {
    mountPanel();
    wire();
    refresh({ silent: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

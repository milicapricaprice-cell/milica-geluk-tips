/* MILICA GELUK | Football Tips — Win/Lose oznake na karticama tipova
 * 1) Na karticama tipova prikazuje Win (svetlo zeleno, svetluca) ili Lose (crveno).
 * 2) Menja stare oznake "Dobitak"/"Gubitak" u "Win"/"Lose" svuda na sajtu.
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var SUPA_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  var SUPA_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  var HAS_DB = /^https?:\/\//i.test(SUPA_URL) && SUPA_KEY.length > 20;
  var SESSION_KEY = 'mg_supabase_session_v1';

  var tipOutcomes = {};

  function getSession() {
    try {
      var raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (s && s.access_token && s.user && s.user.id) return s;
    } catch (e) { /* neispravna sesija */ }
    return null;
  }

  function rest(path, opts) {
    if (!HAS_DB) return Promise.reject(new Error('Baza nije povezana.'));
    var o = opts || {};
    var session = getSession();
    var token = (session && session.access_token) || SUPA_KEY;
    var headers = { apikey: SUPA_KEY, Authorization: 'Bearer ' + token };
    if (o.body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(SUPA_URL + '/rest/v1/' + path, {
      method: o.method || 'GET',
      headers: headers,
      body: o.body !== undefined ? JSON.stringify(o.body) : undefined
    }).then(function (res) {
      if (!res.ok) throw new Error('Supabase ' + res.status);
      return res.json();
    });
  }

  function injectCss() {
    if (document.getElementById('statusCss')) return;
    var css = document.createElement('style');
    css.id = 'statusCss';
    css.textContent =
      '@keyframes mgWinGlow {' +
        '0%,100%{box-shadow:0 0 3px rgba(31,201,138,.55)}' +
        '50%{box-shadow:0 0 14px 3px rgba(31,201,138,.95)}' +
      '}' +
      '.outcome-badge.outcome-win{color:#effff9!important;background:rgba(31,201,138,.32)!important;' +
        'border-color:#35e8a4!important;animation:mgWinGlow 1.5s ease-in-out infinite}' +
      '.outcome-badge.outcome-loss{color:#fff3f3!important;background:rgba(255,59,59,.32)!important;' +
        'border-color:#ff5a5a!important;box-shadow:0 0 10px rgba(255,60,60,.4)}' +
      '.tip-card.is-win-card{border-color:rgba(31,201,138,.6)!important;box-shadow:0 0 18px rgba(31,201,138,.22)}' +
      '.tip-card.is-loss-card{border-color:rgba(255,80,80,.55)!important;box-shadow:0 0 14px rgba(255,60,60,.18)}' +
      '.status-row{margin-bottom:8px;display:flex;align-items:center;gap:8px}' +
      '.status-row .outcome-badge{font-size:12px;padding:4px 12px;letter-spacing:.08em}';
    document.head.appendChild(css);
  }

  function makeBadge(outcome) {
    if (outcome !== 'dobitak' && outcome !== 'gubitak') return null;
    var span = document.createElement('span');
    span.className = 'outcome-badge ' + (outcome === 'dobitak' ? 'outcome-win' : 'outcome-loss');
    span.textContent = outcome === 'dobitak' ? 'Win' : 'Lose';
    return span;
  }

  /* Menja tekst postojecih oznaka: Dobitak -> Win, Gubitak -> Lose. */
  function upgradeBadges(root) {
    var scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('.outcome-badge').forEach(function (el) {
      if (el.closest('.status-row.injected')) return;
      if (el.classList.contains('outcome-win')) el.textContent = 'Win';
      else if (el.classList.contains('outcome-loss')) el.textContent = 'Lose';
    });
  }

  function addCardStatus(card, outcome) {
    if (!card || card.getAttribute('data-status-added') === '1') return;
    if (card.querySelector('.status-row.injected')) return;
    var badge = makeBadge(outcome);
    if (!badge) return;
    card.setAttribute('data-status-added', '1');
    card.classList.remove('is-win-card', 'is-loss-card');
    card.classList.add(outcome === 'dobitak' ? 'is-win-card' : 'is-loss-card');
    var row = document.createElement('div');
    row.className = 'status-row injected';
    row.appendChild(badge);
    card.insertBefore(row, card.firstChild);
  }

  function loadTipOutcomes() {
    var p1 = rest('tips?select=id,outcome&status=eq.published').catch(function () { return []; });
    var p2 = rest('rpc/public_moji_tipovi', { method: 'POST', body: {} }).catch(function () { return []; });
    return Promise.all([p1, p2]).then(function (res) {
      var map = {};
      [res[0], res[1]].forEach(function (rows) {
        (Array.isArray(rows) ? rows : []).forEach(function (r) { if (r && r.id) map[r.id] = r.outcome; });
      });
      tipOutcomes = map;
      applyTipCards();
    }).catch(function () { /* nema dozvole ili nema veze */ });
  }

  function applyTipCards() {
    document.querySelectorAll('#mojiArea .tip-card[id^="tip-"], #freeFeedList .tip-card[id^="tip-"], #freeTipsGrid .tip-card[id^="tip-"]').forEach(function (card) {
      if (card.querySelector('.ticket-legs')) return;
      var id = card.id.slice(4);
      var outcome = tipOutcomes[id];
      if (outcome === 'dobitak' || outcome === 'gubitak') addCardStatus(card, outcome);
    });
  }

  function observe() {
    if (typeof MutationObserver === 'undefined') return;
    var runBadges = function () { upgradeBadges(document); };
    var debounce = function (fn) {
      var t = null;
      return function () { clearTimeout(t); t = setTimeout(fn, 60); };
    };
    var watch = function (selector, fn) {
      var el = document.querySelector(selector);
      if (!el) return;
      var obs = new MutationObserver(debounce(fn));
      obs.observe(el, { childList: true, subtree: true, characterData: true });
    };
    var refreshTips = debounce(function () { applyTipCards(); runBadges(); });
    watch('#mojiArea', refreshTips);
    watch('#freeFeedList', refreshTips);
    watch('#freeTipsGrid', refreshTips);
    watch('#autoFreeGrid', runBadges);
  }

  function init() {
    injectCss();
    upgradeBadges(document);
    observe();
    loadTipOutcomes();
    // Povremeno osveži prikaz ishoda dok je stranica otvorena.
    setInterval(loadTipOutcomes, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

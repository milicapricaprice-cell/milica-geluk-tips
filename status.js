/* MILICA GELUK | Football Tips — status VIP tiketa i Win/Lose oznake
 * 1) U admin tabeli VIP tiketa dodaje izbor ishoda (Na cekanju / Dobitak / Gubitak / Vraceno).
 * 2) Na karticama tipova i VIP tiketa prikazuje Win (svetlo zeleno, svetluca) ili Lose (crveno).
 * 3) Menja stare oznake "Dobitak"/"Gubitak" u "Win"/"Lose" svuda na sajtu.
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var SUPA_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  var SUPA_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  var HAS_DB = /^https?:\/\//i.test(SUPA_URL) && SUPA_KEY.length > 20;
  var SESSION_KEY = 'mg_supabase_session_v1';

  var tipOutcomes = {};
  var ticketOutcomes = [];

  function getSession() {
    try {
      var raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (s && s.access_token && s.user && s.user.id) return s;
    } catch (e) { /* neispravna sesija */ }
    return null;
  }

  function rest(path) {
    if (!HAS_DB) return Promise.reject(new Error('Baza nije povezana.'));
    var session = getSession();
    var token = (session && session.access_token) || SUPA_KEY;
    return fetch(SUPA_URL + '/rest/v1/' + path, {
      headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + token }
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
      '.status-row .outcome-badge{font-size:12px;padding:4px 12px;letter-spacing:.08em}' +
      '.ticket-outcome-cell .outcome-editor{margin:0}';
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
    return rest('tips?select=id,outcome&status=eq.published').then(function (rows) {
      var map = {};
      (Array.isArray(rows) ? rows : []).forEach(function (r) { map[r.id] = r.outcome; });
      tipOutcomes = map;
      applyTipCards();
    }).catch(function () { /* nema dozvole ili nema veze */ });
  }

  function applyTipCards() {
    document.querySelectorAll('#vipArea .tip-card[id^="tip-"], #freeTipsGrid .tip-card[id^="tip-"]').forEach(function (card) {
      if (card.querySelector('.ticket-legs')) return;
      var id = card.id.slice(4);
      var outcome = tipOutcomes[id];
      if (outcome === 'dobitak' || outcome === 'gubitak') addCardStatus(card, outcome);
    });
  }

  function normText(v) {
    return String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function loadTicketOutcomes() {
    return rest('vip_tickets?select=id,title,leg1_match,leg2_match,total_odds,outcome&status=eq.published').then(function (rows) {
      ticketOutcomes = Array.isArray(rows) ? rows : [];
      applyTicketCards();
    }).catch(function () { /* nema dozvole ili nema veze */ });
  }

  function applyTicketCards() {
    if (!ticketOutcomes.length) return;
    document.querySelectorAll('#vipArea .ticket-card').forEach(function (card) {
      if (card.getAttribute('data-status-added') === '1') return;
      var legEls = card.querySelectorAll('.ticket-leg strong');
      var totalEl = card.querySelector('.ticket-total strong');
      var l1 = normText(legEls[0] ? legEls[0].textContent : '');
      var l2 = normText(legEls[1] ? legEls[1].textContent : '');
      var total = totalEl ? Number(String(totalEl.textContent).replace(',', '.')) : null;
      var found = ticketOutcomes.find(function (t) {
        return normText(t.leg1_match) === l1 && normText(t.leg2_match) === l2 &&
          (total == null || Math.abs(Number(t.total_odds) - total) < 0.02);
      });
      if (found && (found.outcome === 'dobitak' || found.outcome === 'gubitak')) {
        addCardStatus(card, found.outcome);
      }
    });
  }

  /* ---------- Admin: ishod u tabeli VIP tiketa ---------- */

  function outcomeSelectHtml(id, current) {
    var cur = current || 'na cekanju';
    var opt = function (value, label) {
      return '<option value="' + value + '"' + (cur === value ? ' selected' : '') + '>' + label + '</option>';
    };
    return '<div class="outcome-editor">' +
      '<select class="outcome-select" data-ticket-outcome-select="' + id + '" aria-label="Ishod VIP tiketa">' +
        opt('na cekanju', 'Na čekanju') +
        opt('dobitak', 'Dobitak (Win)') +
        opt('gubitak', 'Gubitak (Lose)') +
        opt('vraceno', 'Vraćeno') +
      '</select>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-save-ticket-outcome="' + id + '">Sačuvaj</button>' +
    '</div>';
  }

  function loadAdminTicketOutcomes() {
    return rest('vip_tickets?select=id,outcome&order=created_at.desc').then(function (rows) {
      var map = {};
      (Array.isArray(rows) ? rows : []).forEach(function (r) { map[r.id] = r.outcome; });
      injectAdminCells(map);
    }).catch(function () { /* nije admin ili nema veze */ });
  }

  function injectAdminCells(map) {
    var body = document.getElementById('adminTicketsBody');
    if (!body) return;
    body.querySelectorAll('tr').forEach(function (tr) {
      if (tr.querySelector('.ticket-outcome-cell')) return;
      var editBtn = tr.querySelector('[data-edit-ticket]');
      if (!editBtn) return;
      var id = editBtn.getAttribute('data-edit-ticket');
      var td = document.createElement('td');
      td.className = 'ticket-outcome-cell';
      td.innerHTML = outcomeSelectHtml(id, map[id]);
      var actionTd = editBtn.closest('td');
      if (actionTd && actionTd.parentNode === tr) tr.insertBefore(td, actionTd);
      else tr.appendChild(td);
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
    var refreshTickets = debounce(function () { applyTicketCards(); runBadges(); });
    var scheduleTicketRefresh = refreshTickets; // alias za kasnije pozivanje
    watch('#vipArea', function () { refreshTips(); setTimeout(scheduleTicketRefresh, 80); });
    watch('#freeTipsGrid', refreshTips);
    watch('#autoFreeGrid', runBadges);
    watch('#vipHistory', runBadges);
    watch('#adminTicketsBody', function () { loadAdminTicketOutcomes(); runBadges(); });
  }

  function init() {
    injectCss();
    upgradeBadges(document);
    observe();
    loadTipOutcomes();
    loadTicketOutcomes();
    loadAdminTicketOutcomes();
    // Kada se ishod sacuva u adminu, osvezi kartice i tabelu.
    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-save-ticket-outcome]') : null;
      if (!btn) return;
      setTimeout(function () { loadTicketOutcomes(); loadAdminTicketOutcomes(); }, 1200);
    });
    // Povremeno osvezi prikaz ishoda dok je korisnik prijavljen.
    setInterval(function () {
      if (getSession()) { loadTicketOutcomes(); loadAdminTicketOutcomes(); }
    }, 15000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

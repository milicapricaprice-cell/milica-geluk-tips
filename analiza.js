/* MILICA GELUK | Football Tips — besplatni alat: 3+, GG, H1 GG */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const CFG = window.APP_CONFIG || {};
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;

  let selectedDate = todayStr();

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  async function supaFetch(path) {
    if (!IS_SUPABASE) throw new Error('Supabase nije konfigurisan.');
    const res = await fetch(SUPABASE_URL + path, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY }
    });
    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!res.ok) throw new Error((data && (data.message || data.error)) || ('Greška (' + res.status + ')'));
    return data;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderList(container, items, type) {
    if (!container) return;
    if (!items || !items.length) { container.innerHTML = '<p class="muted">Nema rezultata.</p>'; return; }
    container.innerHTML = items.map((it) => {
      const home = escapeHtml(it.home_team || it.home || '');
      const away = escapeHtml(it.away_team || it.away || '');
      const comp = escapeHtml(it.competition || it.league || '');
      const kickoff = it.kickoff_at ? new Date(it.kickoff_at).toLocaleTimeString('sr-RS', { hour: '2-digit', minute: '2-digit' }) : '';
      const odds = it.odds != null ? Number(it.odds).toFixed(2) : '';
      const card =
        '<div class="an-match is-clickable" tabindex="0" role="button" data-match-id="' + escapeHtml(it.id || '') + '" data-type="' + escapeHtml(type) + '">' +
          '<div class="an-match-main">' +
            '<span class="an-teams">' + home + ' – ' + away + '</span>' +
            '<span class="an-comp">' + comp + '</span>' +
          '</div>' +
          '<div class="an-match-side">' +
            (kickoff ? '<span class="an-time">' + kickoff + '</span>' : '') +
            (odds ? '<span class="an-odds">' + odds + '</span>' : '') +
          '</div>' +
        '</div>';
      return card;
    }).join('');
    // click handlers
    container.querySelectorAll('.an-match.is-clickable').forEach((card) => {
      card.addEventListener('click', () => showMatchDetail(card, items));
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showMatchDetail(card, items); } });
    });
  }

  function showMatchDetail(card, items) {
    const id = card.dataset.matchId;
    const item = items.find((it) => String(it.id) === String(id));
    if (!item) return;
    const home = item.home_team || item.home || '';
    const away = item.away_team || item.away || '';
    const comp = item.competition || item.league || '';
    const kickoff = item.kickoff_at ? new Date(item.kickoff_at).toLocaleString('sr-RS') : '';
    const analysis = item.analysis || item.note || '';
    const detail = document.createElement('div');
    detail.className = 'an-detail';
    detail.innerHTML =
      '<div class="an-detail-head">' +
        '<strong>' + escapeHtml(home) + ' – ' + escapeHtml(away) + '</strong>' +
        '<button type="button" class="an-detail-close" aria-label="Zatvori">×</button>' +
      '</div>' +
      (comp ? '<div class="muted">' + escapeHtml(comp) + '</div>' : '') +
      (kickoff ? '<div class="muted">' + escapeHtml(kickoff) + '</div>' : '') +
      (analysis ? '<p>' + escapeHtml(analysis) + '</p>' : '');
    // remove existing detail
    const existing = card.parentElement.querySelector('.an-detail');
    if (existing) existing.remove();
    card.insertAdjacentElement('afterend', detail);
    detail.querySelector('.an-detail-close').addEventListener('click', () => detail.remove());
  }

  async function runAnalysis() {
    const dateInput = $('#anDate');
    const date = dateInput && dateInput.value ? dateInput.value : selectedDate;
    selectedDate = date;
    const status = $('#anStatus');
    if (status) status.textContent = 'Učitavanje…';
    try {
      const data = await supaFetch('/rest/v1/rpc/get_analysis?date=' + encodeURIComponent(date));
      const res = data || {};
      const three = res.three_plus || res.three || [];
      const gg = res.gg || [];
      const htgg = res.h1_gg || res.htgg || [];
      const fixtures = res.fixtures || [];
      renderList($('#anThree'), three, '3+');
      renderList($('#anGg'), gg, 'gg');
      renderList($('#anHtgg'), htgg, 'h1gg');
      renderList($('#anFixtures'), fixtures, 'fixture');
      if (status) status.textContent = 'Završeno. ' + (three.length + gg.length + htgg.length) + ' parova.';
    } catch (e) {
      if (status) status.textContent = e.message || 'Greška';
      renderList($('#anThree'), [], '3+');
      renderList($('#anGg'), [], 'gg');
      renderList($('#anHtgg'), [], 'h1gg');
      renderList($('#anFixtures'), [], 'fixture');
    }
  }

  function init() {
    const dateInput = $('#anDate');
    if (dateInput) {
      dateInput.value = selectedDate;
      dateInput.addEventListener('change', () => { selectedDate = dateInput.value; });
    }
    const runBtn = $('#anRun');
    if (runBtn) runBtn.addEventListener('click', runAnalysis);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

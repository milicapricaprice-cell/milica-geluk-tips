/* MILICA GELUK | Football Tips — chat kanal (tipovi zajednice)
 *
 * Gost ili prijavljen korisnik šalje SAMO: meč, tip (upisuje ga sam) i kvotu.
 * Nema imena ni email-a. Forma i baza zajedno ograničavaju unos.
 * Admin može da obriše nepoželjan unos.
 */
(function () {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;
  const SESSION_KEY = 'mg_supabase_session_v1';
  const COOLDOWN_KEY = 'mg_chat_cooldown_v1';
  const COOLDOWN_MS = 15000;
  const MATCH_SIDE = "[\\p{L}\\p{N}][\\p{L}\\p{N} .,'&()\\/]{1,38}";
  const MATCH_RE = new RegExp('^' + MATCH_SIDE + '\\s*[-–]\\s*' + MATCH_SIDE + '$', 'u');
  const MATCH_CHARS_RE = /^[\p{L}\p{N} .,'&()\/–-]+$/u;
  const PICK_CHARS_RE = /^[\p{L}\p{N} .,'&()\/+–-]+$/u;

  const $ = (sel, root) => (root || document).querySelector(sel);

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  const dtFormatter = new Intl.DateTimeFormat('sr-RS', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  function fmtDateTime(value) {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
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

  function setStatus(text, isError) {
    const el = $('#chatStatus');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; el.classList.remove('is-error', 'is-success'); return; }
    el.textContent = text;
    el.hidden = false;
    el.classList.toggle('is-error', Boolean(isError));
    el.classList.toggle('is-success', !isError);
  }

  /* ---------- Validacija (ista pravila kao u bazi) ---------- */

  function normalizeMatch(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function validateMatch(value) {
    const match = normalizeMatch(value);
    if (!match) return { error: 'Unesi meč u formatu "Domaćin - Gost".' };
    if (match.length < 5 || match.length > 80) return { error: 'Meč mora imati između 5 i 80 znakova.' };
    if (!MATCH_CHARS_RE.test(match)) return { error: 'Meč može da sadrži samo slova, brojeve i znakove . , \' & ( ) / -' };
    if (!MATCH_RE.test(match)) return { error: 'Meč mora da bude u formatu "Domaćin - Gost", npr. Sampdorija - Verona.' };
    return { value: match };
  }

  function validatePick(value) {
    const pick = String(value || '').replace(/\s+/g, ' ').trim();
    if (!pick) return { error: 'Upiši tip, npr. 2, GG ili domaćin pobeđuje.' };
    if (pick.length < 1 || pick.length > 40) return { error: 'Tip može imati najviše 40 znakova.' };
    if (!PICK_CHARS_RE.test(pick)) return { error: 'Tip može da sadrži samo slova, brojeve i znakove . , \' & ( ) / + -' };
    return { value: pick };
  }

  function validateOdds(value) {
    const raw = String(value == null ? '' : value).trim().replace(',', '.');
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw)) return { error: 'Kvota mora biti broj sa najviše dve decimale, npr. 1.60.' };
    const odds = Number(raw);
    if (!isFinite(odds) || odds < 1.01 || odds > 100) return { error: 'Kvota mora biti između 1.01 i 100.' };
    return { value: Math.round(odds * 100) / 100 };
  }

  /* ---------- Admin provera ---------- */

  let adminCache = null;
  let adminCheckedFor = null;

  async function checkAdmin() {
    const session = getSession();
    if (!session) return false;
    if (adminCheckedFor === session.user.id && adminCache !== null) return adminCache;
    try {
      const rows = await rest('profiles?select=role&id=eq.' + encodeURIComponent(session.user.id));
      const profile = Array.isArray(rows) && rows[0] ? rows[0] : null;
      adminCache = Boolean(profile && profile.role === 'admin');
    } catch (e) {
      adminCache = false;
    }
    adminCheckedFor = session.user.id;
    return adminCache;
  }

  /* ---------- Lista ---------- */

  function itemHtml(row, isAdmin) {
    const pick = String(row.pick || '');
    const label = pick;
    const odds = Number(row.odds);
    return (
      '<article class="chat-item" data-chat-id="' + esc(row.id) + '">' +
        '<div class="chat-item-main">' +
          '<span class="chat-match">' + esc(row.match) + '</span>' +
          '<span class="chat-pick" title="Tip">' + esc(label) + '</span>' +
          '<span class="chat-odds" title="Kvota">' + (isFinite(odds) ? odds.toFixed(2) : '—') + '</span>' +
        '</div>' +
        '<div class="chat-item-foot">' +
          '<span class="chat-meta">Gost • ' + esc(fmtDateTime(row.created_at)) + '</span>' +
          (isAdmin ? '<button class="chat-delete" type="button" data-chat-delete="' + esc(row.id) + '" aria-label="Obriši tip">×</button>' : '') +
        '</div>' +
      '</article>'
    );
  }

  let lastList = [];
  let loadBusy = false;

  async function loadChat() {
    const list = $('#chatList');
    const count = $('#chatCount');
    if (!list || loadBusy) return;
    if (!IS_SUPABASE) {
      list.innerHTML = '<p class="an-empty">Chat trenutno nije povezan sa bazom.</p>';
      return;
    }
    loadBusy = true;
    try {
      const rows = await rest('chat_picks?select=*&order=created_at.desc&limit=50');
      lastList = Array.isArray(rows) ? rows : [];
      const isAdmin = await checkAdmin();
      if (count) count.textContent = lastList.length ? srPlural(lastList.length, 'tip', 'tipa', 'tipova') : 'Nema tipova';
      if (!lastList.length) {
        list.innerHTML = '<p class="an-empty">Još nema tipova u chatu. Pošalji prvi.</p>';
        return;
      }
      list.innerHTML = lastList.map((row) => itemHtml(row, isAdmin)).join('');
    } catch (err) {
      const msg = String((err && err.message) || '').toLowerCase();
      const missing = (err && err.code === '42P01') || msg.indexOf('chat_picks') !== -1 || msg.indexOf('does not exist') !== -1 || msg.indexOf('relation') !== -1;
      list.innerHTML = '<p class="an-empty">' +
        (missing
          ? 'Chat još nije aktiviran u bazi. Administrator treba da pokrene SQL iz supabase/migrations/20261228000001_chat_picks.sql.'
          : 'Tipove nije moguće učitati. ' + esc((err && err.message) || 'Pokušaj ponovo.')) +
        '</p>';
    } finally {
      loadBusy = false;
    }
  }

  /* ---------- Slanje ---------- */

  function cooldownLeft() {
    try {
      const until = Number(window.localStorage.getItem(COOLDOWN_KEY) || 0);
      return Math.max(0, until - Date.now());
    } catch (e) { return 0; }
  }

  function startCooldown() {
    try { window.localStorage.setItem(COOLDOWN_KEY, String(Date.now() + COOLDOWN_MS)); } catch (e) { /* ignorisano */ }
  }

  function initForm() {
    const form = $('#chatForm');
    if (!form) return;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setStatus('', false);

      const matchRes = validateMatch(($('#chatMatch') || {}).value);
      if (matchRes.error) return setStatus(matchRes.error, true);
      const pickRes = validatePick(($('#chatPick') || {}).value);
      if (pickRes.error) return setStatus(pickRes.error, true);
      const oddsRes = validateOdds(($('#chatOdds') || {}).value);
      if (oddsRes.error) return setStatus(oddsRes.error, true);

      if (!IS_SUPABASE) return setStatus('Slanje trenutno nije moguće: baza nije povezana.', true);
      if (cooldownLeft() > 0) {
        return setStatus('Sačekaj ' + Math.ceil(cooldownLeft() / 1000) + ' s pre sledećeg tipa.', true);
      }

      const submit = $('#chatSubmit');
      const label = submit ? submit.textContent : '';
      if (submit) { submit.disabled = true; submit.textContent = 'Šaljem…'; }
      try {
        await rest('chat_picks', {
          method: 'POST',
          prefer: 'return=minimal',
          body: { match: matchRes.value, pick: pickRes.value, odds: oddsRes.value }
        });
        startCooldown();
        form.reset();
        setStatus('Tip je poslat u chat.', false);
        toast('Tip je poslat u chat.');
        await loadChat();
      } catch (err) {
        const msg = String((err && err.message) || '').toLowerCase();
        if (msg.indexOf('chat_picks') !== -1 || msg.indexOf('does not exist') !== -1) {
          setStatus('Chat još nije aktiviran u bazi. Administrator treba da pokrene SQL iz supabase/migrations/20261228000001_chat_picks.sql.', true);
        } else if (msg.indexOf('row-level security') !== -1 || msg.indexOf('permission denied') !== -1) {
          setStatus('Tip nije poslat: unos nije dozvoljen.', true);
        } else {
          setStatus('Tip nije poslat. ' + ((err && err.message) || 'Pokušaj ponovo.'), true);
        }
      } finally {
        if (submit) { submit.disabled = false; submit.textContent = label || 'Pošalji tip'; }
      }
    });
  }

  /* ---------- Admin brisanje ---------- */

  function initDelete() {
    document.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-chat-delete]');
      if (!btn) return;
      const id = btn.dataset.chatDelete;
      if (!id) return;
      btn.disabled = true;
      try {
        await rest('chat_picks?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
        toast('Tip je obrisan iz chata.');
        await loadChat();
      } catch (err) {
        toast('Tip nije obrisan. ' + ((err && err.message) || 'Pokušaj ponovo.'), true);
        btn.disabled = false;
      }
    });
  }

  function init() {
    if (!$('#chatForm')) return;
    initForm();
    initDelete();
    loadChat();
    setInterval(() => {
      const section = $('#chat');
      if (section && !document.hidden) loadChat();
    }, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) loadChat(); });
    window.addEventListener('storage', (event) => {
      if (!event || event.key === SESSION_KEY) { adminCheckedFor = null; loadChat(); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

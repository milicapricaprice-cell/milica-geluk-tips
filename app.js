/* MILICA GELUK | Football Tips — aplikacija
 *
 * Radi u dva režima:
 *  1) Supabase režim  — kada su SUPABASE_URL i SUPABASE_ANON_KEY podešeni u config.js.
 *  2) Lokalni demo režim — kada nema Supabase podataka; sve se čuva u localStorage.
 *
 * Frontend koristi samo anon ključ. Pristup VIP sadržaju i admin funkcijama
 * u Supabase režimu štiti baza preko RLS pravila (vidi supabase/migrations).
 */
(function () {
  'use strict';

  /* =========================================================
   * 1. KONFIGURACIJA I POMOĆNE FUNKCIJE
   * ========================================================= */
  const CFG = window.APP_CONFIG || {};
  const PLANS = Array.isArray(CFG.PLANS) ? CFG.PLANS : [];
  const PLAN_NAMES = { weekly: 'Nedeljna', monthly: 'Mesečna', season: 'Sezonska' };
  const PLAN_DAYS = { weekly: 7, monthly: 30, season: 180 };
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;

  const SUPABASE_SESSION_KEY = 'mg_supabase_session_v1';
  const DEMO_DB_KEY = 'mg_demo_db_v1';
  const DEMO_SESSION_KEY = 'mg_demo_session_v1';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* privatni režim */ }
  }
  function storageRemove(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* ignorisano */ }
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function addDaysStr(dateStr, days) {
    const parts = String(dateStr).slice(0, 10).split('-').map(Number);
    const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    d.setDate(d.getDate() + days);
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
    if (!value) return 'Termin nije određen';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '—';
    return dtFormatter.format(d);
  }

  function toLocalInput(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function srPlural(n, one, few, many) {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + ' ' + one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' ' + few;
    return n + ' ' + many;
  }

  function sortTips(tips) {
    return (Array.isArray(tips) ? tips.slice() : []).sort((a, b) => {
      const ka = a.kickoff_at ? new Date(a.kickoff_at).getTime() : Infinity;
      const kb = b.kickoff_at ? new Date(b.kickoff_at).getTime() : Infinity;
      if (ka !== kb) return ka - kb;
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }

  function sortTipsNewest(tips) {
    return (Array.isArray(tips) ? tips.slice() : []).sort((a, b) => {
      const ka = a.kickoff_at ? new Date(a.kickoff_at).getTime() : -Infinity;
      const kb = b.kickoff_at ? new Date(b.kickoff_at).getTime() : -Infinity;
      if (ka !== kb) return kb - ka;
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }

  function initialsOf(profile) {
    const source = (profile && (profile.full_name || profile.email)) || '?';
    const parts = String(source).trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return String(source).trim().slice(0, 2).toUpperCase();
  }

  function isEmailValid(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  function friendlyError(err) {
    if (err && err.friendly) return err.message;
    const msg = String((err && err.message) || '').toLowerCase();
    if (msg.includes('invalid login credentials')) return 'Pogrešan email ili lozinka.';
    if (msg.includes('email not confirmed')) return 'Potvrdi email adresu pre prijave.';
    if (msg.includes('already registered') || msg.includes('already been registered') || msg.includes('user already exists') || msg.includes('already exists')) {
      return 'Nalog sa ovim email-om već postoji.';
    }
    if (msg.includes('password') && (msg.includes('least') || msg.includes('short') || msg.includes('6 characters'))) {
      return 'Lozinka mora imati najmanje 6 znakova.';
    }
    if (msg.includes('unable to validate email') || msg.includes('invalid email') || msg.includes('email address is invalid')) {
      return 'Email adresa nije ispravna.';
    }
    if (msg.includes('rate limit') || msg.includes('too many') || msg.includes('over_email_send_rate_limit')) {
      return 'Previše pokušaja. Sačekaj malo i pokušaj ponovo.';
    }
    if (msg.includes('row-level security') || msg.includes('permission denied') || msg.includes('not allowed')) {
      return 'Nemaš dozvolu za ovu akciju.';
    }
    if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed')) {
      return 'Nema veze sa serverom. Proveri internet vezu i pokušaj ponovo.';
    }
    return err && err.message ? `Greška: ${err.message}` : 'Došlo je do greške. Pokušaj ponovo.';
  }

  function demoError(message) {
    const err = new Error(message);
    err.friendly = true;
    return err;
  }

  /* =========================================================
   * 2. STANJE APLIKACIJE
   * ========================================================= */
  const state = {
    session: null,        // { user: { id, email } }
    profile: null,        // { id, email, full_name, role, ... }
    membership: null,     // aktivna članarina ili poslednja
    freeTips: [],
    vipTips: [],
    vipTickets: [],
    adminTips: [],
    adminTickets: [],
    profiles: [],
    memberships: [],
    unreadMessages: 0,
    authView: 'login',
    loading: true
  };

  function isAdmin() { return Boolean(state.profile && state.profile.role === 'admin'); }

  function hasActiveMembership() {
    const m = state.membership;
    if (!m || m.status !== 'active') return false;
    const today = todayStr();
    return String(m.starts_at).slice(0, 10) <= today && String(m.expires_at).slice(0, 10) >= today;
  }

  function canSeeVip() { return isAdmin() || hasActiveMembership(); }

  /* =========================================================
   * 3. SUPABASE BACKEND (Auth REST + PostgREST, bez eksternih biblioteka)
   * ========================================================= */
  let supaSession = null;

  function loadSupaSession() {
    const raw = storageGet(SUPABASE_SESSION_KEY);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw);
      if (s && s.access_token && s.refresh_token && s.user && s.user.id) return s;
    } catch (e) { /* neispravna sesija */ }
    return null;
  }

  function saveSupaSession(session) {
    supaSession = session;
    if (session) storageSet(SUPABASE_SESSION_KEY, JSON.stringify(session));
    else storageRemove(SUPABASE_SESSION_KEY);
  }

  function extractErrorMessage(data, fallback) {
    if (!data) return fallback;
    if (typeof data === 'string') return data;
    return data.error_description || data.msg || data.message || data.error || data.hint || fallback;
  }

  async function supaRequest(path, opts) {
    const options = opts || {};
    const headers = Object.assign({ apikey: SUPABASE_ANON_KEY }, options.headers || {});
    const token = options.token || (supaSession && supaSession.access_token) || '';
    headers.Authorization = `Bearer ${token || SUPABASE_ANON_KEY}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    let res;
    try {
      res = await fetch(SUPABASE_URL + path, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
      });
    } catch (e) {
      throw new Error('Nema veze sa serverom. Proveri internet vezu.');
    }

    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }

    if (!res.ok) {
      const err = new Error(extractErrorMessage(data, `Greška (${res.status})`));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function supaRest(query, opts) {
  if (supaSession && supaSession.refresh_token) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (!supaSession.expires_at || supaSession.expires_at - 60 < nowSec) {
      try { await supaRefreshSession(); } catch (e) { /* nastavi sa postojećim tokenom */ }
    }
  }
  try {
    return await supaRequest('/rest/v1/' + query, opts);
  } catch (e) {
    const msg = String((e && e.message) || '').toLowerCase();
    if (e && e.status === 401 && (msg.indexOf('jwt') !== -1 || msg.indexOf('expired') !== -1) && supaSession && supaSession.refresh_token) {
      try { await supaRefreshSession(); return await supaRequest('/rest/v1/' + query, opts); } catch (e2) { /* propusti */ }
    }
    throw e;
  }
}

  function sessionFromAuthPayload(data) {
    const user = data && data.user ? data.user : {};
    const expiresAt = data.expires_at || (Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600));
    const session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: expiresAt,
      user: { id: user.id, email: user.email || '' }
    };
    saveSupaSession(session);
    state.session = { user: { id: session.user.id, email: session.user.email } };
    return session;
  }

  async function supaRefreshSession() {
    if (!supaSession || !supaSession.refresh_token) throw new Error('Nema sesije.');
    const data = await supaRequest('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: supaSession.refresh_token },
      token: SUPABASE_ANON_KEY
    });
    return sessionFromAuthPayload(data);
  }

  const supaBackend = {
    mode: 'supabase',

    async restore() {
      supaSession = loadSupaSession();
      if (!supaSession) { state.session = null; return false; }
      const nowSec = Math.floor(Date.now() / 1000);
      try {
        if (!supaSession.expires_at || supaSession.expires_at - 60 < nowSec) {
          await supaRefreshSession();
        }
        const user = await supaRequest('/auth/v1/user', { token: supaSession.access_token });
        if (!user || !user.id) throw new Error('Sesija nije ispravna.');
        supaSession.user = { id: user.id, email: user.email || supaSession.user.email || '' };
        saveSupaSession(supaSession);
        state.session = { user: { id: user.id, email: supaSession.user.email } };
        return true;
      } catch (e) {
        saveSupaSession(null);
        state.session = null;
        return false;
      }
    },

    async signUp(payload) {
      const data = await supaRequest('/auth/v1/signup', {
        method: 'POST',
        token: SUPABASE_ANON_KEY,
        body: { email: payload.email, password: payload.password, data: { full_name: payload.full_name || '' } }
      });
      if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw demoError('Nalog sa ovim email-om već postoji.');
      }
      if (data && data.access_token) {
        sessionFromAuthPayload(data);
        return { needsConfirmation: false };
      }
      return { needsConfirmation: true };
    },

    async signIn(payload) {
      const data = await supaRequest('/auth/v1/token?grant_type=password', {
        method: 'POST',
        token: SUPABASE_ANON_KEY,
        body: { email: payload.email, password: payload.password }
      });
      sessionFromAuthPayload(data);
    },

    async signOut() {
      const token = supaSession && supaSession.access_token;
      if (token) {
        try { await supaRequest('/auth/v1/logout', { method: 'POST', token }); } catch (e) { /* lokalna odjava je dovoljna */ }
      }
      saveSupaSession(null);
      state.session = null;
    },

    async fetchProfile() {
      if (!state.session) return null;
      const rows = await supaRest(`profiles?id=eq.${encodeURIComponent(state.session.user.id)}&select=*`);
      return Array.isArray(rows) && rows.length ? rows[0] : null;
    },

    async fetchMyMembership() {
      if (!state.session) return null;
      const rows = await supaRest(`memberships?user_id=eq.${encodeURIComponent(state.session.user.id)}&select=*&order=expires_at.desc`);
      const list = Array.isArray(rows) ? rows : [];
      const today = todayStr();
      const active = list.find((m) => m.status === 'active' && String(m.starts_at).slice(0, 10) <= today && String(m.expires_at).slice(0, 10) >= today);
      return active || list[0] || null;
    },

    async fetchFreeTips() {
      const rows = await supaRest('tips?select=*&status=eq.published&access=eq.free&order=kickoff_at.asc.nullslast');
      return Array.isArray(rows) ? rows : [];
    },

    async fetchVipTips() {
      // RLS vraća VIP tipove samo članovima sa aktivnom članarinom i adminima.
      const rows = await supaRest('tips?select=*&status=eq.published&access=eq.vip&order=kickoff_at.asc.nullslast');
      return Array.isArray(rows) ? rows : [];
    },

    async fetchVipTickets() {
      // RLS vraća VIP tikete samo članovima sa aktivnom članarinom i adminima.
      const rows = await supaRest('vip_tickets?select=*&status=eq.published&order=created_at.desc');
      return Array.isArray(rows) ? rows : [];
    },

    async fetchAllTickets() {
      const rows = await supaRest('vip_tickets?select=*&order=created_at.desc');
      return Array.isArray(rows) ? rows : [];
    },

    async fetchAllTips() {
      const rows = await supaRest('tips?select=*&order=created_at.desc');
      return Array.isArray(rows) ? rows : [];
    },

    async saveTip(payload, id) {
      const clean = Object.assign({}, payload, { odds: Number(payload.odds) });
      if (id) {
        const rows = await supaRest(`tips?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: clean,
          headers: { Prefer: 'return=representation' }
        });
        return Array.isArray(rows) ? rows[0] : rows;
      }
      const rows = await supaRest('tips', {
        method: 'POST',
        body: clean,
        headers: { Prefer: 'return=representation' }
      });
      return Array.isArray(rows) ? rows[0] : rows;
    },

    async deleteTip(id) {
      await supaRest(`tips?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    },

    async saveVipTicket(payload, id) {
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
      const rows = await supaRest('profiles?select=*&order=created_at.desc');
      return Array.isArray(rows) ? rows : [];
    },

    async fetchAllMemberships() {
      const rows = await supaRest('memberships?select=*&order=created_at.desc');
      return Array.isArray(rows) ? rows : [];
    },

    async saveMembership(payload, id) {
      const clean = {
        user_id: payload.user_id,
        plan: payload.plan,
        starts_at: payload.starts_at,
        expires_at: payload.expires_at,
        status: payload.status
      };
      if (id) {
        const rows = await supaRest(`memberships?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: clean,
          headers: { Prefer: 'return=representation' }
        });
        return Array.isArray(rows) ? rows[0] : rows;
      }
      const rows = await supaRest('memberships', {
        method: 'POST',
        body: clean,
        headers: { Prefer: 'return=representation' }
      });
      return Array.isArray(rows) ? rows[0] : rows;
    },

    async deleteMembership(id) {
      await supaRest(`memberships?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
  };

  /* =========================================================
   * 4. LOKALNI DEMO BACKEND (localStorage)
   * ========================================================= */
  function buildDemoSeed() {
    const now = Date.now();
    const iso = (hoursFromNow) => new Date(now + hoursFromNow * 3600000).toISOString();
    const d = (offsetDays) => addDaysStr(todayStr(), offsetDays);

    const users = [
      {
        id: 'demo-admin', email: 'admin@milicageluk.rs', password: 'MilicaAdmin2026!',
        full_name: 'Milica Geluk', role: 'admin', created_at: iso(-24 * 30)
      },
      {
        id: 'demo-clan', email: 'clan@milicageluk.rs', password: 'ClanDemo2026!',
        full_name: 'Demo Član', role: 'user', created_at: iso(-24 * 10)
      }
    ];

    const memberships = [
      {
        id: 'demo-membership-1', user_id: 'demo-clan', plan: 'monthly',
        starts_at: d(-5), expires_at: d(25), status: 'active', created_at: iso(-24 * 5)
      }
    ];

    const tips = [
      {
        id: 'demo-tip-1', title: 'Derbi kola bez iznenađenja', competition: 'Premier League',
        match: 'Tim A – Tim B', selection: 'Tim A pobeda ili nerešeno (1X)', odds: 1.55,
        analysis: 'Tim A je u dobroj formi kod kuće i retko gubi u velikim utakmicama. Tim B ima problema u odbrani, ali ima kvalitet za gol. Zato je najsigurnija opcija 1X uz solidnu kvotu.',
        access: 'free', status: 'published', kickoff_at: iso(26), created_by: 'demo-admin',
        created_at: iso(-20), updated_at: iso(-20)
      },
      {
        id: 'demo-tip-2', title: 'La Liga — siguran gol-festival', competition: 'La Liga',
        match: 'Barcelona – Sevilla', selection: 'Više od 2.5 gola', odds: 1.65,
        analysis: 'Barcelona igra otvoreno i daje mnogo golova na domaćem terenu. Sevilla napada u kontri i već godinama ne zna da se brani na Nou Campu. Očekujem otvoren meč sa najmanje tri gola.',
        access: 'free', status: 'published', kickoff_at: iso(50), created_by: 'demo-admin',
        created_at: iso(-18), updated_at: iso(-18)
      },
      {
        id: 'demo-tip-3', title: 'Serie A — taktička borba', competition: 'Serie A',
        match: 'Inter – Juventus', selection: 'Manje od 3.5 gola', odds: 1.50,
        analysis: 'Derbi dva najtaktiziranija tima u Italiji. Obe ekipe prvo gledaju da ne izgube, a Juventus igra veoma čvrsto u gostima. Očekujem mali broj prilika i čvrst rezultat.',
        access: 'free', status: 'published', kickoff_at: iso(74), created_by: 'demo-admin',
        created_at: iso(-16), updated_at: iso(-16)
      },
      {
        id: 'demo-tip-4', title: 'Liga šampiona sredom', competition: 'Liga šampiona',
        match: 'Bayern – PSG', selection: 'Obe ekipe daju gol', odds: 1.60,
        analysis: 'Dva napadačka giganta sa nestabilnim odbranama. Bayern dominira kod kuće, a PSG ima brzinu u napadu za kontre. Golovi na obe strane su realna opcija.',
        access: 'free', status: 'published', kickoff_at: iso(98), created_by: 'demo-admin',
        created_at: iso(-12), updated_at: iso(-12)
      },
      {
        id: 'demo-tip-5', title: 'VIP: Zlatni tip vikenda', competition: 'Premier League',
        match: 'Liverpool – Manchester City', selection: 'Liverpool pobeda', odds: 2.10,
        analysis: 'Anfield je tvrđava, a Liverpool u poslednjih deset utakmica kod kuće ima sedam pobeda. City igra bez dva ključna igrača u vezi. Vrednost je na domaćinu.',
        access: 'vip', status: 'published', kickoff_at: iso(28), created_by: 'demo-admin',
        created_at: iso(-15), updated_at: iso(-15)
      },
      {
        id: 'demo-tip-6', title: 'VIP: Derbi Madrida', competition: 'La Liga',
        match: 'Real Madrid – Atletico Madrid', selection: 'Real Madrid pobeda uz oba tima da daju gol', odds: 2.35,
        analysis: 'Real je kvalitetniji u napadu i igra pred svojom publikom. Atletico gotovo uvek pronađe gol iz prekida, pa očekujem pobedu Reala uz golove na obe strane.',
        access: 'vip', status: 'published', kickoff_at: iso(52), created_by: 'demo-admin',
        created_at: iso(-14), updated_at: iso(-14)
      },
      {
        id: 'demo-tip-7', title: 'VIP: Nacrt za sledeće kolo', competition: 'Bundesliga',
        match: 'Borussia Dortmund – Leipzig', selection: 'Više od 2.5 gola', odds: 1.72,
        analysis: 'Nacrt — vidljiv samo administratoru dok se ne objavi.',
        access: 'vip', status: 'draft', kickoff_at: iso(120), created_by: 'demo-admin',
        created_at: iso(-6), updated_at: iso(-6)
      }
    ];

    return { version: 1, users, memberships, tips, tickets: [] };
  }

  function loadDemoDb() {
    const raw = storageGet(DEMO_DB_KEY);
    if (raw) {
      try {
        const db = JSON.parse(raw);
        if (db && db.version === 1 && Array.isArray(db.users) && Array.isArray(db.tips) && Array.isArray(db.memberships)) {
          if (!Array.isArray(db.tickets)) db.tickets = [];
          return db;
        }
      } catch (e) { /* ponovo kreiraj bazu */ }
    }
    const fresh = buildDemoSeed();
    storageSet(DEMO_DB_KEY, JSON.stringify(fresh));
    return fresh;
  }

  function saveDemoDb(db) {
    storageSet(DEMO_DB_KEY, JSON.stringify(db));
  }

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function demoUser() {
    if (!state.session) return null;
    const db = loadDemoDb();
    return db.users.find((u) => u.id === state.session.user.id) || null;
  }

  function demoProfileOf(user) {
    if (!user) return null;
    return {
      id: user.id, email: user.email, full_name: user.full_name || '',
      role: user.role || 'user', created_at: user.created_at
    };
  }

  function demoRequireAdmin() {
    const user = demoUser();
    if (!user || user.role !== 'admin') throw demoError('Nemaš dozvolu za ovu akciju.');
    return user;
  }

  function demoFindMembership(db, userId) {
    const today = todayStr();
    const mine = db.memberships
      .filter((m) => m.user_id === userId)
      .sort((a, b) => String(b.expires_at).localeCompare(String(a.expires_at)));
    const active = mine.find((m) => m.status === 'active' && m.starts_at <= today && m.expires_at >= today);
    return active || mine[0] || null;
  }

  const demoBackend = {
    mode: 'demo',

    async restore() {
      const userId = storageGet(DEMO_SESSION_KEY);
      if (!userId) { state.session = null; return false; }
      const db = loadDemoDb();
      const user = db.users.find((u) => u.id === userId);
      if (!user) { storageRemove(DEMO_SESSION_KEY); state.session = null; return false; }
      state.session = { user: { id: user.id, email: user.email } };
      return true;
    },

    async signUp(payload) {
      const db = loadDemoDb();
      const email = String(payload.email || '').trim().toLowerCase();
      if (db.users.some((u) => String(u.email).toLowerCase() === email)) {
        throw demoError('Nalog sa ovim email-om već postoji.');
      }
      const user = {
        id: makeId(), email, password: payload.password,
        full_name: String(payload.full_name || '').trim(), role: 'user',
        created_at: new Date().toISOString()
      };
      db.users.push(user);
      saveDemoDb(db);
      storageSet(DEMO_SESSION_KEY, user.id);
      state.session = { user: { id: user.id, email: user.email } };
      return { needsConfirmation: false };
    },

    async signIn(payload) {
      const db = loadDemoDb();
      const email = String(payload.email || '').trim().toLowerCase();
      const user = db.users.find((u) => String(u.email).toLowerCase() === email);
      if (!user || user.password !== payload.password) throw demoError('Pogrešan email ili lozinka.');
      storageSet(DEMO_SESSION_KEY, user.id);
      state.session = { user: { id: user.id, email: user.email } };
    },

    async signOut() {
      storageRemove(DEMO_SESSION_KEY);
      state.session = null;
    },

    async fetchProfile() {
      return demoProfileOf(demoUser());
    },

    async fetchMyMembership() {
      const user = demoUser();
      if (!user) return null;
      return clone(demoFindMembership(loadDemoDb(), user.id));
    },

    async fetchFreeTips() {
      const db = loadDemoDb();
      return clone(db.tips.filter((t) => t.status === 'published' && t.access === 'free'));
    },

    async fetchVipTips() {
      // Isto ponašanje kao RLS: VIP sadržaj dobija samo ovlašćen korisnik.
      const user = demoUser();
      if (!user) return [];
      const db = loadDemoDb();
      const allowed = user.role === 'admin' || Boolean(demoFindMembership(db, user.id));
      if (!allowed) return [];
      return clone(db.tips.filter((t) => t.status === 'published' && t.access === 'vip'));
    },

    async fetchVipTickets() {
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
      demoRequireAdmin();
      return clone(loadDemoDb().tips).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },

    async saveTip(payload, id) {
      const admin = demoRequireAdmin();
      const db = loadDemoDb();
      const now = new Date().toISOString();
      if (id) {
        const tip = db.tips.find((t) => t.id === id);
        if (!tip) throw demoError('Tip nije pronađen.');
        Object.assign(tip, payload, { updated_at: now });
        saveDemoDb(db);
        return clone(tip);
      }
      const tip = Object.assign({ id: makeId() }, payload, {
        created_by: admin.id, created_at: now, updated_at: now
      });
      db.tips.push(tip);
      saveDemoDb(db);
      return clone(tip);
    },

    async deleteTip(id) {
      demoRequireAdmin();
      const db = loadDemoDb();
      db.tips = db.tips.filter((t) => t.id !== id);
      saveDemoDb(db);
    },

    async saveVipTicket(payload, id) {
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
      demoRequireAdmin();
      return clone(loadDemoDb().users.map(demoProfileOf));
    },

    async fetchAllMemberships() {
      demoRequireAdmin();
      return clone(loadDemoDb().memberships).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },

    async saveMembership(payload, id) {
      demoRequireAdmin();
      const db = loadDemoDb();
      const now = new Date().toISOString();
      if (id) {
        const membership = db.memberships.find((m) => m.id === id);
        if (!membership) throw demoError('Članarina nije pronađena.');
        Object.assign(membership, payload, { updated_at: now });
        saveDemoDb(db);
        return clone(membership);
      }
      const membership = Object.assign({ id: makeId() }, payload, { created_at: now, updated_at: now });
      db.memberships.push(membership);
      saveDemoDb(db);
      return clone(membership);
    },

    async deleteMembership(id) {
      demoRequireAdmin();
      const db = loadDemoDb();
      db.memberships = db.memberships.filter((m) => m.id !== id);
      saveDemoDb(db);
    }
  };

  const backend = IS_SUPABASE ? supaBackend : demoBackend;

  /* =========================================================
   * 5. UČITAVANJE PODATAKA
   * ========================================================= */
  async function refreshSessionData() {
    if (!state.session) { state.profile = null; state.membership = null; return; }
    const results = await Promise.allSettled([backend.fetchProfile(), backend.fetchMyMembership()]);
    const profile = results[0].status === 'fulfilled' ? results[0].value : null;
    const membership = results[1].status === 'fulfilled' ? results[1].value : null;
    state.profile = profile || {
      id: state.session.user.id, email: state.session.user.email || '', full_name: '', role: 'user'
    };
    state.membership = membership;
  }

  async function refreshTips() {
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
  }

  async function loadAdminData() {
    if (!isAdmin()) {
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
    } catch (err) {
      showToast(friendlyError(err), true);
    }
  }

  async function refreshUnreadMessages() {
    if (!isAdmin() || !IS_SUPABASE) { state.unreadMessages = 0; renderHeader(); return; }
    try {
      const rows = await supaRest('contact_messages?select=id&is_read=eq.false');
      const prev = Number(state.unreadMessages || 0);
      const next = Array.isArray(rows) ? rows.length : 0;
      state.unreadMessages = next;
      renderHeader();
      if (next > prev && prev >= 0 && next > 0) {
        showToast('Nova poruka sa kontakt forme (' + next + ').', false);
      }
    } catch (e) { /* ignore */ }
  }

  async function reloadData() {
    if (state.session) await refreshSessionData();
    else { state.profile = null; state.membership = null; }
    await refreshTips();
    await loadAdminData();
    renderAll();
  }

  function scrollToSharedTip() {
    const hash = (window.location.hash || '').replace(/^#/, '');
    if (!hash) return;
    const id = decodeURIComponent(hash);
    const el = document.getElementById(id);
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(); }
    el.classList.add('is-shared-highlight');
    setTimeout(() => el.classList.remove('is-shared-highlight'), 3000);
    const titleEl = el.querySelector('.tip-match, .tip-title, h3');
    const title = titleEl ? titleEl.textContent.trim() : '';
    if (title) document.title = title + ' — MILICA GELUK';
  }

  async function init() {
    wireStaticEvents();
    renderPlans();
    renderLoadingState();

    try {
      await backend.restore();
      if (state.session) await refreshSessionData();
      await refreshTips();
      await loadAdminData();
      await refreshUnreadMessages();
    } catch (err) {
      showToast(friendlyError(err), true);
    }
    state.loading = false;
    renderAll();
    scrollToSharedTip();
    setInterval(() => { if (isAdmin()) refreshUnreadMessages(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && isAdmin()) refreshUnreadMessages(); });
  }

  /* =========================================================
   * 6. RENDEROVANJE
   * ========================================================= */
  function renderLoadingState() {
    const spinner = '<p class="auto-loading" data-feed="loading">Učitavanje…</p>';
    const freeList = $('#freeFeedList');
    const vipArea = $('#vipArea');
    if (freeList) freeList.innerHTML = spinner;
    if (vipArea) vipArea.innerHTML = spinner;
  }

  function renderAll() {
    renderHeader();
    renderNotice();
    renderFreeTips();
    renderFreeStats();
    renderVip();
    renderAccount();
    renderAdminSection();
  }

  function renderHeader() {
    const el = $('#headerActions');
    const adminNav = $('#adminNavLink');
    if (adminNav) {
      adminNav.hidden = !isAdmin();
      let badge = adminNav.querySelector('.admin-msg-badge');
      if (isAdmin()) {
        if (!badge) { badge = document.createElement('span'); badge.className = 'admin-msg-badge'; badge.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:9px;background:#ef4444;color:#fff;font-size:11px;font-weight:700;line-height:1;vertical-align:middle;'; adminNav.appendChild(badge); }
        const n = Number(state.unreadMessages || 0);
        badge.textContent = n ? String(n) : '';
        badge.hidden = !n;
      } else if (badge) { badge.hidden = true; }
    }
    if (!el) return;

    if (!state.session || !state.profile) {
      el.innerHTML =
        '<button class="btn btn-ghost btn-sm" type="button" data-open-auth="login">Prijava</button>' +
        '<button class="btn btn-primary btn-sm btn-hide-sm" type="button" data-open-auth="register">Registracija</button>';
      if (window.MGNotif && typeof window.MGNotif.reset === 'function') window.MGNotif.reset();
      return;
    }
    const tag = isAdmin() ? 'Admin' : (hasActiveMembership() ? 'VIP' : 'Nalog');
    const displayName = (state.profile.full_name || state.profile.email || '').trim();
    el.innerHTML =
      '<button class="notif-bell" id="notifBell" type="button" aria-label="Obaveštenja" aria-expanded="false" title="Obaveštenja">' + BELL_ICON +
        '<span class="notif-count" id="notifCount" hidden></span></button>' +
      '<div class="user-chip" title="' + esc(state.profile.email || '') + '">' +
        '<span class="avatar" aria-hidden="true">' + esc(initialsOf(state.profile)) + '</span>' +
        '<span class="user-meta"><span class="user-name">' + esc(displayName) + '</span><span class="user-tag">' + esc(tag) + '</span></span>' +
      '</div>' +
      '<button class="btn btn-ghost btn-sm btn-logout" type="button" data-logout>Odjava</button>';
    if (window.MGNotif && typeof window.MGNotif.refresh === 'function') window.MGNotif.refresh();
  }

  function renderNotice() {
    const el = $('#noticeBar');
    if (!el) return;
    if (IS_SUPABASE) { el.innerHTML = ''; return; }

    el.innerHTML =
      '<div class="notice" style="margin-top:24px">' +
        '<span aria-hidden="true">⚙️</span>' +
        '<div><strong>Demo režim.</strong> Supabase nije povezan jer su <code>SUPABASE_URL</code> i ' +
        '<code>SUPABASE_ANON_KEY</code> prazni u <code>config.js</code>. Svi podaci (nalozi, tipovi, članarine) ' +
        'se čuvaju samo u ovom pregledaču. Postavi ključeve u <code>config.js</code> za rad sa pravom bazom. ' +
        'Demo nalozi su opisani u <code>README.md</code>.</div>' +
      '</div>';
  }

  const CLOCK_ICON =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle>' +
    '<path d="M12 7v5l3 2"></path></svg>';

  const BELL_ICON =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>' +
    '<path d="M13.7 21a2 2 0 0 1-3.4 0"></path></svg>';

  const SHARE_ICON =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"></path>' +
    '<path d="M16 6l-4-4-4 4"></path><path d="M12 2v13"></path></svg>';

  const SITE_URL = 'https://milicapricaprice-cell.github.io/milica-geluk-tips/';

  const LOCK_ICON =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"></rect>' +
    '<path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>';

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

  function tipCardHtml(tip, extraAttrs) {
    const vip = tip.access === 'vip';
    const analysis = String(tip.analysis || '').trim();
    const shareId = tip.id != null ? 'tip-' + String(tip.id) : null;
    const shareText = [
      tip.match, tip.selection ? 'Tip: ' + tip.selection : '',
      tip.odds ? 'Kvota: ' + Number(tip.odds).toFixed(2) : '',
      tip.kickoff_at ? 'Početak: ' + fmtDateTime(tip.kickoff_at) : '',
      analysis
    ].filter(Boolean).join('\n\n');
    if (shareId && shareText) {
      window.__SHARE_TEXTS = window.__SHARE_TEXTS || {};
      window.__SHARE_TEXTS[shareId] = shareText;
    }
    return (
      '<article class="tip-card' + (vip ? ' is-vip' : '') + '" id="' + esc(shareId) + '"' + (extraAttrs || '') + '>' +
        '<div class="tip-top"><span class="auto-badges">' +
          (vip ? '<span class="ticket-badge">VIP tip</span>' : '') + outcomeBadgeHtml(tip.outcome) +
        '</span></div>' +
        '<p class="tip-match">' + esc(tip.match) + '</p>' +
        '<div class="tip-pick">' +
          '<div><span>Tip</span><strong>' + esc(tip.selection) + '</strong></div>' +
        '</div>' +
        (analysis ? '<p class="tip-analysis">' + esc(analysis) + '</p>' : '') +
        '<div class="tip-foot">' +
          '<span class="tip-kickoff">' + CLOCK_ICON + esc(fmtDateTime(tip.kickoff_at)) + '</span>' +
          '<span class="tip-published">Objavljeno: ' + esc(fmtDateTime(tip.created_at)) + '</span>' +
          (shareId ? '<button type="button" class="share-btn" data-share-id="' + esc(shareId) + '" onclick="window.shareAnalysisText(this.dataset.shareId, this)">' + SHARE_ICON + ' Podeli</button>' : '') +
        '</div>' +
      '</article>'
    );
  }

  async function shareAnalysisText(id, btn) {
    const baseText = (window.__SHARE_TEXTS || {})[id] || '';
    if (!baseText) return;
    const shareUrl = SITE_URL + '#' + encodeURIComponent(id);
    const text = baseText.indexOf(SITE_URL) !== -1 ? baseText : baseText + '\n\n' + shareUrl;
    const original = btn ? btn.innerHTML : '';
    let shared = false;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MILICA GELUK Football Tips', text, url: shareUrl });
        shared = true;
      } catch (e) { /* korisnik otkazao ili nije podržano */ }
    }
    if (shared) {
      if (btn) { btn.innerHTML = SHARE_ICON + ' Podeljeno'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
      return;
    }
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e2) { copied = false; }
    }
    if (copied) {
      if (btn) { btn.innerHTML = SHARE_ICON + ' Kopirano'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
    } else {
      window.prompt('Kopiraj tekst:', text);
    }
  }
  window.shareAnalysisText = shareAnalysisText;

  function ticketStart(ticket) {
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
        '<div class="tip-top"><span class="auto-badges"><span class="ticket-badge">VIP tiket • 2 tipa</span>' +
          outcomeBadgeHtml(ticket.outcome || 'na cekanju') + '</span></div>' +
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

  function feedDateOf(value) {
    return String(value || '').slice(0, 10);
  }

  function sortFeedList(list) {
    if (!list) return;
    Array.prototype.slice.call(list.children)
      .filter((n) => n.hasAttribute && n.hasAttribute('data-feed-date'))
      .sort((a, b) => String(b.getAttribute('data-feed-date') || '').localeCompare(String(a.getAttribute('data-feed-date') || '')))
      .forEach((n) => list.appendChild(n));
  }

  function renderFreeTips() {
    const list = $('#freeFeedList');
    const countBadge = $('#freeCount');
    if (!list) return;

    const tips = state.freeTips || [];
    if (countBadge) countBadge.textContent = tips.length ? srPlural(tips.length, 'tip', 'tipa', 'tipova') : 'Nema tipova';

    Array.prototype.slice.call(list.querySelectorAll('[data-feed="free"], [data-feed="free-empty"]')).forEach((n) => n.remove());
    const loading = list.querySelector('[data-feed="loading"]');
    if (loading) loading.remove();

    if (!tips.length) {
      if (!list.querySelector('[data-feed="auto"]')) {
        list.insertAdjacentHTML('beforeend',
          '<div class="empty-state" data-feed="free-empty"><strong>Još nema objavljenih besplatnih tipova.</strong>' +
          'Milica objavljuje novi besplatni tip svakog dana. Vrati se uskoro.</div>');
      }
      return;
    }
    tips.forEach((tip) => {
      const day = feedDateOf(tip.kickoff_at || tip.created_at);
      list.insertAdjacentHTML('beforeend', tipCardHtml(tip, ' data-feed="free" data-feed-date="' + esc(day) + '"'));
    });
    sortFeedList(list);
  }

  function renderFreeStats() {
    const el = $('#freeStatsTop');
    if (!el) return;
    const tips = state.freeTips || [];
    const wins = tips.filter((t) => t.outcome === 'dobitak').length;
    const losses = tips.filter((t) => t.outcome === 'gubitak').length;
    const resolved = wins + losses;
    const pct = resolved ? Math.round((wins / resolved) * 100) : null;
    el.innerHTML =
      '<div class="vip-stats-line"><strong>Uspesnost besplatnih tipova:</strong> ' +
        (resolved ? pct + '% (' + wins + ' dobitaka od ' + resolved + ' resenih)' : 'Jos nema resenih besplatnih tipova.') +
      '</div>';
  }

  function vipLockedHtml() {
    const loggedIn = Boolean(state.session);
    const text = loggedIn
      ? 'Tvoj nalog trenutno nema aktivno VIP članstvo. Prikaz VIP tipova je zaključan.'
      : 'VIP tipovi su dostupni samo članovima VIP kluba. Prijavi se ili napravi nalog i aktiviraj članstvo.';
    return (
      '<div class="vip-locked">' +
        '<span class="vip-lock-icon">' + LOCK_ICON + '</span>' +
        '<span class="pill pill-vip">Zaključano</span>' +
        '<h3>VIP tip</h3>' +
        '<p>' + text + '</p>' +
        '<button class="btn btn-gold btn-sm" type="button" data-plan-cta="monthly">' +
          (loggedIn ? 'Aktiviraj članstvo' : 'Postani VIP član') +
        '</button>' +
      '</div>'
    );
  }

  function renderVip() {
    const area = $('#vipArea');
    const status = $('#vipStatus');
    if (!area) return;

    if (canSeeVip()) {
      if (status) status.textContent = isAdmin() && !hasActiveMembership() ? 'Admin pristup' : 'Pristup odobren';
      const tickets = state.vipTickets || [];
      if (!tickets.length && !state.vipTips.length) {
        area.innerHTML =
          '<div class="empty-state"><strong>Nema objavljenih VIP tipova.</strong>' +
          'VIP tipovi koje administrator objavi pojaviće se ovde.</div>';
        return;
      }
      const vipFeed = []
        .concat(tickets.map((t) => ({
          date: feedDateOf(ticketStart(t) || t.created_at),
          created: String(t.created_at || ''),
          html: ticketCardHtml(t)
        })))
        .concat(state.vipTips.map((t) => ({
          date: feedDateOf(t.kickoff_at || t.created_at),
          created: String(t.created_at || ''),
          html: tipCardHtml(t, ' data-feed="vip"')
        })));
      vipFeed.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.created).localeCompare(String(a.created)));
      area.innerHTML = vipFeed.map((i) => i.html).join('');
    } else {
      if (status) status.textContent = 'Zaključano';
      area.innerHTML = vipLockedHtml() + vipLockedHtml();
    }
  }

  function renderPlans() {
    const grid = $('#plansGrid');
    if (!grid) return;
    if (!PLANS.length) {
      grid.innerHTML = '<div class="empty-state">Planovi članstva još nisu podešeni.</div>';
      return;
    }
    grid.innerHTML = PLANS.map((plan) => (
      '<article class="plan-card' + (plan.featured ? ' is-featured' : '') + '" data-plan-cta="' + esc(plan.id) + '" style="cursor:pointer">' +
        (plan.featured ? '<span class="plan-flag">Najpopularnije</span>' : '') +

        '<button class="btn ' + (plan.featured ? 'btn-gold' : 'btn-ghost') + '" type="button" data-plan-cta="' + esc(plan.id) + '">' +
          (hasActiveMembership() ? 'Aktivno članstvo' : (plan.id === 'weekly' ? '7 dana/1000 din' : '30 dana/2000 din')) +
        '</button>' +
      '</article>'
    )).join('');
  }

  function renderAccount() {
    const box = $('#accountBox');
    if (!box) return;
    if (!state.session || !state.profile) {
      box.innerHTML =
        '<div class="account-card">' +
          '<div><h3>Već imaš nalog?</h3><p>Prijavi se da vidiš status svog članstva i VIP sadržaj.</p></div>' +
          '<div class="account-actions">' +
            '<button class="btn btn-ghost btn-sm" type="button" data-open-auth="login">Prijava</button>' +
            '<button class="btn btn-primary btn-sm" type="button" data-open-auth="register">Registracija</button>' +
          '</div>' +
        '</div>';
      return;
    }

    const name = state.profile.full_name || state.profile.email || 'član';
    let statusHtml;
    if (isAdmin()) {
      statusHtml = 'Prijavljen si kao <strong>administrator</strong>. Imaš pristup svim tipovima i admin panelu.';
    } else if (hasActiveMembership()) {
      const m = state.membership;
      statusHtml = 'Članstvo: <span class="status-active">' + esc(PLAN_NAMES[m.plan] || m.plan) + ' — aktivno do ' + esc(fmtDate(m.expires_at)) + '</span>';
    } else {
      statusHtml = 'Članstvo: <span class="status-inactive">nema aktivne članarine</span>. Izaberi plan ispod i obrati se administratoru za aktivaciju.';
    }

    box.innerHTML =
      '<div class="account-card">' +
        '<div><h3>Zdravo, ' + esc(name) + '</h3><p>' + statusHtml + '</p></div>' +
        '<div class="account-actions">' +
          (isAdmin() ? '<a class="btn btn-gold btn-sm" href="#admin">Admin panel</a>' : '') +
          '<button class="btn btn-ghost btn-sm" type="button" data-logout>Odjava</button>' +
        '</div>' +
      '</div>';
  }

  function tipRowHtml(tip) {
    return (
      '<tr>' +
        '<td><span class="cell-title">' + esc(tip.title) + '</span><span class="sub">' + esc(tip.match) + ' • ' + esc(tip.selection) + '</span></td>' +
        '<td><span class="pill ' + (tip.access === 'vip' ? 'pill-vip' : 'pill-free') + '">' + (tip.access === 'vip' ? 'VIP' : 'Besplatno') + '</span></td>' +
        '<td><span class="pill ' + (tip.status === 'published' ? 'pill-active' : 'pill-draft') + '">' + (tip.status === 'published' ? 'Objavljen' : 'Nacrt') + '</span></td>' +
        '<td>' + Number(tip.odds || 0).toFixed(2) + '</td>' +
        '<td>' + esc(fmtDateTime(tip.kickoff_at)) + '</td>' +
        '<td><div class="outcome-editor">' +
          '<select class="outcome-select" data-outcome-select="' + esc(tip.id) + '" aria-label="Ishod tipa">' +
            '<option value="na cekanju"' + ((tip.outcome || 'na cekanju') === 'na cekanju' ? ' selected' : '') + '>Na čekanju</option>' +
            '<option value="dobitak"' + (tip.outcome === 'dobitak' ? ' selected' : '') + '>Dobitak</option>' +
            '<option value="gubitak"' + (tip.outcome === 'gubitak' ? ' selected' : '') + '>Gubitak</option>' +
            '<option value="vraceno"' + (tip.outcome === 'vraceno' ? ' selected' : '') + '>Vraćeno</option>' +
          '</select>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-save-outcome="' + esc(tip.id) + '">Sačuvaj</button>' +
        '</div></td>' +
        '<td><div class="cell-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-edit-tip="' + esc(tip.id) + '">Izmeni</button>' +
          '<button class="btn btn-danger btn-sm" type="button" data-delete-tip="' + esc(tip.id) + '">Obriši</button>' +
        '</div></td>' +
      '</tr>'
    );
  }

  function ticketRowHtml(ticket) {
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

  function findProfile(userId) {
    return state.profiles.find((p) => p.id === userId) || null;
  }

  function membershipStatusText(userId) {
    const today = todayStr();
    const mine = state.memberships.filter((m) => m.user_id === userId);
    const active = mine.find((m) => m.status === 'active' && m.starts_at <= today && m.expires_at >= today);
    if (active) return '<span class="status-active">Aktivna do ' + esc(fmtDate(active.expires_at)) + '</span>';
    if (mine.length) return '<span class="status-inactive">Nije aktivna</span>';
    return '<span class="status-inactive">Nema članstvo</span>';
  }

  function renderAdminSection() {
    const section = $('#admin');
    if (!section) return;
    section.hidden = !isAdmin();
    if (!isAdmin()) return;

    // Tabela tipova
    const tipsBody = $('#adminTipsBody');
    const tipsCount = $('#adminTipsCount');
    if (tipsCount) tipsCount.textContent = srPlural(state.adminTips.length, 'tip', 'tipa', 'tipova');
    if (tipsBody) {
      tipsBody.innerHTML = state.adminTips.length
        ? state.adminTips.map(tipRowHtml).join('')
        : '<tr><td colspan="7" class="table-empty">Još nema tipova. Dodaj prvi tip pomoću forme iznad.</td></tr>';
    }

    // Tabela VIP tiketa (2 tipa)
    const ticketsBody = $('#adminTicketsBody');
    const ticketsCount = $('#adminTicketsCount');
    if (ticketsCount) ticketsCount.textContent = srPlural(state.adminTickets.length, 'tiket', 'tiketa', 'tiketa');
    if (ticketsBody) {
      ticketsBody.innerHTML = state.adminTickets.length
        ? state.adminTickets.map(ticketRowHtml).join('')
        : '<tr><td colspan="5" class="table-empty">Još nema VIP tiketa. Napravi prvi tiket pomoću forme iznad.</td></tr>';
    }

    // Tabela korisnika
    const usersBody = $('#adminUsersBody');
    const usersCount = $('#adminUsersCount');
    if (usersCount) usersCount.textContent = srPlural(state.profiles.length, 'korisnik', 'korisnika', 'korisnika');
    if (usersBody) {
      usersBody.innerHTML = state.profiles.length
        ? state.profiles.map((p) => (
          '<tr>' +
            '<td><span class="cell-title">' + esc(p.full_name || '—') + '</span></td>' +
            '<td>' + esc(p.email || '—') + '</td>' +
            '<td>' + esc(p.phone || '—') + '</td>' +
            '<td><span class="pill ' + (p.role === 'admin' ? 'pill-vip' : 'pill-draft') + '">' + (p.role === 'admin' ? 'Admin' : 'Korisnik') + '</span></td>' +
            '<td>' + membershipStatusText(p.id) + '</td>' +
            '<td>' + esc(fmtDate(p.created_at)) + '</td>' +
          '</tr>'
        )).join('')
        : '<tr><td colspan="6" class="table-empty">Nema registrovanih korisnika.</td></tr>';
    }

    // Tabela članarina
    const membersBody = $('#adminMembersBody');
    const membersCount = $('#adminMembersCount');
    if (membersCount) membersCount.textContent = srPlural(state.memberships.length, 'članarina', 'članarine', 'članarina');
    if (membersBody) {
      membersBody.innerHTML = state.memberships.length
        ? state.memberships.map((m) => {
          const p = findProfile(m.user_id);
          const who = p ? ((p.full_name ? p.full_name + ' • ' : '') + p.email) : 'Nepoznat korisnik';
          return (
            '<tr>' +
              '<td><span class="cell-title">' + esc(who) + '</span></td>' +
              '<td>' + esc(PLAN_NAMES[m.plan] || m.plan) + '</td>' +
              '<td>' + esc(fmtDate(m.starts_at)) + '</td>' +
              '<td>' + esc(fmtDate(m.expires_at)) + '</td>' +
              '<td><span class="pill ' + (m.status === 'active' ? 'pill-active' : 'pill-cancelled') + '">' + (m.status === 'active' ? 'Aktivna' : 'Otkazana') + '</span></td>' +
              '<td><div class="cell-actions">' +
                '<button class="btn btn-ghost btn-sm" type="button" data-edit-membership="' + esc(m.id) + '">Izmeni</button>' +
                '<button class="btn btn-danger btn-sm" type="button" data-delete-membership="' + esc(m.id) + '">Obriši</button>' +
              '</div></td>' +
            '</tr>'
          );
        }).join('')
        : '<tr><td colspan="6" class="table-empty">Nema članarina. Dodaj prvu članarinu pomoću forme iznad.</td></tr>';
    }

    // Select korisnika u formi članarine
    const userSelect = $('#membershipUser');
    if (userSelect) {
      const current = userSelect.value;
      const options = state.profiles
        .slice()
        .sort((a, b) => String(a.email || '').localeCompare(String(b.email || '')))
        .map((p) => '<option value="' + esc(p.id) + '">' + esc((p.full_name ? p.full_name + ' — ' : '') + (p.email || p.id)) + '</option>')
        .join('');
      userSelect.innerHTML = options || '<option value="">Nema korisnika</option>';
      if (current && state.profiles.some((p) => p.id === current)) userSelect.value = current;
    }
  }

  /* =========================================================
   * 7. FORME I AKCIJE
   * ========================================================= */
  function showFormError(selector, message) {
    const el = $(selector);
    if (!el) return;
    if (!message) { el.hidden = true; el.textContent = ''; return; }
    el.textContent = message;
    el.hidden = false;
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    button.disabled = busy;
    if (label) button.textContent = label;
    button.style.opacity = busy ? '0.7' : '';
  }

  let toastTimer = null;
  function showToast(message, isError) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('is-error', Boolean(isError));
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
  }

  /* ---------- Auth modal ---------- */
  function openAuth(view) {
    state.authView = view === 'register' ? 'register' : 'login';
    const modal = $('#authModal');
    if (!modal) return;
    // Forma se nikada ne popunjava unapred.
    $('#authEmail').value = '';
    $('#authPassword').value = '';
    $('#authName').value = '';
    showFormError('#authError', '');
    applyAuthView();
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => { const f = $('#authEmail'); if (f) f.focus(); }, 40);
  }

  function closeAuth() {
    const modal = $('#authModal');
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    showFormError('#authError', '');
  }

  function applyAuthView() {
    const register = state.authView === 'register';
    $('#authTabLogin').classList.toggle('is-active', !register);
    $('#authTabRegister').classList.toggle('is-active', register);
    $('#authTabLogin').setAttribute('aria-selected', String(!register));
    $('#authTabRegister').setAttribute('aria-selected', String(register));
    $('#nameField').hidden = !register;
    $('#authModalTitle').textContent = register ? 'Registracija' : 'Prijava';
    $('#authModalSub').textContent = register ? 'Napravi nalog i pridruži se fudbalskoj zajednici.' : 'Prijavi se na svoj nalog.';
    $('#authSubmit').textContent = register ? 'Registruj se' : 'Prijavi se';
    $('#authPassword').setAttribute('autocomplete', register ? 'new-password' : 'current-password');
    const foot = $('#authFoot');
    foot.innerHTML = register
      ? 'Već imaš nalog? <button type="button" class="auth-link" data-auth-view="login">Prijavi se</button>'
      : 'Nemaš nalog? <button type="button" class="auth-link" data-auth-view="register">Registruj se</button>';
    showFormError('#authError', '');
  }

  async function onAuthSubmit(event) {
    event.preventDefault();
    const register = state.authView === 'register';
    const email = $('#authEmail').value.trim();
    const password = $('#authPassword').value;
    const fullName = $('#authName').value.trim();
    const errorEl = $('#authError');
    const submit = $('#authSubmit');

    showFormError('#authError', '');
    errorEl.classList.remove('form-success');

    if (!isEmailValid(email)) return showFormError('#authError', 'Unesi ispravan email.');
    if (password.length < 6) return showFormError('#authError', 'Lozinka mora imati najmanje 6 znakova.');
    if (register && fullName.length > 80) return showFormError('#authError', 'Ime je predugačko.');

    setBusy(submit, true, register ? 'Registracija…' : 'Prijava…');
    try {
      if (register) {
        const result = await backend.signUp({ email, password, full_name: fullName });
        if (result && result.needsConfirmation) {
          $('#authPassword').value = '';
          applyAuthView();
          errorEl.classList.add('form-success');
          errorEl.textContent = 'Nalog je napravljen. Proveri email i potvrdi adresu, pa se prijavi.';
          errorEl.hidden = false;
          return;
        }
        closeAuth();
        await reloadData();
        showToast('Nalog je napravljen. Dobrodošao/la!');
      } else {
        await backend.signIn({ email, password });
        closeAuth();
        await reloadData();
        showToast(isAdmin() ? 'Prijava uspešna. Admin panel je otvoren.' : 'Prijava uspešna. Dobrodošao/la!');
      }
    } catch (err) {
      showFormError('#authError', friendlyError(err));
    } finally {
      setBusy(submit, false, register ? 'Registruj se' : 'Prijavi se');
    }
  }

  async function onLogout() {
    try {
      await backend.signOut();
    } catch (err) {
      showToast(friendlyError(err), true);
    }
    state.session = null;
    state.profile = null;
    state.membership = null;
    state.vipTips = [];
    state.vipTickets = [];
    state.adminTips = [];
    state.adminTickets = [];
    state.profiles = [];
    state.memberships = [];
    resetTipForm();
    resetMembershipForm();
    resetTicketForm();
    await reloadData();
    showToast('Odjavljen/a si.');
  }

  function onPlanCta(planId) {
    const plan = PLANS.find((p) => p.id === planId);
    const name = plan ? plan.name : planId;
    if (!state.session) { openAuth('register'); return; }
    if (hasActiveMembership()) {
      showToast('Već imaš aktivno članstvo do ' + fmtDate(state.membership.expires_at) + '.');
      return;
    }
    showToast('Zahtev za plan „' + name + '“: obrati se administratoru. On aktivira članstvo u admin panelu.');
  }

  /* ---------- Admin: tipovi ---------- */
  function resetTipForm() {
    const form = $('#tipForm');
    if (form) form.reset();
    const tipIdEl = $('#tipId'); if (tipIdEl) tipIdEl.value = '';
    const tipFormTitleEl = $('#tipFormTitle'); if (tipFormTitleEl) tipFormTitleEl.textContent = 'Novi tip';
    const tipSubmitBtnEl = $('#tipSubmitBtn'); if (tipSubmitBtnEl) tipSubmitBtnEl.textContent = 'Objavi tip';
    const tipCancelBtnEl = $('#tipCancelBtn'); if (tipCancelBtnEl) tipCancelBtnEl.hidden = true;
    showFormError('#tipFormError', '');
  }

  function startEditTip(id) {
    const tip = state.adminTips.find((t) => t.id === id);
    if (!tip) return;
    const editTipIdEl = $('#tipId'); if (editTipIdEl) editTipIdEl.value = tip.id;
    const editTipTitleEl = $('#tipTitle'); if (editTipTitleEl) editTipTitleEl.value = tip.title || '';
    $('#tipMatch').value = tip.match || '';
    $('#tipSelection').value = tip.selection || '';
    $('#tipOdds').value = tip.odds != null ? Number(tip.odds) : '';
    $('#tipKickoff').value = toLocalInput(tip.kickoff_at);
    $('#tipAccess').value = tip.access === 'vip' ? 'vip' : 'free';
    $('#tipStatus').value = tip.status === 'draft' ? 'draft' : 'published';
    $('#tipAnalysis').value = tip.analysis || '';
    const editFormTitleEl = $('#tipFormTitle'); if (editFormTitleEl) editFormTitleEl.textContent = 'Izmena tipa';
    const editSubmitBtnEl = $('#tipSubmitBtn'); if (editSubmitBtnEl) editSubmitBtnEl.textContent = 'Sačuvaj izmene';
    const editCancelBtnEl = $('#tipCancelBtn'); if (editCancelBtnEl) editCancelBtnEl.hidden = false;
    showFormError('#tipFormError', '');
    const form = $('#tipForm');
    if (form && form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function onTipSubmit(event) {
    event.preventDefault();
    if (!isAdmin()) return;
    showFormError('#tipFormError', '');

    const tipIdEl = $('#tipId');
    const id = tipIdEl ? (tipIdEl.value || null) : null;
    const isEdit = Boolean(id);
    const payload = {
      title: ((($('#tipTitle') || {}).value || '').trim()) || (($('#tipMatch') || {}).value || '').trim(),
      competition: (($('#tipCompetition') || {}).value || '').trim(),
      match: $('#tipMatch').value.trim(),
      selection: $('#tipSelection').value.trim(),
      analysis: $('#tipAnalysis').value.trim(),
      access: $('#tipAccess').value === 'vip' ? 'vip' : 'free',
      status: $('#tipStatus').value === 'draft' ? 'draft' : 'published',
      kickoff_at: null
    };
    const oddsRaw = $('#tipOdds').value.trim().replace(',', '.');
    const odds = Number(oddsRaw);
    const kickoffRaw = $('#tipKickoff').value;

    if (!payload.title) return showFormError('#tipFormError', 'Unesi naslov tipa.');
    if (!payload.match) return showFormError('#tipFormError', 'Unesi par / meč.');
    if (!payload.selection) return showFormError('#tipFormError', 'Unesi tip (opciju).');
    if (!payload.analysis) return showFormError('#tipFormError', 'Unesi analizu.');
    if (!oddsRaw || !Number.isFinite(odds) || odds <= 1 || odds > 1000) {
      return showFormError('#tipFormError', 'Kvota mora biti broj veći od 1 (npr. 1.65).');
    }
    if (kickoffRaw) {
      const d = new Date(kickoffRaw);
      if (isNaN(d.getTime())) return showFormError('#tipFormError', 'Datum početka meča nije ispravan.');
      payload.kickoff_at = d.toISOString();
    }
    payload.odds = Math.round(odds * 100) / 100;

    const submit = $('#tipSubmitBtn');
    setBusy(submit, true, 'Čuvanje…');
    try {
      await backend.saveTip(payload, id);
      resetTipForm();
      await reloadData();
      showToast(isEdit ? 'Tip je izmenjen.' : (payload.status === 'published' ? 'Tip je objavljen.' : 'Nacrt je sačuvan.'));
    } catch (err) {
      showFormError('#tipFormError', friendlyError(err));
    } finally {
      setBusy(submit, false, 'Objavi tip');
    }
  }

  async function onDeleteTip(id) {
    if (!isAdmin()) return;
    const tip = state.adminTips.find((t) => t.id === id);
    if (!tip) return;
    if (!window.confirm('Obrisati tip „' + tip.title + '“? Ova akcija se ne može poništiti.')) return;
    try {
      await backend.deleteTip(id);
      const delTipIdEl = $('#tipId'); if (delTipIdEl && delTipIdEl.value === id) resetTipForm();
      await reloadData();
      showToast('Tip je obrisan.');
    } catch (err) {
      showToast(friendlyError(err), true);
    }
  }

  /* ---------- Admin: VIP tiket (2 tipa) ---------- */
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

  /* ---------- Admin: članarine ---------- */
  function resetMembershipForm() {
    const form = $('#membershipForm');
    if (!form) return;
    form.reset();
    const idEl = $('#membershipId'); if (idEl) idEl.value = '';
    const titleEl = $('#membershipFormTitle'); if (titleEl) titleEl.textContent = 'Nova članarina';
    const startEl = $('#membershipStart'); if (startEl) startEl.value = todayStr();
    const endEl = $('#membershipEnd'); if (endEl) endEl.value = addDaysStr(todayStr(), 30);
    const planEl = $('#membershipPlan'); if (planEl) planEl.value = 'monthly';
    const statusEl = $('#membershipStatus'); if (statusEl) statusEl.value = 'active';
    const cancelEl = $('#membershipCancelBtn'); if (cancelEl) cancelEl.hidden = true;
    showFormError('#membershipFormError', '');
  }

  function startEditMembership(id) {
    const m = state.memberships.find((x) => x.id === id);
    if (!m) return;
    $('#membershipId').value = m.id;
    renderAdminSection(); // osiguraj da select ima sve korisnike
    $('#membershipUser').value = m.user_id;
    $('#membershipPlan').value = m.plan || 'monthly';
    $('#membershipStart').value = String(m.starts_at).slice(0, 10);
    $('#membershipEnd').value = String(m.expires_at).slice(0, 10);
    $('#membershipStatus').value = m.status === 'cancelled' ? 'cancelled' : 'active';
    $('#membershipFormTitle').textContent = 'Izmena članarine';
    $('#membershipCancelBtn').hidden = false;
    showFormError('#membershipFormError', '');
    const form = $('#membershipForm');
    if (form && form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function onMembershipSubmit(event) {
    event.preventDefault();
    if (!isAdmin()) return;
    showFormError('#membershipFormError', '');
    const id = $('#membershipId').value || null;
    const payload = {
      user_id: $('#membershipUser').value,
      plan: $('#membershipPlan').value || 'monthly',
      starts_at: $('#membershipStart').value,
      expires_at: $('#membershipEnd').value,
      status: $('#membershipStatus').value === 'cancelled' ? 'cancelled' : 'active'
    };
    if (!payload.user_id) return showFormError('#membershipFormError', 'Izaberi korisnika.');
    if (!payload.starts_at || !payload.expires_at) return showFormError('#membershipFormError', 'Unesi datum početka i isteka.');
    if (payload.expires_at < payload.starts_at) return showFormError('#membershipFormError', 'Datum isteka ne može biti pre datuma početka.');

    const submit = $('#membershipSubmitBtn');
    setBusy(submit, true, 'Čuvanje…');
    try {
      await backend.saveMembership(payload, id);
      resetMembershipForm();
      await reloadData();
      showToast(id ? 'Članarina je izmenjena.' : 'Članarina je sačuvana.');
    } catch (err) {
      showFormError('#membershipFormError', friendlyError(err));
    } finally {
      setBusy(submit, false, 'Sačuvaj članarinu');
    }
  }

  async function onDeleteMembership(id) {
    if (!isAdmin()) return;
    const m = state.memberships.find((x) => x.id === id);
    if (!m) return;
    const p = findProfile(m.user_id);
    const who = p ? (p.email || p.full_name) : 'korisnika';
    if (!window.confirm('Obrisati članarinu za ' + who + '?')) return;
    try {
      await backend.deleteMembership(id);
      if ($('#membershipId') && $('#membershipId').value === id) resetMembershipForm();
      await reloadData();
      showToast('Članarina je obrisana.');
    } catch (err) {
      showToast(friendlyError(err), true);
    }
  }

  function onPlanChange() {
    if ($('#membershipId').value) return;
    const start = $('#membershipStart').value || todayStr();
    const days = PLAN_DAYS[$('#membershipPlan').value] || 30;
    $('#membershipStart').value = start;
    $('#membershipEnd').value = addDaysStr(start, days);
  }

  /* =========================================================
   * 8. DOGAĐAJI
   * ========================================================= */
  function closeMobileNav() {
    const nav = $('#mainNav');
    const toggle = $('#navToggle');
    if (nav) nav.classList.remove('is-open');
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Otvori meni');
    }
  }

  function wireStaticEvents() {
    // Mobilna navigacija
    const toggle = $('#navToggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const nav = $('#mainNav');
        const open = nav.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Zatvori meni' : 'Otvori meni');
      });
    }
    const nav = $('#mainNav');
    if (nav) nav.addEventListener('click', (e) => { if (e.target.closest('a')) closeMobileNav(); });

    // Auth modal
    const authForm = $('#authForm');
    if (authForm) authForm.addEventListener('submit', onAuthSubmit);
    const authClose = $('#authClose');
    if (authClose) authClose.addEventListener('click', closeAuth);
    $$('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.authView = tab.dataset.authView === 'register' ? 'register' : 'login';
        applyAuthView();
      });
    });
    const authFoot = $('#authFoot');
    if (authFoot) {
      authFoot.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-auth-view]');
        if (!btn) return;
        state.authView = btn.dataset.authView === 'register' ? 'register' : 'login';
        applyAuthView();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('#authModal').hidden) closeAuth();
        closeMobileNav();
      }
    });

    // Admin tabovi
    $$('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const name = tab.dataset.tab;
        $$('.admin-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        const panels = { tips: '#adminTipsPanel', tiket: '#adminTicketPanel', users: '#adminUsersPanel', members: '#adminMembersPanel', messages: '#adminMessagesPanel', requests: '#adminRequestsPanel' };
        Object.keys(panels).forEach((key) => {
          const panel = $(panels[key]);
          if (panel) panel.hidden = key !== name;
        });
      });
    });

    // Admin forme
    const tipForm = $('#tipForm');
    if (tipForm) tipForm.addEventListener('submit', onTipSubmit);
    const tipCancel = $('#tipCancelBtn');
    if (tipCancel) tipCancel.addEventListener('click', resetTipForm);
    const ticketForm = $('#ticketForm');
    if (ticketForm) ticketForm.addEventListener('submit', onTicketSubmit);
    const ticketCancel = $('#ticketCancelBtn');
    if (ticketCancel) ticketCancel.addEventListener('click', resetTicketForm);
    ['#ticketOdds1', '#ticketOdds2'].forEach((sel) => {
      const input = $(sel);
      if (input) input.addEventListener('input', updateTicketTotal);
    });
    const membershipForm = $('#membershipForm');
    if (membershipForm) membershipForm.addEventListener('submit', onMembershipSubmit);
    const membershipCancel = $('#membershipCancelBtn');
    if (membershipCancel) membershipCancel.addEventListener('click', resetMembershipForm);
    const membershipPlan = $('#membershipPlan');
    if (membershipPlan) membershipPlan.addEventListener('change', onPlanChange);
    const membershipStart = $('#membershipStart');
    if (membershipStart) membershipStart.addEventListener('change', onPlanChange);
    resetMembershipForm();
    resetTicketForm();

    // Delegirani klikovi (dinamički elementi)
    document.addEventListener('click', (e) => {
      const openAuthBtn = e.target.closest('[data-open-auth]');
      if (openAuthBtn) { openAuth(openAuthBtn.dataset.openAuth); return; }

      const closeModalBtn = e.target.closest('[data-close-modal]');
      if (closeModalBtn) { closeAuth(); return; }

      const logoutBtn = e.target.closest('[data-logout]');
      if (logoutBtn) { onLogout(); return; }

      const planBtn = e.target.closest('[data-plan-cta]');
      if (planBtn) { onPlanCta(planBtn.dataset.planCta); return; }

      const editTipBtn = e.target.closest('[data-edit-tip]');
      if (editTipBtn) { startEditTip(editTipBtn.dataset.editTip); return; }

      const deleteTipBtn = e.target.closest('[data-delete-tip]');
      if (deleteTipBtn) { onDeleteTip(deleteTipBtn.dataset.deleteTip); return; }

      const editTicketBtn = e.target.closest('[data-edit-ticket]');
      if (editTicketBtn) { startEditTicket(editTicketBtn.dataset.editTicket); return; }

      const deleteTicketBtn = e.target.closest('[data-delete-ticket]');
      if (deleteTicketBtn) { onDeleteTicket(deleteTicketBtn.dataset.deleteTicket); return; }

      const editMemberBtn = e.target.closest('[data-edit-membership]');
      if (editMemberBtn) { startEditMembership(editMemberBtn.dataset.editMembership); return; }

      const deleteMemberBtn = e.target.closest('[data-delete-membership]');
      if (deleteMemberBtn) { onDeleteMembership(deleteMemberBtn.dataset.deleteMembership); return; }
    });
  }

  /* =========================================================
   * 9. POKRETANJE
   * ========================================================= */
  // Javni hook za dodatne module (kontakt i zahtevi za članstvo).
  window.MGApp = {
    showToast: showToast,
    openAuth: openAuth,
    reloadData: reloadData
  };

  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

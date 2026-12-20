/*
 * Mock Supabase server za lokalno testiranje sajta bez prave baze.
 *
 * Pokreće statički sajt i oponaša samo deo Supabase API-ja koji sajt koristi:
 *   - GoTrue Auth: /auth/v1/signup, /auth/v1/token, /auth/v1/logout, /auth/v1/user
 *   - PostgREST:   /rest/v1/profiles, /rest/v1/tips, /rest/v1/memberships
 * i RLS pravila iz supabase/migrations/20261220000001_init.sql.
 *
 * Upotreba:  node tests/mock-supabase-server.mjs [port]
 * Zatim otvori http://127.0.0.1:3100 — config.js se servira sa testnim ključevima.
 *
 * Ovo je samo testni alat. Ne objavljuje se na GitHub Pages (workflow briše tests/).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.argv[2] || process.env.PORT || 3100);
const ANON_KEY = 'mock-anon-key-0123456789abcdef';

/* ---------------- in-memory baza ---------------- */
const now = Date.now();
const iso = (h) => new Date(now + h * 3600000).toISOString();
const pad = (n) => String(n).padStart(2, '0');
const dateStr = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const db = {
  users: [
    { id: 'mock-admin', email: 'admin@milicageluk.rs', password: 'MilicaAdmin2026!', created_at: iso(-24 * 30) },
    { id: 'mock-clan', email: 'clan@milicageluk.rs', password: 'ClanDemo2026!', created_at: iso(-24 * 10) }
  ],
  profiles: [
    { id: 'mock-admin', email: 'admin@milicageluk.rs', full_name: 'Milica Geluk', role: 'admin', created_at: iso(-24 * 30) },
    { id: 'mock-clan', email: 'clan@milicageluk.rs', full_name: 'Demo Član', role: 'user', created_at: iso(-24 * 10) }
  ],
  memberships: [
    { id: 'mock-membership-1', user_id: 'mock-clan', plan: 'monthly', starts_at: dateStr(-5), expires_at: dateStr(25), status: 'active', created_at: iso(-24 * 5), updated_at: iso(-24 * 5) }
  ],
  tips: [
    {
      id: 'mock-tip-1', title: 'Derbi kola bez iznenađenja', competition: 'Premier League', match: 'Arsenal – Chelsea',
      selection: 'Arsenal pobeda ili nerešeno (1X)', odds: 1.55,
      analysis: 'Arsenal je u odličnoj formi kod kuće i retko gubi u velikim utakmicama.',
      access: 'free', status: 'published', kickoff_at: iso(26), created_by: 'mock-admin', created_at: iso(-20), updated_at: iso(-20)
    },
    {
      id: 'mock-tip-2', title: 'La Liga — siguran gol-festival', competition: 'La Liga', match: 'Barcelona – Sevilla',
      selection: 'Više od 2.5 gola', odds: 1.65,
      analysis: 'Barcelona igra otvoreno i daje mnogo golova na domaćem terenu.',
      access: 'free', status: 'published', kickoff_at: iso(50), created_by: 'mock-admin', created_at: iso(-18), updated_at: iso(-18)
    },
    {
      id: 'mock-tip-vip-1', title: 'VIP: Zlatni tip vikenda', competition: 'Premier League', match: 'Liverpool – Manchester City',
      selection: 'Liverpool pobeda', odds: 2.10,
      analysis: 'Anfield je tvrđava, a City igra bez dva ključna igrača u vezi.',
      access: 'vip', status: 'published', kickoff_at: iso(28), created_by: 'mock-admin', created_at: iso(-15), updated_at: iso(-15)
    },
    {
      id: 'mock-tip-vip-draft', title: 'VIP: Nacrt za sledeće kolo', competition: 'Bundesliga', match: 'Dortmund – Leipzig',
      selection: 'Više od 2.5 gola', odds: 1.72,
      analysis: 'Nacrt — vidljiv samo administratoru.',
      access: 'vip', status: 'draft', kickoff_at: iso(120), created_by: 'mock-admin', created_at: iso(-6), updated_at: iso(-6)
    }
  ]
};

const tokens = new Map(); // access_token -> { userId, kind }
const refreshTokens = new Map(); // refresh_token -> userId

function isAdmin(userId) {
  const p = db.profiles.find((x) => x.id === userId);
  return Boolean(p && p.role === 'admin');
}
function hasActiveMembership(userId) {
  const today = dateStr(0);
  return db.memberships.some((m) => m.user_id === userId && m.status === 'active' && m.starts_at <= today && m.expires_at >= today);
}
function publicUser(u) {
  return { id: u.id, email: u.email, created_at: u.created_at, user_metadata: { full_name: (db.profiles.find((p) => p.id === u.id) || {}).full_name || '' } };
}
function issueSession(user) {
  const access_token = 'mock-access-' + crypto.randomUUID();
  const refresh_token = 'mock-refresh-' + crypto.randomUUID();
  tokens.set(access_token, { userId: user.id, kind: 'access' });
  refreshTokens.set(refresh_token, user.id);
  return {
    access_token, refresh_token, token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, user: publicUser(user)
  };
}
function callerFromRequest(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || token === ANON_KEY) return null;
  const entry = tokens.get(token);
  if (!entry) return null;
  return entry.userId;
}

/* ---------------- HTTP helpers ---------------- */
function sendJson(res, status, body) {
  const text = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(text);
}
function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { resolve({}); }
    });
  });
}

/* ---------------- Auth (GoTrue) ---------------- */
async function handleAuth(req, res, url) {
  const p = url.pathname;

  if (p === '/auth/v1/signup' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: 'validation_failed', msg: 'Unable to validate email address: invalid format' });
    }
    if (password.length < 6) {
      return sendJson(res, 422, { error: 'weak_password', msg: 'Password should be at least 6 characters.' });
    }
    if (db.users.some((u) => u.email === email)) {
      return sendJson(res, 422, { error: 'user_already_exists', msg: 'User already registered' });
    }
    const user = { id: crypto.randomUUID(), email, password, created_at: new Date().toISOString() };
    db.users.push(user);
    db.profiles.push({
      id: user.id, email, full_name: String((body.data && body.data.full_name) || ''), role: 'user', created_at: user.created_at
    });
    return sendJson(res, 200, issueSession(user));
  }

  if (p === '/auth/v1/token' && req.method === 'POST') {
    const grant = url.searchParams.get('grant_type');
    const body = await readBody(req);
    if (grant === 'password') {
      const email = String(body.email || '').trim().toLowerCase();
      const user = db.users.find((u) => u.email === email && u.password === body.password);
      if (!user) return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
      return sendJson(res, 200, issueSession(user));
    }
    if (grant === 'refresh_token') {
      const userId = refreshTokens.get(body.refresh_token);
      if (!userId) return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' });
      const user = db.users.find((u) => u.id === userId);
      if (!user) return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' });
      refreshTokens.delete(body.refresh_token);
      return sendJson(res, 200, issueSession(user));
    }
    return sendJson(res, 400, { error: 'unsupported_grant_type' });
  }

  if (p === '/auth/v1/logout' && req.method === 'POST') {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!tokens.has(token)) return sendJson(res, 401, { msg: 'invalid JWT' });
    const userId = tokens.get(token).userId;
    for (const [t, v] of tokens) if (v.userId === userId) tokens.delete(t);
    for (const [t, uid] of refreshTokens) if (uid === userId) refreshTokens.delete(t);
    res.writeHead(204);
    return res.end();
  }

  if (p === '/auth/v1/user' && req.method === 'GET') {
    const userId = callerFromRequest(req);
    if (!userId) return sendJson(res, 401, { msg: 'invalid JWT: unable to parse or verify signature' });
    const user = db.users.find((u) => u.id === userId);
    if (!user) return sendJson(res, 401, { msg: 'User not found' });
    return sendJson(res, 200, publicUser(user));
  }

  return sendJson(res, 404, { msg: 'not found' });
}

/* ---------------- PostgREST ---------------- */
function compareValues(a, b) {
  const av = a == null ? null : a;
  const bv = b == null ? null : b;
  if (av == null && bv == null) return 0;
  if (av == null) return 1;
  if (bv == null) return -1;
  if (typeof av === 'number' && typeof bv === 'number') return av - bv;
  return String(av).localeCompare(String(bv));
}

function applyQuery(rows, url) {
  let result = rows.slice();
  const order = url.searchParams.get('order');
  const select = url.searchParams.get('select');

  for (const [key, value] of url.searchParams.entries()) {
    if (key === 'select' || key === 'order') continue;
    const m = String(value).match(/^eq\.(.*)$/);
    if (m) result = result.filter((r) => String(r[key] ?? '') === m[1]);
  }

  if (order) {
    const [field, dir, nulls] = order.split('.');
    result.sort((a, b) => {
      const av = a[field] == null ? null : a[field];
      const bv = b[field] == null ? null : b[field];
      if (av == null && bv == null) return 0;
      if (av == null) return nulls === 'nullslast' ? 1 : -1;
      if (bv == null) return nulls === 'nullslast' ? -1 : 1;
      const c = compareValues(av, bv);
      return dir === 'desc' ? -c : c;
    });
  }

  if (select && select !== '*') {
    const cols = select.split(',').map((s) => s.trim()).filter(Boolean);
    result = result.map((r) => {
      const out = {};
      for (const c of cols) out[c] = r[c];
      return out;
    });
  }
  return result;
}

async function handleRest(req, res, url) {
  const table = url.pathname.replace('/rest/v1/', '').split('/')[0];
  const callerId = callerFromRequest(req);
  const admin = isAdmin(callerId);
  const auth = req.headers.authorization || '';
  const anon = !callerId;

  if (!['profiles', 'tips', 'memberships'].includes(table)) return sendJson(res, 404, { message: 'relation does not exist' });
  const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readBody(req) : null;

  /* ---- SELECT ---- */
  if (req.method === 'GET') {
    let rows;
    if (table === 'tips') {
      rows = db.tips.filter((t) => {
        if (admin) return true;
        if (t.status !== 'published') return false;
        if (t.access === 'free') return true;
        return !anon && hasActiveMembership(callerId);
      });
    } else if (table === 'profiles') {
      if (anon) return sendJson(res, 401, { message: 'permission denied for table profiles' });
      rows = db.profiles.filter((p) => admin || p.id === callerId);
    } else {
      if (anon) return sendJson(res, 401, { message: 'permission denied for table memberships' });
      rows = db.memberships.filter((m) => admin || m.user_id === callerId);
    }
    return sendJson(res, 200, applyQuery(rows, url));
  }

  /* ---- INSERT ---- */
  if (req.method === 'POST') {
    if (table === 'tips') {
      if (!admin) return sendJson(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "tips"' });
      const nowIso = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(), title: '', competition: '', match: '', selection: '', odds: 0, analysis: '',
        access: 'free', status: 'published', kickoff_at: null,
        ...body, odds: Number(body.odds), created_by: callerId, created_at: nowIso, updated_at: nowIso
      };
      db.tips.push(row);
      return sendJson(res, 201, [row]);
    }
    if (table === 'memberships') {
      if (!admin) return sendJson(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "memberships"' });
      const nowIso = new Date().toISOString();
      const row = { id: crypto.randomUUID(), user_id: '', plan: 'monthly', starts_at: dateStr(0), expires_at: dateStr(30), status: 'active', ...body, created_at: nowIso, updated_at: nowIso };
      db.memberships.push(row);
      return sendJson(res, 201, [row]);
    }
    return sendJson(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "' + table + '"' });
  }

  /* ---- UPDATE ---- */
  if (req.method === 'PATCH') {
    const filter = url.searchParams.get('id');
    const id = filter && filter.startsWith('eq.') ? filter.slice(3) : null;
    if (table === 'tips') {
      if (!admin) return sendJson(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "tips"' });
      const rows = db.tips.filter((t) => t.id === id);
      for (const r of rows) Object.assign(r, body, { id: r.id, odds: body.odds !== undefined ? Number(body.odds) : r.odds, updated_at: new Date().toISOString() });
      return sendJson(res, 200, rows);
    }
    if (table === 'memberships') {
      if (!admin) return sendJson(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "memberships"' });
      const rows = db.memberships.filter((m) => m.id === id);
      for (const r of rows) Object.assign(r, body, { id: r.id, updated_at: new Date().toISOString() });
      return sendJson(res, 200, rows);
    }
    if (table === 'profiles') {
      if (!admin) return sendJson(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "profiles"' });
      const rows = db.profiles.filter((p) => p.id === id);
      for (const r of rows) { Object.assign(r, body, { id: r.id, role: admin ? (body.role || r.role) : r.role }); }
      return sendJson(res, 200, rows);
    }
  }

  /* ---- DELETE ---- */
  if (req.method === 'DELETE') {
    const filter = url.searchParams.get('id');
    const id = filter && filter.startsWith('eq.') ? filter.slice(3) : null;
    if (table === 'tips') {
      if (!admin) return sendJson(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "tips"' });
      db.tips = db.tips.filter((t) => t.id !== id);
      return sendJson(res, 200, []);
    }
    if (table === 'memberships') {
      if (!admin) return sendJson(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "memberships"' });
      db.memberships = db.memberships.filter((m) => m.id !== id);
      return sendJson(res, 200, []);
    }
  }

  return sendJson(res, 405, { message: 'method not allowed' });
}

/* ---------------- static files ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function mockConfigScript() {
  // URL se računa iz adrese strane, da radi i kroz proxy/preview https adresu.
  let cfg = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
  cfg = cfg.replace(
    /SUPABASE_URL:\s*""/,
    'SUPABASE_URL: (typeof window !== "undefined" && window.location ? window.location.origin : "http://127.0.0.1:' + PORT + '")'
  );
  cfg = cfg.replace(/SUPABASE_ANON_KEY:\s*""/, `SUPABASE_ANON_KEY: "${ANON_KEY}"`);
  return cfg;
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';

  if (rel === '/config.js') {
    res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-store' });
    return res.end(mockConfigScript());
  }

  const filePath = path.join(ROOT, path.normalize(rel));

  // index.html dobija config ugrađen direktno u stranu (bez keša).
  if (rel === '/index.html') {
    return fs.readFile(filePath, 'utf8', (err, html) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
      const injected = html.replace(/<script src="\.\/config\.js[^"]*"><\/script>/, '<script>\n' + mockConfigScript() + '\n</script>');
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
      res.end(injected);
    });
  }
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  try {
    if (url.pathname.startsWith('/auth/v1/')) return await handleAuth(req, res, url);
    if (url.pathname.startsWith('/rest/v1/')) return await handleRest(req, res, url);
    return serveStatic(req, res, url);
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { message: String(err && err.message || err) });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Mock Supabase server: http://127.0.0.1:${PORT}`);
});

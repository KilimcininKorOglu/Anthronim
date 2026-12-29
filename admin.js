import fs from 'node:fs';
import { timingSafeEqual, createHmac, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { addKey, removeKey, toggleKey, listKeys, getStats, getLogs, addToken, removeToken, toggleToken, updateToken, listTokens, listBenchmarkModels, addBenchmarkModel, removeBenchmarkModel, toggleBenchmarkModel, getSetting, setSetting, safeEqual } from './db.js';
import { renderTemplate, getLang } from './lang.js';
import { fetchRawModels } from './models.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ADMIN_USER = process.env.ADMIN_USER;
const ADMIN_PASS = process.env.ADMIN_PASS;
const AUTH_TOKEN_ENV = process.env.AUTH_TOKEN;
const adminEnabled = !!(ADMIN_USER && ADMIN_PASS);

const rawAdminPath = process.env.ADMIN_PATH || '/admin';
export const ADMIN_PATH = (rawAdminPath.startsWith('/') ? rawAdminPath : '/' + rawAdminPath).replace(/\/+$/, '');

const TRUST_PROXY = process.env.TRUST_PROXY === 'true';

export const authFailures = new Map();
const AUTH_FAILURES_MAP_MAX = 10000;
export const MAX_FAILURES = parseInt(process.env.MAX_AUTH_FAILURES || '5', 10);
export const LOCKOUT_MS = parseInt(process.env.LOCKOUT_MINUTES || '15', 10) * 60 * 1000;

const JWT_SECRET = process.env.ADMIN_JWT_SECRET || randomBytes(32).toString('hex');
const JWT_EXPIRY_SEC = parseInt(process.env.ADMIN_JWT_HOURS || '168', 10) * 3600;
if (!process.env.ADMIN_JWT_SECRET) console.warn('ADMIN_JWT_SECRET not set — sessions invalidated on every restart');

function base64url(buf) { return (Buffer.isBuffer(buf) ? buf : Buffer.from(buf)).toString('base64url'); }

function signJwt(payload) {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64url(JSON.stringify({ ...payload, iat: now, exp: now + JWT_EXPIRY_SEC, epoch: getTokenEpoch() }));
  const sig = base64url(createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

// Server-side revocation: a monotonic epoch counter embedded in each token.
// Logout increments the persisted epoch so every token minted with an older
// epoch is rejected. An integer counter avoids the same-second ambiguity a
// timestamp comparison would have. Lazily loaded because this module is
// imported before initDb().
let tokenEpoch = null;
function getTokenEpoch() {
  if (tokenEpoch === null) tokenEpoch = parseInt(getSetting('admin_token_epoch') || '0', 10);
  return tokenEpoch;
}

function verifyJwt(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const sigBuf = Buffer.from(base64url(createHmac('sha256', JWT_SECRET).update(`${parts[0]}.${parts[1]}`).digest()));
  const candBuf = Buffer.from(parts[2]);
  if (sigBuf.length !== candBuf.length || !timingSafeEqual(sigBuf, candBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    // Reject tokens minted before the current epoch (revoked by a logout).
    if ((payload.epoch || 0) < getTokenEpoch()) return null;
    return payload;
  } catch { return null; }
}

function parseCookie(req, name) {
  const header = req.headers.cookie || '';
  const match = header.split(';').map(c => c.trim()).find(c => c.startsWith(name + '='));
  return match ? match.slice(name.length + 1) : null;
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, record] of authFailures) {
    if (now >= record.resetAt) authFailures.delete(ip);
  }
}, parseInt(process.env.LOCKOUT_CLEANUP_MINUTES || '5', 10) * 60 * 1000);

function preRender(filePath) {
  let raw = fs.readFileSync(join(__dirname, filePath), 'utf8');
  if (ADMIN_PATH !== '/admin') raw = raw.replaceAll('/admin', ADMIN_PATH);
  return { tr: renderTemplate(raw, 'tr'), en: renderTemplate(raw, 'en') };
}
const adminHtml = preRender('admin.html');
const logsHtml = preRender('logs.html');

const JSON_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

function sendJson(res, status, data) {
  res.writeHead(status, JSON_HEADERS);
  res.end(JSON.stringify(data));
}

function checkBasicAuth(req) {
  const header = req.headers['authorization'] || '';
  if (!header.startsWith('Basic ')) return false;
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const colon = decoded.indexOf(':');
  if (colon === -1) return false;
  const user = decoded.slice(0, colon);
  const pass = decoded.slice(colon + 1);
  return safeEqual(user, ADMIN_USER) && safeEqual(pass, ADMIN_PASS);
}

export function getClientIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) return xff.split(',').pop().trim();
  }
  return req.socket.remoteAddress;
}

function isLockedOut(record) {
  return !!record && record.count >= MAX_FAILURES && Date.now() < record.resetAt;
}

// Counts one failed attempt. Callers must pass a record they read on the same
// synchronous tick, or concurrent requests can reset the counter.
function recordFailure(ip, record) {
  const now = Date.now();
  if (!record || now >= record.resetAt) {
    if (authFailures.size >= AUTH_FAILURES_MAP_MAX) authFailures.delete(authFailures.keys().next().value);
    authFailures.set(ip, { count: 1, resetAt: now + LOCKOUT_MS, lockoutCount: record?.lockoutCount || 0 });
    return;
  }
  record.count++;
  if (record.count >= MAX_FAILURES) {
    record.lockoutCount = (record.lockoutCount || 0) + 1;
    record.resetAt = now + LOCKOUT_MS * Math.pow(2, Math.min(record.lockoutCount, 4));
  }
}

function redirect(res, location, headers = {}) {
  res.writeHead(302, { 'Location': location, ...headers });
  res.end();
}

// Browsers go to the login page; API clients get a plain text status.
function denyAccess(req, res, { query = '', status, headers = {}, text }) {
  if ((req.headers['accept'] || '').includes('text/html')) {
    redirect(res, ADMIN_PATH + '/login' + query);
    return;
  }
  res.writeHead(status, { 'Content-Type': 'text/plain', ...headers });
  res.end(text);
}

function requireAuth(req, res) {
  if (verifyJwt(parseCookie(req, 'admin_token'))) return true;
  const ip = getClientIp(req);
  const record = authFailures.get(ip);
  if (isLockedOut(record)) {
    const retryAfter = String(Math.ceil((record.resetAt - Date.now()) / 1000));
    denyAccess(req, res, { query: '?error=lockout', status: 429, headers: { 'Retry-After': retryAfter }, text: 'Too Many Requests' });
    return false;
  }
  if (checkBasicAuth(req)) {
    authFailures.delete(ip);
    return true;
  }
  recordFailure(ip, record);
  denyAccess(req, res, { status: 401, text: 'Unauthorized' });
  return false;
}

function maskKey(key) {
  if (key.length <= 12) return '****' + key.slice(-4);
  return key.slice(0, 8) + '****...' + key.slice(-4);
}

const MAX_BODY_MB = process.env.ADMIN_MAX_BODY_MB || '1';
const MAX_BODY = parseInt(MAX_BODY_MB, 10) * 1024 * 1024;

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) {
      // Do not destroy the socket: an RST reset would kill the connection
      // before the 413 is written. Throw instead so the handler can respond
      // and the socket closes cleanly.
      throw Object.assign(new Error('Body too large'), { statusCode: 413, limitMb: MAX_BODY_MB });
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function extractIdFromPath(pathname) {
  // /admin/api/keys/123 → 123
  const parts = pathname.split('/');
  return parseInt(parts[parts.length - 1], 10);
}

async function readFormBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    // Stop consuming without an RST reset so the caller's redirect still
    // reaches the client; a destroy() here would close the socket first.
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString('utf8')));
}

const LOGIN_HTML_RAW = `<!DOCTYPE html>
<html lang="{{html_lang}}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="#D4D0C8">
<title>{{login_title}} - Anthronim</title>
<link rel="icon" type="image/svg+xml" href="{{favicon}}">
<style>
{{theme_css}}
</style></head><body>
<div class="portal">
<header class="site-header"><p class="logo"><a href="/">Anthronim</a></p><p class="best-viewed">{{best_viewed}}</p></header>
<main class="stack">
<section class="card login">
<h1 class="card-head is-blue">{{login_title}}</h1>
<p class="error-text" id="err" role="alert"></p>
<form method="POST" action="/admin/login">
<div class="form-table">
<label for="username">{{username}}</label><div><input id="username" name="username" autocomplete="username" required autofocus></div>
<label for="password">{{password}}</label><div><input id="password" name="password" type="password" autocomplete="current-password" required></div>
</div>
<button type="submit" class="btn btn-primary">{{login_btn}}</button>
</form>
</section>
</main>
<footer class="site-footer"><div class="footer-links"><a href="/set-lang/tr" lang="tr">Türkçe</a><a href="/set-lang/en" lang="en">English</a></div></footer>
</div>
<script>
const messages = { invalid: '{{login_invalid}}', lockout: '{{login_lockout}}' };
document.getElementById('err').textContent = messages[new URLSearchParams(location.search).get('error')] || '';
</script></body></html>`;
function preRenderLogin() {
  let raw = ADMIN_PATH === '/admin' ? LOGIN_HTML_RAW : LOGIN_HTML_RAW.replaceAll('/admin/login', ADMIN_PATH + '/login');
  return { tr: renderTemplate(raw, 'tr'), en: renderTemplate(raw, 'en') };
}
const loginHtml = preRenderLogin();

function sendHtml(req, res, pages) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'Cache-Control': 'no-store' });
  res.end(pages[getLang(req)]);
}

function sendNotFound(res) {
  sendJson(res, 404, { error: { type: 'not_found', message: '[Proxy] Not found' } });
}

function sendResult(res, changed, notFoundMessage) {
  sendJson(res, changed ? 200 : 404, changed ? { ok: true } : { error: notFoundMessage });
}

// --- Session ---

async function handleLogin(req, res) {
  const ip = getClientIp(req);
  // Read the body first, then fetch the failure record. Doing the get, the
  // lockout check, and the counter update on one synchronous tick (no await
  // in between) prevents a TOCTOU race where concurrent requests all read a
  // stale record and overwrite the counter back to 1, bypassing the lockout.
  const body = await readFormBody(req);
  const record = authFailures.get(ip);
  if (isLockedOut(record)) {
    redirect(res, ADMIN_PATH + '/login?error=lockout');
    return;
  }
  if (!body || !safeEqual(body.username || '', ADMIN_USER) || !safeEqual(body.password || '', ADMIN_PASS)) {
    recordFailure(ip, record);
    redirect(res, ADMIN_PATH + '/login?error=invalid');
    return;
  }
  authFailures.delete(ip);
  const token = signJwt({ user: ADMIN_USER });
  redirect(res, ADMIN_PATH, { 'Set-Cookie': `admin_token=${token}; Path=${ADMIN_PATH}; HttpOnly; SameSite=Lax; Secure; Max-Age=${JWT_EXPIRY_SEC}` });
}

// POST-only + requireAuth: a state-changing GET (or cross-site POST, which
// SameSite=Lax strips of the cookie) cannot force a logout. This matters
// because logout advances the revocation epoch, killing every token minted so
// far (including any stolen copy), not just this cookie.
function handleLogout(req, res) {
  tokenEpoch = getTokenEpoch() + 1;
  setSetting('admin_token_epoch', tokenEpoch);
  redirect(res, ADMIN_PATH + '/login', { 'Set-Cookie': `admin_token=; Path=${ADMIN_PATH}; HttpOnly; SameSite=Lax; Secure; Max-Age=0` });
}

// --- Collections ---

function handleGetLogs(req, res) {
  const { searchParams } = new URL(req.url, `http://${req.headers.host}`);
  const limit = Math.min(parseInt(searchParams.get('limit') || '100', 10), 500);
  const offset = Math.max(parseInt(searchParams.get('offset') || '0', 10), 0);
  const statusMin = searchParams.get('status') === 'error' ? 400 : null;
  sendJson(res, 200, getLogs({ limit, offset, statusMin, model: searchParams.get('model') || null }));
}

function handleListKeys(req, res) {
  sendJson(res, 200, listKeys().map(k => ({ ...k, key: maskKey(k.key) })));
}

function handleListTokens(req, res) {
  sendJson(res, 200, listTokens().map(t => ({
    ...t,
    token: t.plaintext || t.token.slice(0, 12) + '...',
    plaintext: undefined,
  })));
}

// Runs a write and answers 409 when it hits a UNIQUE constraint.
function sendUnlessDuplicate(res, write, duplicateMessage) {
  try {
    write();
  } catch (err) {
    if (err.code !== 'SQLITE_CONSTRAINT_UNIQUE') throw err;
    sendJson(res, 409, { error: duplicateMessage });
  }
}

async function handleAddKey(req, res) {
  const body = await readJsonBody(req);
  if (!body.key || typeof body.key !== 'string') {
    sendJson(res, 400, { error: 'key alanı zorunlu' });
    return;
  }
  sendUnlessDuplicate(res, () => sendJson(res, 201, { id: addKey(body.key.trim(), (body.label || '').trim()) }), 'Bu API anahtarı zaten mevcut');
}

async function handleAddToken(req, res) {
  const body = await readJsonBody(req);
  if (!body.token || typeof body.token !== 'string') {
    sendJson(res, 400, { error: 'token alanı zorunlu' });
    return;
  }
  sendUnlessDuplicate(res, () => sendJson(res, 201, { id: addToken(body.token.trim(), (body.label || '').trim()) }), 'Bu erişim anahtarı zaten mevcut');
}

async function handleAddBenchmark(req, res) {
  const body = await readJsonBody(req);
  if (!body.model || typeof body.model !== 'string') {
    sendJson(res, 400, { error: 'model alanı zorunlu' });
    return;
  }
  addBenchmarkModel(body.model.trim());
  sendJson(res, 201, { ok: true });
}

// --- Single items ---

async function handlePatchKey(req, res, id) {
  const body = await readJsonBody(req);
  if (typeof body.isActive !== 'boolean') {
    sendJson(res, 400, { error: 'isActive (boolean) alanı zorunlu' });
    return;
  }
  sendResult(res, toggleKey(id, body.isActive), 'Anahtar bulunamadı');
}

// Without AUTH_TOKEN, removing the last active token would open the proxy.
function isLastActiveToken(id) {
  return !AUTH_TOKEN_ENV && !listTokens().some(t => t.is_active && t.id !== id);
}

function handleDeleteToken(req, res, id) {
  if (isLastActiveToken(id)) {
    sendJson(res, 400, { error: 'Son aktif erişim anahtarı silinemez' });
    return;
  }
  sendResult(res, removeToken(id), 'Erişim anahtarı bulunamadı');
}

async function handlePatchToken(req, res, id) {
  const body = await readJsonBody(req);
  const label = typeof body.label === 'string' ? body.label.trim() : undefined;
  const token = typeof body.token === 'string' ? body.token.trim() : undefined;
  if (label !== undefined || token !== undefined) {
    sendUnlessDuplicate(res, () => sendResult(res, updateToken(id, { label, token }), 'Erişim anahtarı bulunamadı'), 'Bu erişim anahtarı zaten mevcut');
    return;
  }
  if (typeof body.isActive !== 'boolean') {
    sendJson(res, 400, { error: 'isActive, label veya token alanı zorunlu' });
    return;
  }
  if (!body.isActive && isLastActiveToken(id)) {
    sendJson(res, 400, { error: 'Son aktif erişim anahtarı devre dışı bırakılamaz' });
    return;
  }
  sendResult(res, toggleToken(id, body.isActive), 'Erişim anahtarı bulunamadı');
}

async function handlePatchBenchmark(req, res, id) {
  const body = await readJsonBody(req);
  if (typeof body.isActive !== 'boolean') {
    sendJson(res, 400, { error: 'isActive alanı zorunlu' });
    return;
  }
  sendResult(res, toggleBenchmarkModel(id, body.isActive), 'Bulunamadı');
}

// --- Routing ---

// The only routes that answer without authentication.
const PUBLIC_ROUTES = {
  'GET /login': (req, res) => sendHtml(req, res, loginHtml),
  'POST /login': handleLogin,
};

const ROUTES = {
  'POST /logout': handleLogout,
  'GET ': (req, res) => sendHtml(req, res, adminHtml),
  'GET /logs': (req, res) => sendHtml(req, res, logsHtml),
  'GET /api/stats': (req, res) => sendJson(res, 200, getStats()),
  'GET /api/logs': handleGetLogs,
  'GET /api/models': async (req, res) => sendJson(res, 200, await fetchRawModels()),
  'GET /api/keys': handleListKeys,
  'POST /api/keys': handleAddKey,
  'GET /api/tokens': handleListTokens,
  'POST /api/tokens': handleAddToken,
  'GET /api/benchmarks': (req, res) => sendJson(res, 200, listBenchmarkModels()),
  'POST /api/benchmarks': handleAddBenchmark,
};

const ITEM_ROUTES = {
  'DELETE keys': (req, res, id) => sendResult(res, removeKey(id), 'Anahtar bulunamadı'),
  'PATCH keys': handlePatchKey,
  'DELETE tokens': handleDeleteToken,
  'PATCH tokens': handlePatchToken,
  'DELETE benchmarks': (req, res, id) => sendResult(res, removeBenchmarkModel(id), 'Bulunamadı'),
  'PATCH benchmarks': handlePatchBenchmark,
};

async function handleItem(req, res, sub) {
  const resource = sub.match(/^\/api\/(keys|tokens|benchmarks)\//)?.[1];
  const handler = ITEM_ROUTES[`${req.method} ${resource}`];
  if (!handler) {
    sendNotFound(res);
    return;
  }
  const id = extractIdFromPath(sub);
  if (isNaN(id)) {
    sendJson(res, 400, { error: 'Geçersiz ID' });
    return;
  }
  await handler(req, res, id);
}

export async function handleAdmin(req, res, pathname) {
  if (!adminEnabled) {
    sendNotFound(res);
    return;
  }
  const sub = pathname.slice(ADMIN_PATH.length);
  const route = `${req.method} ${sub}`;
  if (PUBLIC_ROUTES[route]) {
    await PUBLIC_ROUTES[route](req, res);
    return;
  }
  if (!requireAuth(req, res)) return;
  if (ROUTES[route]) {
    await ROUTES[route](req, res);
    return;
  }
  await handleItem(req, res, sub);
}

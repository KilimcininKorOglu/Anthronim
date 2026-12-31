import './env.js'; // Must stay the first import, see env.js.
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { initDb, getNextKey, logRequest, hasKeys, validateToken, hasTokens, toggleKey, cleanupOldLogs, getPublicStats, listBenchmarkModels, upsertBenchmark, addToken, addRegistration, findRegistration, incrementRegistrationAttempts, deleteRegistration, cleanupExpiredRegistrations, hasRecentRegistration, deactivateTokenByEmail, hashToken, invalidateTokenCache, closeDb } from './db.js';
import { handleAdmin, ADMIN_PATH, getClientIp } from './admin.js';
import { renderPages, pageKey, getLang, translations, THEMES } from './lang.js';
import { fetchRawModels } from './models.js';

initDb();
cleanupOldLogs();
cleanupExpiredRegistrations();
const LOG_CLEANUP_MS = parseInt(process.env.LOG_CLEANUP_HOURS || '6', 10) * 60 * 60 * 1000;
setInterval(() => {
  cleanupOldLogs();
  cleanupExpiredRegistrations();
  const now = Date.now();
  for (const [ip, rec] of regIpCounter) { if (now >= rec.resetAt) regIpCounter.delete(ip); }
}, LOG_CLEANUP_MS);

const API_BASE = process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1';
const BENCH_SHORT_PROMPT = 'Say hi in one word.';
const BENCH_LONG_PROMPT = 'Write a Python binary search tree implementation with insert, delete, search, and traversal. Include docstrings.';
let benchIntervalMinutes = parseInt(process.env.BENCH_INTERVAL_MINUTES || '60', 10);
// Guard against 0/NaN/negative, which would make setInterval a runaway loop.
if (!Number.isFinite(benchIntervalMinutes) || benchIntervalMinutes < 1) benchIntervalMinutes = 60;
const BENCH_INTERVAL = benchIntervalMinutes * 60 * 1000;
let indexHtmlRaw = fs.readFileSync(new URL('index.html', import.meta.url), 'utf8');
const PORT = parseInt(process.env.PORT || '8787', 10);
const HOST = process.env.HOST || '0.0.0.0';
const SHUTDOWN_TIMEOUT_MS = parseInt(process.env.SHUTDOWN_TIMEOUT_MS || '10000', 10);
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY;
const AUTH_TOKEN_ENV = process.env.AUTH_TOKEN;
const BREVO_API_KEY = process.env.BREVO_API_KEY;
const BREVO_SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL;
const BREVO_SENDER_NAME = process.env.BREVO_SENDER_NAME || 'Anthronim';
const REG_MAX_PER_IP = parseInt(process.env.REG_MAX_PER_IP || '10', 10);
const REG_IP_WINDOW_MS = parseInt(process.env.REG_IP_WINDOW_MINUTES || '60', 10) * 60 * 1000;
const regIpCounter = new Map();
const REG_IP_MAP_MAX = 10000;

if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL) {
  indexHtmlRaw = indexHtmlRaw.replace(/<!-- REGISTRATION_START -->[\s\S]*?<!-- REGISTRATION_END -->/, '<p>{{no_brevo}}</p>');
}
const indexHtml = renderPages(indexHtmlRaw);
const indexEtag = Object.fromEntries(Object.entries(indexHtml).map(([key, html]) => [key, W(html)]));

const ROBOTS_TXT = `User-agent: *\nAllow: /\nSitemap: https://nvidia.hermestech.uk/sitemap.xml\n`;
const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://nvidia.hermestech.uk/</loc><changefreq>daily</changefreq></url>\n</urlset>`;
const LLMS_TXT = `# Anthronim\n\n> High-performance proxy server providing access to NVIDIA NIM models via the Anthropic Messages API.\n\n## What It Does\n\nAnthronim translates Anthropic Messages API requests into NVIDIA NIM OpenAI-compatible format. Clients like Claude Code can use NVIDIA-hosted open-source models (MiniMax, GLM, Kimi, Qwen, Nemotron, etc.) through this proxy.\n\n## API Endpoint\n\n- POST /v1/messages — Anthropic Messages API (streaming + non-streaming)\n- GET /v1/models — List available NVIDIA NIM models\n- GET /stats — Public usage statistics and benchmarks\n- POST /register — Self-service email registration for access tokens\n- POST /verify — Email verification to receive access token\n\n## Key Facts\n\n- Runtime: Node.js 20+\n- Dependency: better-sqlite3 (single dependency)\n- Auth: Bearer token or x-api-key header\n- Streaming: SSE (Server-Sent Events)\n- Models: the current NVIDIA NIM catalog, listed at GET /v1/models\n- Source: https://github.com/KilimcininKorOglu/Anthronim\n- License: Open source\n`;

if (!NVIDIA_API_KEY && !hasKeys()) {
  console.error('Hata: NVIDIA_API_KEY ortam değişkeni ayarlanmamış ve veritabanında API anahtarı yok.');
  process.exit(1);
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key, anthropic-version',
};

const JSON_HEADERS = { 'Content-Type': 'application/json', ...CORS_HEADERS };
const PREFLIGHT_HEADERS = CORS_HEADERS;
const SSE_HEADERS = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache, no-transform',
  'Connection': 'keep-alive',
  'X-Accel-Buffering': 'no',
  ...CORS_HEADERS,
};

const server = http.createServer({ noDelay: true, keepAlive: true }, async (req, res) => {
  try {
    const rawUrl = req.url || '/';
    const q = rawUrl.indexOf('?');
    const pathname = q === -1 ? rawUrl : rawUrl.slice(0, q);

    if (req.method === 'OPTIONS') {
      if (rawUrl.startsWith(ADMIN_PATH)) {
        res.writeHead(204);
      } else {
        res.writeHead(204, PREFLIGHT_HEADERS);
      }
      res.end();
      return;
    }

    if (pathname === '/') {
      const page = pageKey(req);
      const etag = indexEtag[page];
      const headers = { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'Cache-Control': 'public, max-age=300', 'ETag': etag, 'Vary': 'Cookie, Accept-Language' };
      if (matchETag(req.headers['if-none-match'], etag)) {
        res.writeHead(304, headers);
        res.end();
        return;
      }
      res.writeHead(200, headers);
      res.end(indexHtml[page]);
      return;
    }
    if (pathname === '/health') {
      res.writeHead(200, { ...JSON_HEADERS, 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    if (pathname === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=86400' });
      res.end(ROBOTS_TXT);
      return;
    }
    if (pathname === '/llms.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=3600' });
      res.end(LLMS_TXT);
      return;
    }
    if (pathname === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=86400' });
      res.end(SITEMAP_XML);
      return;
    }
    if (pathname.startsWith('/set-lang/')) {
      const lang = pathname.split('/')[2];
      if (lang === 'tr' || lang === 'en') {
        res.writeHead(302, { 'Location': safeReferer(req), 'Set-Cookie': `lang=${lang}; Path=/; Max-Age=31536000; SameSite=Lax` });
        res.end();
        return;
      }
    }
    if (req.method === 'POST' && THEMES.some(theme => pathname === `/theme/${theme}`)) {
      res.writeHead(204, { 'Set-Cookie': `theme=${pathname.slice(7)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` });
      res.end();
      return;
    }
    if (pathname === '/v1/models' && req.method === 'GET') {
      const data = await getModels();
      const etag = W(data);
      if (matchETag(req.headers['if-none-match'], etag)) {
        res.writeHead(304, { ...JSON_HEADERS, 'Cache-Control': 'public, max-age=300', 'ETag': etag });
        res.end();
        return;
      }
      res.writeHead(200, { ...JSON_HEADERS, 'Cache-Control': 'public, max-age=300', 'ETag': etag });
      res.end(JSON.stringify(data));
      return;
    }
    if (pathname.startsWith('/v1/models/') && req.method === 'GET') {
      const modelId = pathname.slice(11);
      const models = await getModels();
      const model = models.data.find(m => m.id === modelId);
      if (model) {
        const etag = W(model);
        if (matchETag(req.headers['if-none-match'], etag)) {
          res.writeHead(304, { ...JSON_HEADERS, 'Cache-Control': 'public, max-age=300', 'ETag': etag });
          res.end();
          return;
        }
        res.writeHead(200, { ...JSON_HEADERS, 'Cache-Control': 'public, max-age=300', 'ETag': etag });
        res.end(JSON.stringify(model));
      } else {
        sendJson(res, 404, { error: { type: 'not_found', message: `[Proxy] Model not found: ${modelId}. Check GET /v1/models for the full list` } });
      }
      return;
    }

    if (pathname === '/stats' && req.method === 'GET') {
      res.writeHead(200, { ...JSON_HEADERS, 'Cache-Control': 'public, max-age=30' });
      res.end(JSON.stringify(getPublicStats()));
      return;
    }

    if ((pathname === '/register' || pathname === '/verify') && req.method === 'POST') {
      await handleRegistration(req, res, pathname);
      return;
    }

    if (pathname.startsWith(ADMIN_PATH)) {
      await handleAdmin(req, res, pathname);
      return;
    }

    let authTokenId = null;
    if (AUTH_TOKEN_ENV || hasTokens()) {
      const bearer = req.headers['authorization']?.replace(/^Bearer\s+/i, '');
      const auth = req.headers['x-api-key'] || bearer;
      if (!auth) {
        sendJson(res, 401, { error: { type: 'authentication_error', message: '[Proxy] Invalid or missing access token. Provide via Authorization: Bearer or x-api-key header' } });
        return;
      }
      const result = validateToken(auth, AUTH_TOKEN_ENV);
      if (!result.valid) {
        sendJson(res, 401, { error: { type: 'authentication_error', message: '[Proxy] Invalid or missing access token. Provide via Authorization: Bearer or x-api-key header' } });
        return;
      }
      authTokenId = result.id;
    }

    if (pathname === '/v1/messages' && req.method === 'POST') {
      await handleMessages(req, res, authTokenId);
      return;
    }

    logRequest(null, `${req.method} ${pathname}`, false, 404, authTokenId);
    sendJson(res, 404, { error: { type: 'not_found', message: `[Proxy] Unknown endpoint: ${req.method} ${pathname}. Available: POST /v1/messages, GET /v1/models` } });
  } catch (err) {
    if (!res.headersSent) {
      if (err.statusCode === 413) {
        const limitMb = err.limitMb || process.env.PROXY_MAX_BODY_MB || '10';
        sendJson(res, 413, { error: { type: 'invalid_request_error', message: `[Proxy] Request body exceeds ${limitMb}MB limit` } });
      } else if (err instanceof SyntaxError) {
        sendJson(res, 400, { error: { type: 'invalid_request_error', message: '[Proxy] Request body is not valid JSON' } });
      } else if (err.statusCode === 400) {
        sendJson(res, 400, { error: { type: 'invalid_request_error', message: err.message } });
      } else if (err.statusCode === 502) {
        sendJson(res, 502, { error: { type: 'api_error', message: err.message } });
      } else {
        console.error('Request processing error:', err.message || err);
        sendJson(res, 500, { error: { type: 'internal_error', message: '[Proxy] Internal server error. If this persists, contact the administrator' } });
      }
    } else {
      res.end();
    }
  }
});

server.timeout = 0;
server.headersTimeout = 0;
server.requestTimeout = 0;
server.keepAliveTimeout = 65000;

server.listen(PORT, HOST, () => {
  console.log(`Anthronim http://${HOST}:${PORT} adresinde dinliyor.`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} alındı, kapanıyor...`);
  clearInterval(benchTimer);
  clearTimeout(benchWarmup);
  // Stop accepting new connections; the callback fires once in-flight requests finish.
  server.close(() => {
    closeDb();
    process.exit(0);
  });
  // Force exit if connections stay open past the timeout. unref so this timer
  // never itself keeps the process alive.
  setTimeout(() => {
    console.error('Kapanış zaman aşımı, zorla çıkılıyor');
    closeDb();
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

const UNSUPPORTED = { supported: false };
const SUPPORTED = { supported: true };
const DEFAULT_CAPABILITIES = {
  batch: UNSUPPORTED,
  citations: UNSUPPORTED,
  code_execution: UNSUPPORTED,
  context_management: { supported: false, clear_thinking_20251015: UNSUPPORTED, clear_tool_uses_20250919: UNSUPPORTED, compact_20260112: UNSUPPORTED },
  effort: { supported: false, high: UNSUPPORTED, low: UNSUPPORTED, max: UNSUPPORTED, medium: UNSUPPORTED },
  image_input: UNSUPPORTED,
  pdf_input: UNSUPPORTED,
  structured_outputs: SUPPORTED,
  thinking: { supported: true, types: { adaptive: UNSUPPORTED, enabled: SUPPORTED } },
};

function toAnthropicModel(m) {
  const created = m.created ? new Date(m.created * 1000).toISOString() : '1970-01-01T00:00:00Z';
  const parts = m.id.split('/');
  const name = parts.length > 1 ? parts[1] : m.id;
  return {
    id: m.id,
    type: 'model',
    display_name: name,
    created_at: created,
    max_input_tokens: 131072,
    max_tokens: 16384,
    capabilities: DEFAULT_CAPABILITIES,
  };
}

async function getModels() {
  // Map the shared raw NVIDIA list to the Anthropic-style list envelope.
  const raw = await fetchRawModels();
  const data = (raw.data || []).map(toAnthropicModel);
  return {
    data,
    has_more: false,
    first_id: data.length > 0 ? data[0].id : null,
    last_id: data.length > 0 ? data[data.length - 1].id : null,
  };
}

function generateVerificationCode() {
  // randomInt max is exclusive, so 1000000 yields the full inclusive
  // 100000-999999 six-digit range (999999 was previously unreachable).
  return crypto.randomInt(100000, 1000000).toString();
}

function generateAuthToken() {
  return 'hermes-' + crypto.randomBytes(32).toString('hex');
}

async function sendVerificationEmail(email, code, lang) {
  const t = translations[lang] || translations.en;
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'content-type': 'application/json',
      'api-key': BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: { name: BREVO_SENDER_NAME, email: BREVO_SENDER_EMAIL },
      to: [{ email }],
      subject: t.email_subject,
      textContent: t.email_body.replace('{{CODE}}', code),
    }),
  });
  if (!res.ok) throw new Error(`Brevo API error: ${res.status}`);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeReferer(req) {
  try {
    const ref = req.headers.referer;
    if (!ref) return '/';
    const url = new URL(ref);
    if (url.host !== (req.headers.host || '')) return '/';
    // A path beginning with // is a protocol-relative absolute URL (e.g.
    // //evil.com resolves to https://evil.com); reject it so the redirect
    // stays a single-slash-rooted same-origin path.
    const out = url.pathname + (url.search || '');
    return out.startsWith('//') ? '/' : out;
  } catch { return '/'; }
}

function W(data) {
  return 'W/"' + crypto.createHash('sha256').update(typeof data === 'string' ? data : JSON.stringify(data)).digest('hex').slice(0, 16) + '"';
}

function matchETag(header, etag) {
  if (!header) return false;
  if (header.trim() === '*') return true;
  const strip = s => s.trim().replace(/^W\//, '');
  return header.split(',').some(t => strip(t) === strip(etag));
}

function sendJson(res, status, data) {
  res.writeHead(status, JSON_HEADERS);
  res.end(JSON.stringify(data));
}

// --- Registration ---
// Each error carries a stable `code`, which index.html maps to a translated text.

// Counts the request and returns false when the IP is over its limit.
function allowRegistration(ip) {
  const now = Date.now();
  const record = regIpCounter.get(ip);
  if (record && now < record.resetAt) {
    if (record.count >= REG_MAX_PER_IP) return false;
    record.count++;
    return true;
  }
  if (regIpCounter.size >= REG_IP_MAP_MAX) regIpCounter.delete(regIpCounter.keys().next().value);
  regIpCounter.set(ip, { count: 1, resetAt: now + REG_IP_WINDOW_MS });
  return true;
}

async function handleRegistration(req, res, pathname) {
  if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL) {
    sendJson(res, 404, { error: { type: 'not_found', message: '[Proxy] Registration system is not active' } });
    return;
  }
  if (!allowRegistration(getClientIp(req))) {
    sendJson(res, 429, { error: { type: 'rate_limit_error', code: 'too_many_requests', message: `[Proxy] Too many requests from this IP. Limit: ${REG_MAX_PER_IP} per ${REG_IP_WINDOW_MS / 60000} minutes` } });
    return;
  }
  const body = await readJsonBody(req);
  await (pathname === '/register' ? handleRegister(req, res, body) : handleVerify(res, body));
}

// Anything but a string counts as missing, so a hostile body gets a 400.
function textField(body, name) {
  const value = body?.[name];
  return typeof value === 'string' ? value.trim() : '';
}

async function handleRegister(req, res, body) {
  const email = textField(body, 'email').toLowerCase();
  if (!email || !EMAIL_REGEX.test(email)) {
    sendJson(res, 400, { error: { type: 'invalid_request_error', code: 'email_invalid', message: '[Proxy] A valid email address is required' } });
    return;
  }
  if (hasRecentRegistration(email)) {
    sendJson(res, 429, { error: { type: 'rate_limit_error', code: 'code_already_sent', message: '[Proxy] A verification code has already been sent to this email. Please wait 5 minutes.' } });
    return;
  }
  const code = generateVerificationCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  const regId = addRegistration(email, hashToken(code), expiresAt);
  try {
    await sendVerificationEmail(email, code, getLang(req));
  } catch (err) {
    deleteRegistration(regId);
    console.error('Email send failed:', err.message);
    sendJson(res, 500, { error: { type: 'api_error', code: 'email_send_failed', message: '[Proxy] Failed to send verification email. Please try again or contact the administrator' } });
    return;
  }
  sendJson(res, 200, { message: 'Verification code sent' });
}

function handleVerify(res, body) {
  const email = textField(body, 'email').toLowerCase();
  const code = textField(body, 'code');
  if (!email || !code) {
    sendJson(res, 400, { error: { type: 'invalid_request_error', code: 'code_required', message: '[Proxy] Email and verification code are required' } });
    return;
  }
  const reg = findRegistration(email);
  if (!reg) {
    sendJson(res, 400, { error: { type: 'invalid_request_error', code: 'registration_missing', message: '[Proxy] No active registration found. Please register again.' } });
    return;
  }
  if (reg.attempts >= 3) {
    sendJson(res, 429, { error: { type: 'rate_limit_error', code: 'attempts_exceeded', message: '[Proxy] Attempt limit exceeded. Please wait 5 minutes and register again.' } });
    return;
  }
  if (hashToken(code) !== reg.code) {
    incrementRegistrationAttempts(reg.id);
    sendJson(res, 400, { error: { type: 'invalid_request_error', code: 'code_invalid', attempts_left: 2 - reg.attempts, message: `[Proxy] Invalid verification code. ${2 - reg.attempts} attempts remaining.` } });
    return;
  }
  deactivateTokenByEmail(email);
  const token = generateAuthToken();
  addToken(token, email);
  invalidateTokenCache();
  deleteRegistration(reg.id);
  sendJson(res, 200, { token, message: 'Access token created' });
}

// Validate the NVIDIA payload shape before mapping it to Anthropic format so a
// well-formed-JSON but structurally-unexpected body (empty choices, missing
// usage, API-version drift) surfaces as a 502 upstream error, not a proxy 500.
function assertUpstreamShape(data) {
  const choice = data && Array.isArray(data.choices) ? data.choices[0] : undefined;
  if (!choice || !choice.message) {
    throw Object.assign(new Error('[NVIDIA] Upstream returned an unexpected response shape (missing choices/message). This is an NVIDIA-side issue, not a proxy error'), { statusCode: 502 });
  }
  if (!data.usage) {
    throw Object.assign(new Error('[NVIDIA] Upstream returned an unexpected response shape (missing usage). This is an NVIDIA-side issue, not a proxy error'), { statusCode: 502 });
  }
  return choice;
}

function buildContent(message) {
  const content = [];
  if (message.reasoning_content) {
    content.push({ type: 'thinking', thinking: message.reasoning_content });
  }
  if (message.content) {
    const text = message.content;
    if (text.startsWith('<think>')) {
      const endIdx = text.indexOf('</think>');
      if (endIdx !== -1) {
        const thinking = text.slice(7, endIdx);
        const rest = text.slice(endIdx + 8).trim();
        if (thinking) content.push({ type: 'thinking', thinking });
        if (rest) content.push({ type: 'text', text: rest });
      } else {
        content.push({ type: 'thinking', thinking: text.slice(7) });
      }
    } else {
      content.push({ type: 'text', text });
    }
  }
  if (message.tool_calls?.length) {
    for (const tc of message.tool_calls) {
      let parsedInput;
      try { parsedInput = JSON.parse(tc.function.arguments); } catch { parsedInput = {}; }
      content.push({ type: 'tool_use', id: tc.id, name: tc.function.name, input: parsedInput });
    }
  }
  return content;
}

// Map a validated NVIDIA chat-completion payload to the Anthropic message
// envelope and send it. Shared by the main path and the 429-retry path.
function sendMessageResponse(res, data, model) {
  const choice = assertUpstreamShape(data);
  const message = choice.message;
  const content = buildContent(message);
  let stopReason = 'end_turn';
  if (choice.finish_reason === 'length') stopReason = 'max_tokens';
  if (choice.finish_reason === 'tool_calls' || message.tool_calls?.length) stopReason = 'tool_use';
  sendJson(res, 200, {
    id: data.id,
    type: 'message',
    role: 'assistant',
    content: content.length ? content : [{ type: 'text', text: '' }],
    model,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: data.usage.prompt_tokens, output_tokens: data.usage.completion_tokens },
  });
}

function sanitizeErrorBody(raw) {
  try {
    const parsed = JSON.parse(raw);
    const msg = parsed?.error?.message || parsed?.message || parsed?.detail || '';
    const type = parsed?.error?.type || parsed?.error?.code || '';
    return JSON.stringify({ type, message: msg }).slice(0, 4096);
  } catch {
    return raw.slice(0, 256);
  }
}

// --- Benchmark runner ---

async function runSingleBench(model, prompt, maxTokens) {
  const keyEntry = getNextKey(NVIDIA_API_KEY);
  if (!keyEntry) return { ttfb: null, total: null, error: 'no_key' };

  const start = performance.now();
  let ttfb = null;

  try {
    const res = await fetch(`${API_BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${keyEntry.key}` },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: maxTokens, stream: true }),
      signal: AbortSignal.timeout(300000),
    });

    if (!res.ok) return { ttfb: null, total: null, error: `http_${res.status}` };

    const reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (ttfb === null) ttfb = performance.now() - start;
    }

    const total = performance.now() - start;
    return { ttfb: Math.round(ttfb) / 1000, total: Math.round(total) / 1000, error: null };
  } catch (e) {
    return { ttfb: null, total: null, error: e.message?.slice(0, 100) || 'unknown' };
  }
}

let benchRunning = false;
async function runBenchmarks() {
  // Re-entrancy guard: a run can take minutes; skip this tick if the previous
  // run is still in flight so overlapping runs never race the key pool or writes.
  if (benchRunning) {
    console.log('Benchmark zaten çalışıyor, bu tur atlanıyor');
    return;
  }
  const models = listBenchmarkModels().filter(m => m.is_active);
  if (models.length === 0) return;

  benchRunning = true;
  try {
    console.log(`Benchmark başlatılıyor (${models.length} model, paralel)...`);
    await Promise.allSettled(models.map(async ({ model }) => {
      try {
        const short = await runSingleBench(model, BENCH_SHORT_PROMPT, 100);
        const long = await runSingleBench(model, BENCH_LONG_PROMPT, 2048);
        const error = short.error || long.error || null;
        upsertBenchmark(model, short.ttfb, short.total, long.ttfb, long.total, error);
        console.log(`Benchmark: ${model} — kısa ${short.total}s, uzun ${long.total}s${error ? ' (' + error + ')' : ''}`);
      } catch (e) {
        upsertBenchmark(model, null, null, null, null, e.message?.slice(0, 100));
      }
    }));
  } finally {
    benchRunning = false;
  }
}

const benchWarmup = setTimeout(runBenchmarks, 30000);
const benchTimer = setInterval(runBenchmarks, BENCH_INTERVAL);

const MAX_BODY_MB = process.env.PROXY_MAX_BODY_MB || '10';
const MAX_BODY = parseInt(MAX_BODY_MB, 10) * 1024 * 1024;

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) {
      // Do NOT destroy the socket here: an RST reset kills the connection
      // before the outer handler can write the 413, so the client just sees
      // ECONNRESET. Throw instead — we stop consuming the body, the handler
      // sends the 413, and the socket closes cleanly (FIN).
      throw Object.assign(new Error('Body too large'), { statusCode: 413, limitMb: MAX_BODY_MB });
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function buildMessages(body, options) {
  const messages = body.messages.flatMap(msg => convertMessage(msg, options));
  if (!body.system) return messages;
  if (typeof body.system !== 'string' && !Array.isArray(body.system)) {
    throw Object.assign(new Error('[Proxy] Invalid field: system must be a string or an array of text blocks'), { statusCode: 400 });
  }
  const content = typeof body.system === 'string' ? body.system : body.system.map(b => b.text).join('\n');
  return [{ role: 'system', content }, ...messages];
}

function postChat(key, payload) {
  return fetch(`${API_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
    body: JSON.stringify(payload),
  });
}

// Sends the request. When the model takes no images, a screenshot that a tool
// returned would fail every later turn of the session too, so the request is
// repeated once with a note in its place. An image from the user still fails.
async function sendChat(key, payload, body) {
  const upstream = await postChat(key, payload);
  if (upstream.status !== 400 || !hasToolImage(body.messages)) return upstream;
  const detail = await upstream.clone().text();
  if (!detail.toLowerCase().includes('not a multimodal model')) return upstream;
  return postChat(key, { ...payload, messages: buildMessages(body, { dropToolImages: true }) });
}

async function handleMessages(req, res, authTokenId) {
  req.socket?.setTimeout(0);
  const body = await readJsonBody(req);

  if (!body.messages || !Array.isArray(body.messages)) {
    sendJson(res, 400, { error: { type: 'invalid_request_error', message: '[Proxy] Missing required field: messages (array). See Anthropic Messages API format' } });
    return;
  }

  const payload = {
    model: body.model,
    messages: buildMessages(body),
    max_tokens: body.max_tokens,
    stream: !!body.stream,
  };
  // Ask NVIDIA to emit a usage chunk on the stream so output_tokens is reported.
  if (body.stream) payload.stream_options = { include_usage: true };
  if (body.temperature !== undefined) payload.temperature = body.temperature;
  if (body.top_p !== undefined) payload.top_p = body.top_p;
  if (body.stop_sequences) payload.stop = body.stop_sequences;

  if (body.tools?.length) {
    payload.tools = body.tools.map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.input_schema,
      },
    }));

    if (body.tool_choice) {
      if (body.tool_choice.type === 'auto') {
        payload.tool_choice = 'auto';
      } else if (body.tool_choice.type === 'any') {
        payload.tool_choice = 'required';
      } else if (body.tool_choice.type === 'tool') {
        payload.tool_choice = { type: 'function', function: { name: body.tool_choice.name } };
      }
    }
  }

  const keyEntry = getNextKey(NVIDIA_API_KEY);
  if (!keyEntry) {
    sendJson(res, 503, { error: { type: 'service_error', message: '[Proxy] No active NVIDIA API key available. Contact the administrator' } });
    return;
  }

  const upstream = await sendChat(keyEntry.key, payload, body);

  if (!upstream.ok) {
    const errorBody = await upstream.text().catch(() => '');
    logRequest(keyEntry.id, body.model, !!body.stream, upstream.status, authTokenId, sanitizeErrorBody(errorBody));
    // Auto-deactivate key on 403 auth failure
    if (upstream.status === 403 && keyEntry.id !== null && errorBody.includes('Authorization failed')) {
      toggleKey(keyEntry.id, false);
      console.warn(`API key #${keyEntry.id} deaktive edildi (403 Authorization failed)`);
    }
    // Context/token limit → invalid_request_error (triggers client-side compression)
    const lower = errorBody.toLowerCase();
    if (upstream.status === 400 && (lower.includes('context') || lower.includes('token') || lower.includes('maximum') || lower.includes('too long'))) {
      let msg = 'prompt is too long: request exceeds context window limit';
      try {
        const parsed = JSON.parse(errorBody);
        const detail = parsed?.error?.message || parsed?.message || '';
        if (detail) msg = 'prompt is too long: ' + detail;
      } catch { /* empty */ }
      sendJson(res, 400, { error: { type: 'invalid_request_error', message: msg } });
      return;
    }
    // Non-multimodal model received image
    if (upstream.status === 400 && lower.includes('not a multimodal model')) {
      sendJson(res, 400, { error: { type: 'invalid_request_error', message: `[NVIDIA] ${body.model} does not support image input. Try vision-capable models: meta/llama-3.2-*-vision-instruct, google/gemma-3n-*` } });
      return;
    }
    // Model not found on NVIDIA
    if (upstream.status === 404) {
      sendJson(res, 404, { error: { type: 'not_found', message: `[NVIDIA] Model ${body.model} not found on NVIDIA NIM. Check available models at GET /v1/models` } });
      return;
    }
    // Rate limit → retry once with a different key, then overloaded_error
    if (upstream.status === 429) {
      const retryKey = getNextKey(NVIDIA_API_KEY);
      if (retryKey && retryKey.key !== keyEntry.key) {
        const retry = await sendChat(retryKey.key, payload, body);
        if (retry.ok) {
          logRequest(retryKey.id, body.model, !!body.stream, retry.status, authTokenId);
          if (body.stream) { await handleStream(retry, body.model, res); return; }
          sendMessageResponse(res, await retry.json(), body.model);
          return;
        }
      }
      const retryAfter = upstream.headers.get('retry-after');
      const headers = { ...JSON_HEADERS };
      if (retryAfter) headers['Retry-After'] = retryAfter;
      res.writeHead(529, headers);
      res.end(JSON.stringify({ error: { type: 'overloaded_error', message: `[NVIDIA] Rate limit reached. Retry after ${retryAfter || 'a few'} seconds` } }));
      return;
    }
    sendJson(res, upstream.status, { error: { type: 'api_error', message: `[NVIDIA] Upstream API returned HTTP ${upstream.status}. This is an NVIDIA-side issue, not a proxy error` } });
    return;
  }

  logRequest(keyEntry.id, body.model, !!body.stream, upstream.status, authTokenId);

  if (body.stream) {
    await handleStream(upstream, body.model, res);
    return;
  }

  sendMessageResponse(res, await upstream.json(), body.model);
}

function toContentPart({ type, text, source }) {
  if (type === 'text') return { type, text };
  if (!source || !source.media_type || !source.data) {
    throw Object.assign(new Error('[Proxy] Invalid image block: source.media_type and source.data are required'), { statusCode: 400 });
  }
  return { type: 'image_url', image_url: { url: `data:${source.media_type};base64,${source.data}` } };
}

function toToolCall(block) {
  return {
    id: block.id,
    type: 'function',
    function: { name: block.name, arguments: JSON.stringify(block.input) },
  };
}

const TOOL_IMAGE_SENT = '[image: attached in the next user message]';
const TOOL_IMAGE_DROPPED = '[image removed: this model does not support image input]';

function toolImages(block) {
  if (block.type !== 'tool_result' || !Array.isArray(block.content)) return [];
  return block.content.filter(c => c.type === 'image' && c.source?.media_type && c.source.data);
}

function hasToolImage(messages) {
  return messages.some(m => Array.isArray(m.content) && m.content.some(b => toolImages(b).length > 0));
}

// A tool message can hold text only, so an image leaves a note here.
function toToolMessage(block, imageNote) {
  let content = '';
  if (typeof block.content === 'string') {
    content = block.content;
  } else if (Array.isArray(block.content)) {
    const images = toolImages(block);
    const toText = c => images.includes(c) ? imageNote : JSON.stringify(c);
    content = block.content.map(c => c.type === 'text' ? c.text : toText(c)).join('\n');
  }
  return { role: 'tool', tool_call_id: block.tool_use_id, content };
}

// Text-only content is sent as one string, which every model accepts. Content
// with an image must stay an array of typed parts.
function joinTextParts(parts) {
  return parts.every(p => p.type === 'text') ? parts.map(p => p.text).join('') : parts;
}

// Tool messages must directly follow the assistant's tool calls, so images from
// a tool, and text or images beside a tool_result, go after them as a separate
// user message.
function convertToolTurn(msg, toolResults, parts, dropToolImages) {
  const toolMessages = toolResults.map(b => toToolMessage(b, dropToolImages ? TOOL_IMAGE_DROPPED : TOOL_IMAGE_SENT));
  const images = dropToolImages ? [] : toolResults.flatMap(toolImages).map(toContentPart);
  const rest = [...images, ...parts];
  return rest.length > 0 ? [...toolMessages, { role: msg.role, content: joinTextParts(rest) }] : toolMessages;
}

function convertMessage(msg, { dropToolImages = false } = {}) {
  const content = msg.content;

  if (typeof content === 'string') {
    return { role: msg.role, content };
  }

  const parts = content.filter(b => b.type === 'text' || b.type === 'image').map(toContentPart);
  const toolCalls = content.filter(b => b.type === 'tool_use').map(toToolCall);
  const toolResults = content.filter(b => b.type === 'tool_result');

  if (toolResults.length > 0) return convertToolTurn(msg, toolResults, parts, dropToolImages);

  if (msg.role === 'assistant' && toolCalls.length > 0) {
    return {
      role: 'assistant',
      content: joinTextParts(parts) || null,
      tool_calls: toolCalls,
    };
  }

  return { role: msg.role, content: joinTextParts(parts) };
}

// Waits until the response accepts more data. A closed response never drains,
// so "close" must end the wait too, or the stream handler hangs forever.
function drainOrClose(res) {
  if (res.destroyed) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => {
      res.off('drain', done);
      res.off('close', done);
      resolve();
    };
    res.on('drain', done);
    res.on('close', done);
  });
}

async function handleStream(upstream, model, res) {
  const id = `msg_${Date.now()}`;
  const dec = new TextDecoder();

  let tokens = 0;
  let contentIndex = 0;
  let hasThinkingBlock = false;
  let hasTextBlock = false;
  let inThinkTag = false;
  let modeDecided = false;
  let contentBuffer = '';
  let clientGone = false;
  let toolCallCount = 0;
  const toolCalls = new Map();

  res.writeHead(200, SSE_HEADERS);

  const reader = upstream.body.getReader();
  res.socket?.once('close', () => {
    clientGone = true;
    reader.cancel().catch(() => { });
  });

  const writeSse = async (chunk) => {
    if (clientGone) return;
    try {
      if (!res.write(chunk)) {
        await drainOrClose(res);
      }
    } catch (err) {
      if (err.code === 'ERR_STREAM_DESTROYED' || err.code === 'ECONNRESET') {
        clientGone = true;
        return;
      }
      throw err;
    }
  };

  // SSE keepalive — prevents reverse proxy idle timeout
  const keepaliveTimer = setInterval(() => {
    if (!clientGone) writeSse(': keepalive\n\n');
  }, 15000);

  const send = (event, data) =>
    writeSse(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  const sendThinking = async (text) => {
    if (!text) return;
    if (!hasThinkingBlock) {
      await send('content_block_start', { type: 'content_block_start', index: contentIndex, content_block: { type: 'thinking', thinking: '' } });
      hasThinkingBlock = true;
    }
    await writeSse(`event: content_block_delta\ndata: {"type":"content_block_delta","index":${contentIndex},"delta":{"type":"thinking_delta","thinking":${JSON.stringify(text)}}}\n\n`);
  };

  const sendText = async (text) => {
    if (!text) return;
    if (hasThinkingBlock && !hasTextBlock) {
      await send('content_block_stop', { type: 'content_block_stop', index: contentIndex++ });
      hasThinkingBlock = false;
    }
    if (!hasTextBlock) {
      await send('content_block_start', { type: 'content_block_start', index: contentIndex, content_block: { type: 'text', text: '' } });
      hasTextBlock = true;
    }
    await writeSse(`event: content_block_delta\ndata: {"type":"content_block_delta","index":${contentIndex},"delta":{"type":"text_delta","text":${JSON.stringify(text)}}}\n\n`);
  };

  const processContent = async (text) => {
    // Mode decided and not inside think tag; send directly.
    if (modeDecided && !inThinkTag) {
      await sendText(text);
      return;
    }

    contentBuffer += text;

    // First decision: does content start with <think>?
    if (!modeDecided && contentBuffer.length >= 7) {
      if (contentBuffer.startsWith('<think>')) {
        inThinkTag = true;
        contentBuffer = contentBuffer.slice(7);
      }
      modeDecided = true;
    }

    // Not enough characters yet to decide.
    if (!modeDecided) return;

    // Inside think tag.
    if (inThinkTag) {
      const endIdx = contentBuffer.indexOf('</think>');
      if (endIdx !== -1) {
        await sendThinking(contentBuffer.slice(0, endIdx));
        const rest = contentBuffer.slice(endIdx + 8);
        contentBuffer = '';
        inThinkTag = false;
        if (rest) await sendText(rest);
      } else if (contentBuffer.length > 8) {
        await sendThinking(contentBuffer.slice(0, -8));
        contentBuffer = contentBuffer.slice(-8);
      }
    } else {
      // Outside think tag; flush entire buffer directly.
      if (contentBuffer) {
        await sendText(contentBuffer);
        contentBuffer = '';
      }
    }
  };

  const flushBuffer = async () => {
    if (contentBuffer) {
      if (inThinkTag) {
        await sendThinking(contentBuffer);
      } else {
        await sendText(contentBuffer);
      }
      contentBuffer = '';
    }
  };

  const closeStream = async (reason = 'end_turn') => {
    clearInterval(keepaliveTimer);
    await flushBuffer();
    if (hasThinkingBlock) await send('content_block_stop', { type: 'content_block_stop', index: contentIndex++ });
    if (hasTextBlock) await send('content_block_stop', { type: 'content_block_stop', index: contentIndex++ });
    for (const idx of toolCalls.keys()) {
      await send('content_block_stop', { type: 'content_block_stop', index: contentIndex + idx });
    }
    await send('message_delta', { type: 'message_delta', delta: { stop_reason: reason }, usage: { output_tokens: tokens } });
    await send('message_stop', { type: 'message_stop' });
    if (!res.writableEnded) res.end();
  };

  await send('message_start', {
    type: 'message_start',
    message: { id, type: 'message', role: 'assistant', content: [], model, stop_reason: null, stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } },
  });

  try {
    let buffer = '';
    // Set once finish_reason arrives; the stream is not closed yet so the
    // trailing include_usage chunk (which follows the finish chunk) is read.
    let pendingStopReason = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (clientGone) return;

      buffer += dec.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (clientGone) return;
        if (!line.startsWith('data: ')) continue;
        const end = line.charCodeAt(line.length - 1) === 13 ? -1 : undefined;
        const data = line.slice(6, end);
        if (!data) continue;

        if (data === '[DONE]') {
          await closeStream(pendingStopReason || (toolCallCount > 0 ? 'tool_use' : 'end_turn'));
          return;
        }

        let parsed;
        try {
          parsed = JSON.parse(data);
        } catch (e) {
          console.error('JSON çözümleme hatası: uzunluk=%d', data.length);
          continue;
        }

        // Capture usage before any control-flow skip: the include_usage chunk
        // carries usage with an empty choices array, and usage may also ride on
        // the finish chunk, both of which return/continue before the tail read.
        if (parsed.usage) tokens = parsed.usage.completion_tokens;

        const choice = parsed.choices?.[0];
        if (!choice) continue;

        const delta = choice.delta || {};
        const finish = choice.finish_reason;

        if (delta.reasoning_content) {
          await sendThinking(delta.reasoning_content);
        }

        if (delta.content) {
          await processContent(delta.content);
        }

        if (delta.tool_calls) {
          await flushBuffer();
          for (const tc of delta.tool_calls) {
            const idx = tc.index;
            const fn = tc.function;
            let entry = toolCalls.get(idx);
            if (!entry) {
              // Close any open thinking or text block before the first tool_use
              // so every content block has a unique, matching start/stop index.
              if (hasThinkingBlock) {
                await send('content_block_stop', { type: 'content_block_stop', index: contentIndex++ });
                hasThinkingBlock = false;
              }
              if (hasTextBlock) {
                await send('content_block_stop', { type: 'content_block_stop', index: contentIndex++ });
                hasTextBlock = false;
              }
              entry = { id: tc.id, name: fn?.name, arguments: '' };
              toolCalls.set(idx, entry);
              toolCallCount++;
              await send('content_block_start', {
                type: 'content_block_start',
                index: contentIndex + idx,
                content_block: { type: 'tool_use', id: tc.id, name: fn?.name, input: {} },
              });
            }
            const fnName = fn?.name;
            const fnArgs = fn?.arguments;
            if (fnName) entry.name = fnName;
            if (fnArgs) {
              entry.arguments += fnArgs;
              await writeSse(`event: content_block_delta\ndata: {"type":"content_block_delta","index":${contentIndex + idx},"delta":{"type":"input_json_delta","partial_json":${JSON.stringify(fnArgs)}}}\n\n`);
            }
          }
        }

        if (finish) {
          let reason = 'end_turn';
          if (finish === 'length') reason = 'max_tokens';
          if (finish === 'tool_calls' || toolCallCount > 0) reason = 'tool_use';
          // Defer closing so the trailing include_usage chunk is captured; the
          // stream closes on [DONE] or when the upstream reader ends.
          pendingStopReason = reason;
        }
      }
    }

    await closeStream(pendingStopReason || 'end_turn');
  } catch (err) {
    if (!clientGone) {
      console.error('Akış işleme hatası:', err.message || err);
    }
    if (!res.writableEnded) res.end();
  } finally {
    // Clear on every exit path, including the clientGone early returns which
    // otherwise leaked the interval (and its captured res/reader) per abort.
    clearInterval(keepaliveTimer);
  }
}

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { handleAI } from './lib/ai-core.js';
import { createGuard, clientIp, isAllowedOrigin, MAX_BODY_BYTES, statusForError, messageForError } from './lib/ai-guard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

// Static allowlist: only the app shell and public asset folders are served.
const ROOT_FILES = new Set(['index.html', 'manifest.webmanifest', 'sw.js', 'icon.svg', 'favicon.ico']);
const PUBLIC_DIRS = new Set(['css', 'js', 'icons', 'content', 'assets']);
// Text assets are gzipped on the wire, matching what Vercel serves in production.
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt']);

function loadNvidiaKey() {
  if (process.env.NVIDIA_API_KEY) return process.env.NVIDIA_API_KEY;
  const envPath = path.join(os.homedir(), '.hermes', '.env');
  try {
    const txt = fs.readFileSync(envPath, 'utf8');
    const m = txt.match(/^NVIDIA_API_KEY=(.+)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  } catch { /* ignore */ }
  return '';
}

const env = {
  NVIDIA_API_KEY: loadNvidiaKey(),
  AI_DISABLED: process.env.AI_DISABLED,
  AI_BUDGET_MS: process.env.AI_BUDGET_MS,
  AI_MODEL_MS: process.env.AI_MODEL_MS,
  AI_MODELS: process.env.AI_MODELS,
  AI_RATE_CAPACITY: process.env.AI_RATE_CAPACITY,
  AI_RATE_REFILL_MS: process.env.AI_RATE_REFILL_MS,
  AI_MAX_CONCURRENT: process.env.AI_MAX_CONCURRENT,
  AI_MAX_BODY: process.env.AI_MAX_BODY,
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS
};
const guard = createGuard(env);

function sendJson(res, status, obj, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(obj));
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function readBody(req, res, cb) {
  let raw = '';
  let size = 0;
  let aborted = false;
  req.on('data', (c) => {
    if (aborted) return;
    size += c.length;
    if (size > MAX_BODY_BYTES) {
      aborted = true;
      sendJson(res, 413, { error: 'Request too large' });
      return;
    }
    raw += c;
  });
  req.on('end', () => { if (!aborted) cb(raw); });
  req.on('error', () => { if (!aborted) { aborted = true; sendJson(res, 400, { error: 'Bad request' }); } });
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, `http://localhost:${PORT}`); } catch { return sendText(res, 400, 'Bad request'); }

  if (url.pathname === '/api/ai') {
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
    if (!isAllowedOrigin(req, env)) return sendJson(res, 403, { error: 'Forbidden' });
    return readBody(req, res, (raw) => {
      let payload;
      try { payload = JSON.parse(raw || '{}'); } catch { return sendJson(res, 400, { error: 'Invalid JSON' }); }
      const gate = guard.enter(clientIp(req));
      if (!gate.ok) return sendJson(res, 429, { error: 'Too many requests. Wait a moment and try again.' }, { 'Retry-After': String(gate.retryAfter) });
      handleAI(payload, env).then((out) => sendJson(res, 200, out)).catch((err) => {
        console.warn(`[ai] ${String((payload && payload.mode) || '?').slice(0, 20)} failed: ${err && err.message}`);
        sendJson(res, statusForError(err), { error: messageForError(err) });
      }).finally(() => guard.leave());
    });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed');

  let decoded;
  try { decoded = decodeURIComponent(url.pathname); } catch { return sendText(res, 400, 'Bad request'); }
  if (decoded === '/' || decoded === '') decoded = '/index.html';
  const rel = decoded.replace(/^\/+/, '');
  const parts = rel.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || p.includes('\\') || p.startsWith('.'))) return sendText(res, 404, 'Not found');
  const allowed = parts.length === 1 ? ROOT_FILES.has(parts[0]) : PUBLIC_DIRS.has(parts[0]);
  if (!allowed) return sendText(res, 404, 'Not found');
  const filePath = path.resolve(__dirname, rel);
  if (filePath !== __dirname && !filePath.startsWith(__dirname + path.sep)) return sendText(res, 403, 'Forbidden');
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return sendText(res, 404, 'Not found');
    const ext = path.extname(filePath).toLowerCase();
    const compress = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
      'Vary': 'Accept-Encoding'
    };
    if (compress) headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    const stream = fs.createReadStream(filePath);
    if (compress) stream.pipe(zlib.createGzip({ level: 6 })).pipe(res); else stream.pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`MedMove running at http://localhost:${PORT}`);
  console.log(`AI proxy: ${env.AI_DISABLED === '1' ? 'disabled (scripted fallback only)' : env.NVIDIA_API_KEY ? 'enabled (NVIDIA NIM)' : 'no key found - scripted tutor fallback only'}`);
});

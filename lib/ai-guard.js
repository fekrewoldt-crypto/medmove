// Shared HTTP guard for the AI proxy: same-origin check, per-IP token bucket, concurrency cap, body cap.
// Used by server.mjs (local) and api/ai.js (Vercel).

export const MAX_BODY_BYTES = Number(process.env.AI_MAX_BODY || 32768);

export function clientIp(req) {
  const h = req.headers || {};
  const fwd = h['x-forwarded-for'] || h['x-real-ip'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || (req.connection && req.connection.remoteAddress) || 'unknown';
}

export function isAllowedOrigin(req, env = process.env) {
  const origin = req.headers && req.headers.origin;
  if (!origin) return true; // non-browser client (curl, tests); rate limit still applies
  const host = req.headers.host;
  try {
    if (new URL(origin).host === host) return true;
  } catch { return false; }
  const allow = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return allow.includes(origin);
}

export function createGuard(env = process.env) {
  const capacity = Math.max(1, Number(env.AI_RATE_CAPACITY || 12));
  const refillMs = Math.max(100, Number(env.AI_RATE_REFILL_MS || 6000)); // one token per 6 s = 10/min
  const maxConcurrent = Math.max(1, Number(env.AI_MAX_CONCURRENT || 2));
  const buckets = new Map();
  let inflight = 0;

  function take(ip) {
    const now = Date.now();
    let b = buckets.get(ip);
    if (!b) { b = { tokens: capacity, at: now }; buckets.set(ip, b); }
    const refill = Math.floor((now - b.at) / refillMs);
    if (refill > 0) { b.tokens = Math.min(capacity, b.tokens + refill); b.at = now; }
    if (b.tokens < 1) {
      const waitMs = refillMs - ((now - b.at) % refillMs);
      return { ok: false, retryAfter: Math.max(1, Math.ceil(waitMs / 1000)) };
    }
    b.tokens -= 1;
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (now - v.at > 600000) buckets.delete(k);
    }
    return { ok: true };
  }

  return {
    enter(ip) {
      if (inflight >= maxConcurrent) return { ok: false, retryAfter: 2 };
      const r = take(ip || 'unknown');
      if (!r.ok) return r;
      inflight += 1;
      return { ok: true };
    },
    leave() {
      inflight = Math.max(0, inflight - 1);
    }
  };
}

export function statusForError(err) {
  const s = Number(err && err.status) || 500;
  if (s === 400 || s === 413 || s === 429 || s === 503) return s;
  return 500;
}

export function messageForError(err) {
  const status = statusForError(err);
  if (status === 400) return (err && err.message) || 'Bad request';
  if (status === 503) return (err && err.message) || 'AI unavailable';
  if (status === 413) return 'Request too large';
  if (status === 429) return 'Too many requests';
  return 'AI service error';
}

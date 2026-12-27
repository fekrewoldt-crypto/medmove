import { handleAI } from '../lib/ai-core.js';
import { createGuard, clientIp, isAllowedOrigin, MAX_BODY_BYTES, statusForError, messageForError } from '../lib/ai-guard.js';

const guard = createGuard(process.env);

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!isAllowedOrigin(req, process.env)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) { res.status(413).json({ error: 'Request too large' }); return; }
    try { body = JSON.parse(body || '{}'); } catch { res.status(400).json({ error: 'Invalid JSON' }); return; }
  } else if (body && typeof body === 'object') {
    if (Buffer.byteLength(JSON.stringify(body)) > MAX_BODY_BYTES) { res.status(413).json({ error: 'Request too large' }); return; }
  } else {
    body = {};
  }
  const gate = guard.enter(clientIp(req));
  if (!gate.ok) {
    res.setHeader('Retry-After', String(gate.retryAfter));
    res.status(429).json({ error: 'Too many requests. Wait a moment and try again.' });
    return;
  }
  try {
    const out = await handleAI(body, process.env);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(out);
  } catch (err) {
    console.error(`[ai] ${String((body && body.mode) || '?').slice(0, 20)} failed: ${err && err.message}`);
    res.status(statusForError(err)).json({ error: messageForError(err) });
  } finally {
    guard.leave();
  }
}

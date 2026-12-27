// Client for the AI proxy. Fails soft: returns { ok:false, reason } so the UI can use scripted fallbacks offline.

export const CLIENT_TIMEOUT_MS = 26000;

export async function askAI(payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CLIENT_TIMEOUT_MS);
  try {
    const res = await fetch('api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.text) {
      const reason = res.status === 429 || res.status === 503 ? 'busy' : 'error';
      return { ok: false, reason, status: res.status, error: data.error || ('HTTP ' + res.status) };
    }
    return { ok: true, text: data.text, model: data.model };
  } catch (err) {
    const reason = (err && err.name === 'AbortError') ? 'timeout'
      : (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'error';
    return { ok: false, reason, error: err && err.message ? err.message : 'network error' };
  } finally {
    clearTimeout(timer);
  }
}

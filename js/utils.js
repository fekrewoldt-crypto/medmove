// Shared helpers: storage, toasts, tiny icon set, formatting.

const KEY = 'medmove.v1';

export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function getData() {
  const base = { language: 'en', cases: {}, quiz: {}, challenges: {}, heartUses: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...base, ...raw, cases: raw.cases || {}, quiz: raw.quiz || {}, challenges: raw.challenges || {} };
  } catch { return base; }
}

export function setData(patch) {
  const cur = getData();
  const next = { ...cur, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

export function recordCaseResult(caseId, report) {
  const d = getData();
  const prev = d.cases[caseId] || { best: 0, attempts: 0, last: 0 };
  const next = {
    ...d.cases,
    [caseId]: { best: Math.max(prev.best || 0, report.total), last: report.total, grade: report.grade, attempts: (prev.attempts || 0) + 1, at: Date.now() }
  };
  return setData({ cases: next }).cases[caseId];
}

export function recordQuizResult(caseId, correct, total) {
  const d = getData();
  const prev = d.quiz[caseId] || { best: 0, total };
  return setData({ quiz: { ...d.quiz, [caseId]: { best: Math.max(prev.best || 0, correct), total } } }).quiz[caseId];
}

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function formatClock(mins) {
  if (mins < 60) return mins + ' min';
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

let toastCount = 0;
export function toast(severity, title, text = '', ms) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  // Dedupe the same title within 3 seconds, and keep at most two toasts on screen.
  for (const n of Array.from(root.children)) {
    if (n.dataset.title === title && Date.now() - Number(n.dataset.at || 0) < 3000) return;
  }
  while (root.children.length >= 2) root.firstElementChild.remove();
  const node = el(`<div class="toast ${severity}" role="${severity === 'danger' ? 'alert' : 'status'}">
    <div><b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}</div>
  </div>`);
  node.dataset.title = title;
  node.dataset.at = String(Date.now());
  node.addEventListener('click', () => node.remove());
  root.appendChild(node);
  toastCount++;
  const life = ms || (severity === 'danger' ? 9000 : severity === 'warn' ? 7000 : 5000);
  setTimeout(() => node.remove(), life);
}

export function clearToasts() {
  const root = document.getElementById('toast-root');
  if (root) root.innerHTML = '';
}

// Modal focus helper: Escape closes, Tab cycles inside, focus returns on release.
export function trapFocus(panel, onClose) {
  const prev = document.activeElement;
  const sel = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  let released = false;
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const f = Array.from(panel.querySelectorAll(sel)).filter((n) => n.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey, true);
  return {
    release() {
      if (released) return;
      released = true;
      document.removeEventListener('keydown', onKey, true);
      if (prev && typeof prev.focus === 'function') { try { prev.focus(); } catch { /* ignore */ } }
    }
  };
}

export function icon(name, size = 18) {
  const paths = {
    back: '<path d="M15 18l-6-6 6-6"/>',
    arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    play: '<path d="M7 5l12 7-12 7z" fill="currentColor" stroke="none"/>',
    heart: '<path d="M12 20s-7-4.4-9.3-8.6A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 9.3 5.4C19 15.6 12 20 12 20z"/>',
    activity: '<path d="M3 12h4l2.5-7 5 14 2.5-7h4"/>',
    body: '<circle cx="12" cy="5" r="2.2"/><path d="M12 8v6m0 0l-3 6m3-6l3 6M6 11h12"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>',
    send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    spark: '<path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    steth: '<path d="M5 3v6a4 4 0 0 0 8 0V3"/><path d="M9 13v3a5 5 0 0 0 10 0v-2"/><circle cx="19" cy="11" r="2"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    bolt: '<path d="M13 2L4 14h6l-1 8 9-12h-6z"/>',
    share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    cases: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    pill: '<path d="M10.5 20.5l10-10a4.95 4.95 0 0 0-7-7l-10 10a4.95 4.95 0 0 0 7 7z"/><path d="M8.5 8.5l7 7"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
}

export function scrollTop() { window.scrollTo({ top: 0, behavior: 'instant' }); }

// Theme: "dark" (default, Clinical Cinema) or "light" (Day mode). Stored outside the v2 store so it
// never touches learning progress. index.html applies it before first paint; this keeps it in sync.
const THEME_KEY = 'medmove.theme';
export function getTheme() {
  try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
}
export function applyTheme(theme, announce = false) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  const meta = document.getElementById('themeColorMeta');
  if (meta) meta.setAttribute('content', t === 'light' ? '#eef3fb' : '#05070f');
  if (announce) window.dispatchEvent(new CustomEvent('medmove:theme', { detail: t }));
  return t;
}
export function setTheme(theme) {
  const t = applyTheme(theme, true);
  try { localStorage.setItem(THEME_KEY, t); } catch { /* private mode */ }
  return t;
}

// Moves keyboard focus to a freshly rendered element so keyboard and screen-reader users continue
// from the right place after an in-place re-render.
export function focusEl(selector, container = document) {
  const el = typeof selector === 'string' ? container.querySelector(selector) : selector;
  if (el && typeof el.focus === 'function') { try { el.focus({ preventScroll: false }); } catch { el.focus(); } }
  return el;
}

// Keeps the active state and aria-pressed in sync across a group of filter chips or tab buttons.
export function togglePressed(root, attribute, activeBtn) {
  root.querySelectorAll('[' + attribute + ']').forEach((b) => {
    const on = b === activeBtn;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

// Wires the Try again button inside a failed-load panel to the loader that should run again.
// (A same-hash link cannot work, because the router only reacts to hashchange.)
export function bindRetry(container, loader) {
  const btn = container.querySelector('#retryLoad');
  if (btn) btn.addEventListener('click', loader);
}

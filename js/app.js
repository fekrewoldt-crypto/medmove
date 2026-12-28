// Only the shell and the home page load on first paint. Every other view (and its simulation modules)
// is imported on demand, which keeps the first visit small; the service worker still caches everything
// so all routes work offline after the first load.
import { renderHome } from './views/home.js';
import { initPWA } from './ui/pwa.js';
import { getData, setData, esc, clearToasts, icon, getTheme, setTheme, applyTheme } from './utils.js';
import { migrate } from './core/store.js';

const app = document.getElementById('app');

app.innerHTML = `
  <a class="skip-link" href="#view" id="skipLink">Skip to main content</a>
  <header class="topbar">
    <a class="brand" href="#/" aria-label="MedMove home">
      <img class="brand-mark" src="icon.svg" alt="" />
      <span class="brand-name">Med<span>Move</span></span>
    </a>
    <nav class="nav" aria-label="Main">
      <a class="nav-link" href="#/" data-nav="home">Home</a>
      <a class="nav-link" href="#/labs" data-nav="labs">Labs</a>
      <a class="nav-link" href="#/lounge" data-nav="lounge">Learn</a>
      <a class="nav-link nav-wide" href="#/plan" data-nav="plan">Plan</a>
      <a class="nav-link" href="#/progress" data-nav="progress">Progress</a>
    </nav>
    <div class="top-actions">
      <button class="btn btn-ghost btn-sm install-btn" id="installBtn" hidden>Install</button>
      <button class="btn btn-ghost btn-sm theme-toggle" id="themeToggle" type="button" aria-label="Day mode" aria-pressed="false" title="Switch to day mode"></button>
      <select class="lang-select" id="langSelect" aria-label="Language for AI answers">
        <option value="en">AI: English</option>
        <option value="am">AI: አማርኛ</option>
      </select>
    </div>
  </header>
  <main class="view" id="view" tabindex="-1"></main>
  <footer class="site-foot">
    <span>MedMove · Built for the AIGEN Hackathon 2026</span>
    <span>Educational simulation only — never use for real patient care.</span>
  </footer>
  <div class="offline-pill" id="offlinePill" role="status" hidden></div>`;

const view = document.getElementById('view');
const langSelect = document.getElementById('langSelect');
langSelect.value = getData().language || 'en';

langSelect.addEventListener('change', () => {
  const value = langSelect.value === 'am' ? 'am' : 'en';
  setData({ language: value });
  window.dispatchEvent(new CustomEvent('medmove:lang', { detail: value }));
});
window.addEventListener('medmove:lang', (e) => { langSelect.value = e.detail; });

// Day mode toggle: a sun in night mode, a moon in day mode. aria-pressed reports the current state.
const themeToggle = document.getElementById('themeToggle');
function syncThemeToggle() {
  const light = document.documentElement.dataset.theme === 'light';
  themeToggle.innerHTML = icon(light ? 'moon' : 'sun', 15);
  themeToggle.setAttribute('aria-pressed', light ? 'true' : 'false');
  themeToggle.setAttribute('title', light ? 'Switch to night mode' : 'Switch to day mode');
}
themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  setTheme(next);
  syncThemeToggle();
});
applyTheme(getTheme(), false);
syncThemeToggle();

function setActiveNav(name) {
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === name;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

const SIM_MODULES = {
  resp: () => import('./sim/respiratory.js'),
  renal: () => import('./sim/renal.js')
};

async function renderLab(view, id) {
  const myHash = location.hash;
  if (id === 'heart') {
    const m = await import('./views/heart.js');
    if (location.hash !== myHash) return;
    return m.renderHeart(view);
  }
  const { getLabMeta } = await import('./data/labs.js');
  if (location.hash !== myHash) return;
  const meta = getLabMeta(id);
  if (meta && meta.status === 'available' && SIM_MODULES[id]) {
    const [sim, shell] = await Promise.all([SIM_MODULES[id](), import('./views/labShell.js')]);
    if (location.hash !== myHash) return;
    return shell.renderLabShell(view, sim.LAB);
  }
  if (meta) {
    view.innerHTML = `<div class="panel" style="max-width:640px;margin:40px auto"><h2>${esc(meta.title)} is not built yet</h2><p class="muted" style="margin:8px 0 14px">This lab is planned. It will appear in the Lab Library when it works, not as an empty page before that.</p><a class="btn btn-primary" href="#/labs">Open Lab Library</a></div>`;
    return;
  }
  view.innerHTML = '<div class="panel" style="max-width:640px;margin:40px auto"><h2>Lab not found</h2><p class="muted" style="margin:8px 0 14px">Choose a lab from the library.</p><a class="btn btn-primary" href="#/labs">Open Lab Library</a></div>';
}

const BASE_TITLE = 'MedMove — Treat the patient. See the body. Learn the why.';
const PAGE_TITLES = {
  case: 'Case briefing', room: 'Patient room', score: 'Score report', learn: 'Inside the body', heart: 'Heart Lab',
  labs: 'Lab Library', lab: 'Lab', diagnostics: 'Diagnostic Studio', osce: 'OSCE Studio', exams: 'Assessment Centre',
  plan: 'Study Planner', cases: 'Case Library', progress: 'Progress', map: 'Concept Map', ward: 'Daily Ward Round'
};
function pageTitle(first, sub) {
  if (!first || !ROUTES[first]) return BASE_TITLE;
  if (first === 'lounge') return (sub === 'lesson' ? 'Lesson' : 'Learning Lounge') + ' · MedMove';
  return (PAGE_TITLES[first] || 'MedMove') + ' · MedMove';
}
let hadRoute = false;

// Each route lazily imports its view module, then calls the matching render function.
const ROUTES = {
  case: { load: () => import('./views/intro.js'), run: (m, view, id) => m.renderIntro(view, id) },
  room: { load: () => import('./views/room.js'), run: (m, view, id) => m.renderRoom(view, id) },
  score: { load: () => import('./views/score.js'), run: (m, view, id) => m.renderScore(view, id) },
  learn: { load: () => import('./views/learn.js'), run: (m, view, id) => m.renderLearn(view, id) },
  heart: { load: () => import('./views/heart.js'), run: (m, view) => m.renderHeart(view) },
  labs: { load: () => import('./views/labs.js'), run: (m, view) => m.renderLabs(view) },
  lab: { load: null, run: (m, view, id) => renderLab(view, id) },
  lounge: {
    load: (parts) => (parts[1] === 'lesson' && parts[2] ? import('./views/lesson.js') : import('./views/lounge.js')),
    run: (m, view, id, parts) => (parts[1] === 'lesson' && parts[2] ? m.renderLesson(view, parts[2]) : m.renderLounge(view))
  },
  diagnostics: { load: () => import('./views/diagnostics.js'), run: (m, view, id) => m.renderDiagnostics(view, id) },
  osce: { load: () => import('./views/osce.js'), run: (m, view, id) => m.renderOsce(view, id) },
  exams: { load: () => import('./views/exams.js'), run: (m, view) => m.renderExams(view) },
  plan: { load: () => import('./views/plan.js'), run: (m, view, sub) => m.renderPlan(view, sub) },
  map: { load: () => import('./views/map.js'), run: (m, view) => m.renderMap(view) },
  ward: { load: () => import('./views/ward.js'), run: (m, view) => m.renderWard(view) },
  cases: { load: () => import('./views/cases.js'), run: (m, view) => m.renderCases(view) },
  progress: { load: () => import('./views/progress.js'), run: (m, view) => m.renderProgress(view) }
};

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const parts = hash.split('/').filter(Boolean);
  const hashAtRoute = location.hash;
  const isFirstPaint = !hadRoute;
  document.getElementById('modal-root').innerHTML = '';
  document.getElementById('body-root').innerHTML = '';
  clearToasts();
  // Let the current view stop timers or other work before it is replaced.
  view.dispatchEvent(new CustomEvent('medmove:leave'));
  view.innerHTML = '';
  window.scrollTo(0, 0);
  let nav = null;
  const first = parts[0] || '';
  const entry = first ? ROUTES[first] : null;
  if (!entry) nav = 'home';
  document.title = pageTitle(first, parts[1]);

  const showError = (err) => {
    view.innerHTML = `<div class="panel" style="max-width:640px;margin:40px auto"><h2>Something went wrong</h2><p class="muted" style="margin:8px 0 14px">${esc(String(err && err.message ? err.message : err))}</p><a class="btn btn-primary" href="#/">Go home</a></div>`;
  };

  try {
    let result;
    if (!entry) {
      result = renderHome(view);
    } else if (entry.load) {
      view.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading...</p></div>';
      result = entry.load(parts).then((mod) => {
        if (location.hash !== hashAtRoute) return;
        view.innerHTML = '';
        return entry.run(mod, view, parts[1], parts);
      });
    } else {
      result = entry.run(null, view, parts[1], parts);
    }
    // Async views: surface unexpected failures, ignore results that arrive after the route changed,
    // and move focus to the rendered heading once the content is actually in place.
    if (result && typeof result.catch === 'function') {
      result.then(() => { if (location.hash === hashAtRoute && !isFirstPaint) focusViewHeading(); })
        .catch((err) => { console.error(err); if (location.hash === hashAtRoute) showError(err); });
    } else if (!isFirstPaint) {
      focusViewHeading();
    }
    if (first === 'heart' || first === 'labs' || first === 'lab') nav = 'labs';
    else if (first === 'ward') nav = 'home';
    else if (first === 'lounge') nav = 'lounge';
    else if (first === 'plan' || first === 'map') nav = 'plan';
    else if (first === 'progress') nav = 'progress';
  } catch (err) {
    console.error(err);
    showError(err);
  }
  setActiveNav(nav);
}

// Moves focus to the new view's heading (or the view itself) so keyboard and screen-reader users
// start at its content, not back at the top of the page chrome. Never steals focus from a control
// the user has already reached.
function focusViewHeading() {
  const a = document.activeElement;
  if (a && a !== document.body && a !== view) return;
  const target = view.querySelector('h1') || view;
  if (!target) return;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  try { target.focus({ preventScroll: true }); } catch { target.focus(); }
}

// The second click of a double-click should never activate whatever control was re-rendered under the
// pointer by the first click (for example "End practice" -> hub -> "Home").
document.getElementById('app').addEventListener('click', (e) => {
  if (e.detail > 1) { e.preventDefault(); e.stopPropagation(); }
}, true);

window.addEventListener('hashchange', route);
if (!location.hash) location.hash = '#/';
// Import any saved v1 progress once, before the first view renders (idempotent).
migrate();
route();
hadRoute = true;

document.getElementById('skipLink').addEventListener('click', (e) => {
  e.preventDefault();
  view.focus();
});
initPWA();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

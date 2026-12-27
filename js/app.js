import { renderHome } from './views/home.js';
import { renderIntro } from './views/intro.js';
import { renderRoom } from './views/room.js';
import { renderScore } from './views/score.js';
import { renderLearn } from './views/learn.js';
import { renderHeart } from './views/heart.js';
import { renderProgress } from './views/progress.js';
import { renderLabs } from './views/labs.js';
import { renderLabShell } from './views/labShell.js';
import { renderLounge } from './views/lounge.js';
import { renderLesson } from './views/lesson.js';
import { renderDiagnostics } from './views/diagnostics.js';
import { renderOsce } from './views/osce.js';
import { renderExams } from './views/exams.js';
import { renderPlan } from './views/plan.js';
import { renderCases } from './views/cases.js';
import * as RespLab from './sim/respiratory.js';
import * as RenalLab from './sim/renal.js';
import { getLabMeta } from './data/labs.js';
import { initPWA } from './ui/pwa.js';
import { getData, setData, esc, clearToasts } from './utils.js';

const app = document.getElementById('app');

app.innerHTML = `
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
      <select class="lang-select" id="langSelect" aria-label="Language for AI answers">
        <option value="en">AI: English</option>
        <option value="am">AI: አማርኛ</option>
      </select>
    </div>
  </header>
  <main class="view" id="view"></main>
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

function setActiveNav(name) {
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));
}

const LAB_MODELS = { resp: RespLab.LAB, renal: RenalLab.LAB };

function renderLab(view, id) {
  if (id === 'heart') return renderHeart(view);
  const meta = getLabMeta(id);
  const model = LAB_MODELS[id];
  if (meta && meta.status === 'available' && model) return renderLabShell(view, model);
  if (meta) {
    view.innerHTML = `<div class="panel" style="max-width:640px;margin:40px auto"><h2>${esc(meta.title)} is not built yet</h2><p class="muted" style="margin:8px 0 14px">This lab is planned. It will appear in the Lab Library when it works, not as an empty page before that.</p><a class="btn btn-primary" href="#/labs">Open Lab Library</a></div>`;
    return;
  }
  view.innerHTML = '<div class="panel" style="max-width:640px;margin:40px auto"><h2>Lab not found</h2><p class="muted" style="margin:8px 0 14px">Choose a lab from the library.</p><a class="btn btn-primary" href="#/labs">Open Lab Library</a></div>';
}

const ROUTES = {
  case: (view, id) => renderIntro(view, id),
  room: (view, id) => renderRoom(view, id),
  score: (view, id) => renderScore(view, id),
  learn: (view, id) => renderLearn(view, id),
  heart: (view) => renderHeart(view),
  labs: (view) => renderLabs(view),
  lab: (view, id) => renderLab(view, id),
  lounge: (view, sub, parts) => (sub === 'lesson' && parts[2] ? renderLesson(view, parts[2]) : renderLounge(view)),
  diagnostics: (view, id) => renderDiagnostics(view, id),
  osce: (view, id) => renderOsce(view, id),
  exams: (view) => renderExams(view),
  plan: (view, sub) => renderPlan(view, sub),
  cases: (view) => renderCases(view),
  progress: (view) => renderProgress(view)
};

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const parts = hash.split('/').filter(Boolean);
  document.getElementById('modal-root').innerHTML = '';
  document.getElementById('body-root').innerHTML = '';
  clearToasts();
  // Let the current view stop timers or other work before it is replaced.
  view.dispatchEvent(new CustomEvent('medmove:leave'));
  view.innerHTML = '';
  window.scrollTo(0, 0);
  let nav = 'home';

  try {
    const handler = parts[0] ? ROUTES[parts[0]] : null;
    if (handler) handler(view, parts[1], parts);
    else renderHome(view);
    if (parts[0] === 'heart' || parts[0] === 'labs' || parts[0] === 'lab') nav = 'labs';
    else if (parts[0] === 'lounge') nav = 'lounge';
    else if (parts[0] === 'plan') nav = 'plan';
    else if (parts[0] === 'progress') nav = 'progress';
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="panel" style="max-width:640px;margin:40px auto"><h2>Something went wrong</h2><p class="muted" style="margin:8px 0 14px">${esc(String(err && err.message ? err.message : err))}</p><a class="btn btn-primary" href="#/">Go home</a></div>`;
  }
  setActiveNav(nav);
}

window.addEventListener('hashchange', route);
if (!location.hash) location.hash = '#/';
route();
initPWA();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

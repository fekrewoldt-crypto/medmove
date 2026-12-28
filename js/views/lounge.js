// Learning Lounge hub: lessons, visual library, glossary, reference shelf and the starter pathway.
// Content comes from content/lounge/ (cached offline by the service worker); progress from medmove.v2.
import { loadLounge, searchLounge, searchDiagrams, uniqueRefs, pathwaySteps } from '../core/lounge.js';
import { DIAGRAMS, LEVEL_LABELS, SYSTEM_NAME_TO_ID } from '../data/lounge-map.js';
import { SYSTEMS, conceptTitle } from '../core/concepts.js';
import { getStore } from '../core/store.js';
import { esc, icon, bindRetry, focusEl, togglePressed } from '../utils.js';

const TABS = [
  { id: 'lessons', label: 'Lessons' },
  { id: 'visuals', label: 'Visual library' },
  { id: 'glossary', label: 'Glossary' },
  { id: 'references', label: 'Reference shelf' },
  { id: 'pathway', label: 'Pathway' }
];

export async function renderLounge(container) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading the Learning Lounge...</p></div>';
  let data;
  try {
    data = await loadLounge();
  } catch (err) {
    if (location.hash === myHash) {
      container.innerHTML = `<div class="panel" style="max-width:640px;margin:40px auto"><h2>Could not load the Learning Lounge</h2><p class="muted" style="margin:8px 0 14px">${esc(String(err && err.message ? err.message : err))}. Check your connection, then try again. The rest of MedMove still works.</p><div class="gexp-foot"><button class="btn btn-primary" id="retryLoad" type="button">Try again</button><a class="btn btn-ghost" href="#/">Home</a></div></div>`;
      bindRetry(container, () => renderLounge(container));
    }
    return;
  }
  if (location.hash !== myHash) return;
  const store = getStore();
  const lessonProgress = store.lessons || {};
  let tab = 'lessons', q = '', system = 'all', level = 'all';
  const sysSet = new Set();
  data.lessons.forEach((l) => { const sid = SYSTEM_NAME_TO_ID[l.system]; if (sid) sysSet.add(sid); });
  data.glossary.forEach((t) => { const sid = SYSTEM_NAME_TO_ID[t.system]; if (sid) sysSet.add(sid); });
  DIAGRAMS.forEach((d) => { if (d.system) sysSet.add(d.system); });
  const sysIds = Object.keys(SYSTEMS).filter((s) => sysSet.has(s));
  const levels = Array.from(new Set(data.lessons.map((l) => l.level)));

  container.innerHTML = `
    <div class="lounge-wrap">
      <div class="intro-top">
        <a class="btn btn-ghost btn-sm" href="#/">${icon('back', 15)} Home</a>
        <span class="pill pill-violet">Learning Lounge</span>
        <span class="pill pill-good">Works offline</span>
      </div>
      <div class="hub-links" aria-label="More in Learn">
        <a class="hub-link" href="#/labs">${icon('activity', 16)} Lab Library</a>
        <a class="hub-link" href="#/map">${icon('map', 16)} Concept Map</a>
      </div>
      <div class="section-head">
        <div class="eyebrow">Understand it before you practise it</div>
        <h1 class="page-title">Learning Lounge</h1>
        <p class="muted">Structured lessons, original diagrams, a glossary and the sources behind them. Everything here is draft study material and is not clinically reviewed.</p>
      </div>

      <div class="labs-controls panel" role="search" aria-label="Search the lounge">
        <label class="labs-search">
          <span class="sr-only">Search the lounge</span>
          ${icon('search', 16)}
          <input type="search" id="loSearch" placeholder="Search lessons, terms, diagrams..." autocomplete="off" />
        </label>
        <div class="chip-row" id="loSystems" role="group" aria-label="Filter by organ system">
          <button class="chip active" data-system="all" type="button" aria-pressed="${system === 'all'}">All systems</button>
          ${sysIds.map((s) => `<button class="chip" data-system="${s}" type="button" aria-pressed="${system === s}">${esc(SYSTEMS[s].name)}</button>`).join('')}
        </div>
        <label class="labs-status">
          <span class="muted">Level</span>
          <select id="loLevel" aria-label="Filter by level">
            <option value="all">Any level</option>
            ${levels.map((l) => `<option value="${esc(l)}">${esc(LEVEL_LABELS[l] || l)}</option>`).join('')}
          </select>
        </label>
      </div>

      <div class="tabs lounge-tabs" id="loTabs" role="tablist" aria-label="Lounge sections">
        ${TABS.map((t) => `<button class="tab ${t.id === tab ? 'active' : ''}" role="tab" id="loTab-${t.id}" data-tab="${t.id}" type="button" aria-selected="${t.id === tab}" aria-controls="loBody" tabindex="${t.id === tab ? '0' : '-1'}">${esc(t.label)}</button>`).join('')}
      </div>
      <div class="lo-count muted" id="loCount" aria-live="polite"></div>
      <div id="loBody" role="tabpanel" aria-labelledby="loTab-${tab}"></div>
      <p class="lo-note muted">All lessons, diagrams and glossary entries are educational drafts written for MedMove and have not been clinically reviewed. Sources are listed per lesson and on the reference shelf. OpenStax material is referenced by link only (CC BY-NC-SA 4.0); no OpenStax text or figures are redistributed.</p>
    </div>`;

  const bodyEl = container.querySelector('#loBody');
  const countEl = container.querySelector('#loCount');
  const searchEl = container.querySelector('#loSearch');
  const levelEl = container.querySelector('#loLevel');
  const sysEl = container.querySelector('#loSystems');
  const tabsEl = container.querySelector('#loTabs');

  function lessonCard(l) {
    const sid = SYSTEM_NAME_TO_ID[l.system];
    const sys = SYSTEMS[sid] || { name: l.system, color: 'var(--blue)' };
    const p = lessonProgress[l.id] || {};
    const checks = (l.knowledgeChecks || []).length;
    return `<a class="lo-card" href="#/lounge/lesson/${esc(l.id)}">
      <div class="lo-card-head">
        <span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
        <span class="pill">${esc(LEVEL_LABELS[l.level] || l.level)}</span>
        <span class="pill">${icon('clock', 12)} ${l.estimatedMinutes} min</span>
        ${p.done ? '<span class="pill pill-good">Completed</span>' : p.started ? '<span class="pill pill-info">In progress</span>' : ''}
      </div>
      <h2 class="lo-card-title">${esc(l.title)}</h2>
      <p class="lo-card-summary">${esc(l.summary)}</p>
      <div class="lo-card-foot"><span class="muted">${checks} knowledge check${checks === 1 ? '' : 's'} · ${(l.references || []).length} source${(l.references || []).length === 1 ? '' : 's'}</span><span class="btn btn-soft btn-sm">Open lesson ${icon('arrow', 14)}</span></div>
    </a>`;
  }

  function renderLessons(res) {
    const pw = pathwaySteps(data);
    const doneCount = pw.steps.filter((s) => (lessonProgress[s.lessonId] || {}).done).length;
    countEl.textContent = `${res.lessons.length} of ${data.lessons.length} lessons`;
    bodyEl.innerHTML = `
      ${pw.pathway ? `<div class="panel lo-pathway-strip"><div><div class="eyebrow">Learning pathway</div><b>${esc(pw.pathway.title)}</b> <span class="muted">· ${doneCount} of ${pw.steps.length} lessons complete</span></div><button class="btn btn-ghost btn-sm" type="button" id="loOpenPathway">View pathway ${icon('arrow', 14)}</button></div>` : ''}
      ${res.lessons.length ? `<div class="lo-list">${res.lessons.map(lessonCard).join('')}</div>` : '<div class="panel labs-empty"><b>No lessons match that search.</b><p class="muted">Clear the search or pick another system.</p></div>'}`;
    const pwBtn = bodyEl.querySelector('#loOpenPathway');
    if (pwBtn) pwBtn.addEventListener('click', () => { tab = 'pathway'; syncTabs(); render(); });
  }

  function renderVisuals() {
    const list = searchDiagrams(DIAGRAMS, { q, system });
    countEl.textContent = `${list.length} of ${DIAGRAMS.length} diagrams`;
    bodyEl.innerHTML = list.length ? `<div class="lo-fig-grid">${list.map((d) => {
      const sys = SYSTEMS[d.system] || { name: d.system, color: 'var(--blue)' };
      return `<figure class="lo-fig" data-diagram="${esc(d.file)}">
        <img src="assets/diagrams/${esc(d.file)}" alt="${esc(d.title)}" loading="lazy" width="1100" height="650" />
        <figcaption>
          <b>${esc(d.title)}</b>
          <span class="lo-fig-cap">${esc(d.caption)}</span>
          <span class="lo-fig-meta"><span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>${(d.concepts || []).slice(0, 2).map((c) => `<span class="pill">${esc(conceptTitle(c))}</span>`).join('')}</span>
        </figcaption>
      </figure>`;
    }).join('')}</div>` : '<div class="panel labs-empty"><b>No diagrams match that search.</b><p class="muted">Clear the search or pick another system.</p></div>';
  }

  function renderGlossary(res) {
    countEl.textContent = `${res.glossary.length} of ${data.glossary.length} terms`;
    bodyEl.innerHTML = res.glossary.length ? `<dl class="lo-glossary">${res.glossary.map((t) => {
      const sid = SYSTEM_NAME_TO_ID[t.system];
      const sys = SYSTEMS[sid] || null;
      return `<div class="lo-term" data-term="${esc(t.id)}">
        <dt>${esc(t.term)} ${sys ? `<span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>` : ''}</dt>
        <dd><p class="lo-term-def">${esc(t.definition)}</p>${t.explanation ? `<p class="muted">${esc(t.explanation)}</p>` : ''}</dd>
      </div>`;
    }).join('')}</dl>` : '<div class="panel labs-empty"><b>No terms match that search.</b><p class="muted">Clear the search or pick another system.</p></div>';
  }

  function renderReferences() {
    const refs = uniqueRefs(data.lessons).filter((r) => {
      if (!q) return true;
      return [r.org, r.title, r.note, ...(r.lessons || [])].join(' ').toLowerCase().includes(q.toLowerCase());
    });
    countEl.textContent = `${refs.length} source${refs.length === 1 ? '' : 's'} behind the lessons`;
    bodyEl.innerHTML = `<div class="panel">
      <div class="panel-title">Reference shelf</div>
      <p class="muted lo-side-note">The sources used for the lessons in the lounge. Links open the official pages. Each lesson lists which of its statements a source supports.</p>
      <ul class="lo-refs lo-refs-big">${refs.map((r) => `<li>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).</a>` : `${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).`}
        ${r.note ? `<div class="muted">${esc(r.note)}</div>` : ''}<div class="muted">Used in: ${esc((r.lessons || []).join(', '))}</div></li>`).join('')}</ul>
    </div>`;
  }

  function renderPathway() {
    const pw = pathwaySteps(data);
    if (!pw.pathway) { bodyEl.innerHTML = '<div class="panel labs-empty"><b>No pathway yet.</b></div>'; countEl.textContent = ''; return; }
    const doneCount = pw.steps.filter((s) => (lessonProgress[s.lessonId] || {}).done).length;
    countEl.textContent = `${pw.steps.length} steps, ${doneCount} complete`;
    bodyEl.innerHTML = `<div class="panel">
      <div class="panel-title">${esc(pw.pathway.title)}</div>
      <p class="muted">${esc(pw.pathway.description || '')} ${pw.pathway.estimatedMinutes ? `About ${pw.pathway.estimatedMinutes} minutes in total.` : ''}</p>
      <ol class="lo-steps">${pw.steps.map((s) => {
        const p = lessonProgress[s.lessonId] || {};
        const st = p.done ? '<span class="pill pill-good">Completed</span>' : p.started ? '<span class="pill pill-info">In progress</span>' : '<span class="pill">Not started</span>';
        return `<li class="lo-step ${p.done ? 'done' : ''}">
          <div><a class="lo-step-title" href="#/lounge/lesson/${esc(s.lessonId)}">${esc(s.title || (s.lesson && s.lesson.title) || s.lessonId)}</a>
          <div class="muted">${s.lesson ? esc(s.lesson.summary) : ''}</div>
          ${(s.prerequisites || []).length ? `<div class="muted lo-step-prereq">First: ${esc(s.prerequisites.join(', '))}</div>` : ''}</div>
          ${st}
        </li>`;
      }).join('')}</ol>
    </div>`;
  }

  function render() {
    // Level only applies to lessons; system filters apply to lessons, diagrams and glossary.
    const showLevel = tab === 'lessons';
    const showSystems = tab === 'lessons' || tab === 'visuals' || tab === 'glossary';
    levelEl.parentElement.style.display = showLevel ? '' : 'none';
    sysEl.style.display = showSystems ? '' : 'none';
    if (tab === 'lessons') return renderLessons(searchLounge(data, { q, system, level }));
    if (tab === 'glossary') return renderGlossary(searchLounge(data, { q, system, level: 'all' }));
    if (tab === 'visuals') return renderVisuals();
    if (tab === 'references') return renderReferences();
    return renderPathway();
  }

  function syncTabs() {
    tabsEl.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.tab === tab;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    bodyEl.setAttribute('aria-labelledby', 'loTab-' + tab);
  }

  searchEl.addEventListener('input', () => { q = searchEl.value; render(); });
  levelEl.addEventListener('change', () => { level = levelEl.value; render(); });
  sysEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-system]');
    if (!btn) return;
    system = btn.dataset.system;
    togglePressed(sysEl, 'data-system', btn);
    render();
  });
  function selectTab(id) {
    tab = id;
    syncTabs();
    render();
  }
  tabsEl.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]');
    if (!t) return;
    selectTab(t.dataset.tab);
  });
  tabsEl.addEventListener('keydown', (e) => {
    const order = TABS.map((t) => t.id);
    const i = order.indexOf(tab);
    let next = null;
    if (e.key === 'ArrowRight') next = order[(i + 1) % order.length];
    else if (e.key === 'ArrowLeft') next = order[(i - 1 + order.length) % order.length];
    else if (e.key === 'Home') next = order[0];
    else if (e.key === 'End') next = order[order.length - 1];
    if (!next) return;
    e.preventDefault();
    selectTab(next);
    focusEl('#loTab-' + next, tabsEl);
  });
  render();
}

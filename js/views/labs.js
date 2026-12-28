// Lab Library hub: every physiology lab on one page with search and filters.
import { LABS } from '../data/labs.js';
import { SYSTEMS, conceptsForResource, conceptTitle } from '../core/concepts.js';
import { getStore } from '../core/store.js';
import { esc, icon, togglePressed } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

function labProgress(lab, store) {
  const p = store.labs[lab.id];
  if (!p) return null;
  const parts = [];
  if (lab.guidedCount) parts.push(`${(p.guided || []).length}/${lab.guidedCount} guided`);
  if (lab.challengeCount) parts.push(`${(p.challenges || []).length}/${lab.challengeCount} challenges`);
  if (Number.isFinite(p.mastery)) parts.push(`mastery ${p.mastery}`);
  return parts.length ? parts.join(' · ') : null;
}

export function renderLabs(container) {
  const store = getStore();
  const systemsPresent = Array.from(new Set(LABS.map((l) => l.system)));
  let query = '';
  let system = 'all';
  let status = 'all';

  container.innerHTML = `
    <div class="labs-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Learn', href: '#/lounge', back: true }])}
        <span class="pill pill-info">Lab Library</span>
      </div>
      <div class="section-head">
        <div>
          <div class="eyebrow">Experiment with physiology</div>
          <h1 class="page-title">Lab Library</h1>
          <p class="muted">Interactive models you can change, predict and explain. Each lab runs on your device and works offline once loaded.</p>
        </div>
      </div>

      <div class="labs-controls panel" role="search" aria-label="Search and filter labs">
        <label class="labs-search">
          <span class="sr-only">Search labs</span>
          ${icon('search', 16)}
          <input type="search" id="labSearch" placeholder="Search labs, topics, concepts..." autocomplete="off" />
        </label>
        <div class="chip-row" id="labSystems" role="group" aria-label="Filter by organ system">
          <button class="chip ${system === 'all' ? 'active' : ''}" data-system="all" type="button" aria-pressed="${system === 'all'}">All systems</button>
          ${systemsPresent.map((s) => `<button class="chip" data-system="${s}" type="button" aria-pressed="${system === s}">${esc(SYSTEMS[s].name)}</button>`).join('')}
        </div>
        <label class="labs-status">
          <span class="muted">Show</span>
          <select id="labStatus" aria-label="Filter by availability">
            <option value="all">All labs</option>
            <option value="available">Available now</option>
            <option value="planned">Planned</option>
          </select>
        </label>
      </div>

      <div class="labs-count muted" id="labCount" aria-live="polite"></div>
      <div class="lab-grid-list" id="labList"></div>
      <p class="lo-note muted">All labs are draft educational models with simplified physiology. They are not clinically reviewed and must not be used for real patient care.</p>
    </div>`;

  const listEl = container.querySelector('#labList');
  const countEl = container.querySelector('#labCount');
  const searchEl = container.querySelector('#labSearch');
  const statusEl = container.querySelector('#labStatus');
  const sysEl = container.querySelector('#labSystems');

  function render() {
    const q = query.trim().toLowerCase();
    const shown = LABS.filter((lab) => {
      if (system !== 'all' && lab.system !== system) return false;
      if (status !== 'all' && lab.status !== status) return false;
      if (!q) return true;
      const concepts = conceptsForResource(lab.resourceId).map(conceptTitle).join(' ');
      return [lab.title, lab.blurb, lab.objectives.join(' '), concepts, SYSTEMS[lab.system].name].join(' ').toLowerCase().includes(q);
    });
    countEl.textContent = `${shown.length} of ${LABS.length} labs`;
    if (!shown.length) {
      listEl.innerHTML = `<div class="panel labs-empty"><b>No labs match that search.</b><p class="muted">Clear the search or pick another system.</p></div>`;
      return;
    }
    listEl.innerHTML = shown.map((lab) => {
      const prog = lab.account !== false ? labProgress(lab, store) : null;
      const concepts = conceptsForResource(lab.resourceId);
      const avail = lab.status === 'available' && lab.href;
      return `<article class="lab-card ${avail ? '' : 'is-planned'}" style="--sys:${SYSTEMS[lab.system].color}">
        <div class="lab-card-head">
          <span class="pill" style="border-color:${SYSTEMS[lab.system].color};color:${SYSTEMS[lab.system].color}">${esc(SYSTEMS[lab.system].name)}</span>
          ${avail ? '<span class="pill pill-good">Available</span>' : '<span class="pill pill-amber">In development</span>'}
        </div>
        <h2 class="lab-card-title">${esc(lab.title)}</h2>
        <p class="lab-card-blurb">${esc(lab.blurb)}</p>
        <ul class="lab-objectives">
          ${lab.objectives.slice(0, 3).map((o) => `<li>${esc(o)}</li>`).join('')}
        </ul>
        <div class="lab-card-meta">
          <span>${icon('clock', 14)} ${lab.minutes} min</span>
          <span>${icon('chart', 14)} ${esc(lab.difficulty)}</span>
          ${lab.guidedCount ? `<span>${lab.guidedCount} guided experiments</span>` : ''}
          ${lab.challengeCount ? `<span>${lab.challengeCount} challenges</span>` : ''}
        </div>
        ${concepts.length ? `<div class="lab-concept-row">${concepts.slice(0, 5).map((c) => `<span class="pill">${esc(conceptTitle(c))}</span>`).join('')}</div>` : ''}
        <div class="lab-card-foot">
          ${avail
            ? `<a class="btn btn-primary btn-sm" href="${lab.href}">Open lab ${icon('arrow', 15)}</a>`
            : '<span class="muted" style="font-size:.8rem">Not built yet. It will appear here when it works.</span>'}
          ${prog ? `<span class="case-done">${esc(prog)}</span>` : ''}
        </div>
      </article>`;
    }).join('');
  }

  searchEl.addEventListener('input', () => { query = searchEl.value; render(); });
  statusEl.addEventListener('change', () => { status = statusEl.value; render(); });
  sysEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-system]');
    if (!btn) return;
    system = btn.dataset.system;
    togglePressed(sysEl, 'data-system', btn);
    render();
  });
  render();
}

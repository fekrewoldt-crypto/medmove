// Clinical Case Library directory (#/cases). Lists the live patient cases with their metadata,
// concepts and sources. Each card opens the existing case intro and simulation room untouched.
import { CASE_LIBRARY, caseSystems, filterCases, DIFFICULTY_LABELS } from '../data/caseLibrary.js';
import { SYSTEMS } from '../core/concepts.js';
import { getData } from '../utils.js';
import { esc, icon, togglePressed } from '../utils.js';

const DIFF_CLASS = { 1: 'pill-good', 2: 'pill-info', 3: 'pill-violet' };

export function renderCases(container) {
  let system = 'all', q = '';
  const systemsPresent = caseSystems(CASE_LIBRARY);

  container.innerHTML = `
    <div class="dx-wrap cs-wrap">
      <div class="intro-top">
        <a class="btn btn-ghost btn-sm" href="#/">${icon('back', 15)} Home</a>
        <span class="pill pill-info">Case Library</span>
        <span class="pill pill-good">Works offline</span>
      </div>
      <div class="section-head">
        <div class="eyebrow">Patient cases you can change</div>
        <h1 class="page-title">Clinical Case Library</h1>
        <p class="muted">${CASE_LIBRARY.length} live patient cases. Every case is a working simulation: ask, examine, order tests, treat, let time pass, and watch the patient answer. Draft educational content, not clinically reviewed.</p>
      </div>
      <div class="labs-controls panel" role="search" aria-label="Search and filter cases">
        <label class="labs-search">
          <span class="sr-only">Search cases</span>
          ${icon('search', 16)}
          <input type="search" id="csSearch" placeholder="Search cases, for example ketoacidosis, adrenaline or shock..." autocomplete="off" />
        </label>
        <div class="chip-row" id="csSystems" role="group" aria-label="Filter by system">
          <button class="chip active" data-system="all" type="button" aria-pressed="true">All cases (${CASE_LIBRARY.length})</button>
          ${systemsPresent.map((s) => `<button class="chip" data-system="${s}" type="button" aria-pressed="false">${esc((SYSTEMS[s] || {}).name || s)} (${CASE_LIBRARY.filter((c) => c.systems.includes(s)).length})</button>`).join('')}
        </div>
      </div>
      <div class="lo-count muted" id="csCount" aria-live="polite"></div>
      <div class="cs-list" id="csList"></div>
      <p class="lo-note muted">Only cases whose simulation works are listed here. Scores are saved in this browser. Each case is draft study material with cited background sources; none has been clinically reviewed.</p>
    </div>`;

  const listEl = container.querySelector('#csList');
  const countEl = container.querySelector('#csCount');
  const searchEl = container.querySelector('#csSearch');
  const sysEl = container.querySelector('#csSystems');

  function render() {
    const list = filterCases(CASE_LIBRARY, { system, q });
    countEl.textContent = `${list.length} of ${CASE_LIBRARY.length} cases`;
    if (!list.length) {
      listEl.innerHTML = '<div class="panel labs-empty cs-empty"><b>No cases match that search.</b><p class="muted">Clear the search or pick another system.</p></div>';
      return;
    }
    const saved = getData().cases || {};
    listEl.innerHTML = list.map((c) => {
      const b = saved[c.id];
      const status = b ? `<span class="pill pill-good">Completed · best ${b.best}/100 ${esc(b.grade || '')}</span>` : '<span class="pill">Not attempted yet</span>';
      const sysPills = c.systems.map((s) => {
        const sys = SYSTEMS[s] || { name: s, color: 'var(--blue)' };
        return `<span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>`;
      }).join('');
      return `<article class="panel cs-card" data-case="${esc(c.id)}" style="--accent:${c.accent}">
        <div class="cs-card-main">
          <div class="dx-card-head">
            ${sysPills}
            <span class="pill ${DIFF_CLASS[c.difficulty] || ''}">${esc(DIFFICULTY_LABELS[c.difficulty] || '')} · ${esc(c.difficultyLabel)}</span>
            <span class="pill">${icon('clock', 12)} ${esc(c.timeEstimate)}</span>
            ${status}
          </div>
          <div class="eyebrow">${esc(c.subtitle)}</div>
          <h2 class="cs-title">${esc(c.title)}</h2>
          <p class="muted cs-patient">${esc(c.patient.name)}, ${c.patient.age} y, ${esc(c.patient.sex.toLowerCase())} · ${esc(c.setting)} · presents with ${esc(c.patient.complaint.toLowerCase())}</p>
          <p class="cs-overview">${esc(c.overview)}</p>
          <div class="cs-cols">
            <div>
              <div class="group-label">In this case you will</div>
              <ul class="intro-list cs-objs">${c.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
            </div>
            <div>
              <div class="group-label">You will practise</div>
              <ul class="cs-skills">${c.skills.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
              <div class="group-label" style="margin-top:12px">Concepts</div>
              <div class="lab-concept-row">${c.concepts.map((k) => `<span class="pill">${esc(k.title)}</span>`).join('')}</div>
            </div>
          </div>
          <div class="cs-related">
            <span class="muted">Related:</span>
            ${c.related.map((r) => `<a class="how-link cs-rel-link" href="${esc(r.href)}">${esc(r.label)}</a>`).join('')}
          </div>
          <div class="gexp-foot cs-foot">
            <a class="btn btn-primary" href="${esc(c.href)}">${icon('play', 15)} Start case</a>
            <a class="btn btn-ghost btn-sm" href="${esc(c.decoderHref)}">${icon('book', 14)} Disease decoder</a>
          </div>
        </div>
        <details class="cs-sources">
          <summary>Sources and review status</summary>
          <p class="muted">${esc(c.review.notes)} Review status: ${esc(c.review.status)}. Background sources are listed for study; the simulation simplifies real physiology and must not guide real patient care.</p>
          <ul class="lo-refs">${c.refs.map((r) => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).</a>${r.note ? `<span class="muted"> ${esc(r.note)}</span>` : ''}</li>`).join('')}</ul>
        </details>
      </article>`;
    }).join('');
  }

  searchEl.addEventListener('input', () => { q = searchEl.value; render(); });
  sysEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-system]');
    if (!b) return;
    system = b.dataset.system;
    togglePressed(sysEl, 'data-system', b);
    render();
  });
  render();
}

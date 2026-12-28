// Concept Map: the shared 26-concept graph drawn as a mastery-coloured constellation.
// Route: #/map. Built only from the concept graph, the store and the mastery model, so it works offline
// and every colour matches the Study Planner. Circles are concepts; lines run from a prerequisite into
// the concept that builds on it. Selecting a concept shows its evidence and linked resources.
import { CONCEPTS, SYSTEMS, conceptTitle, resourcesForConcept, dependantsOf } from '../core/concepts.js';
import { getStore } from '../core/store.js';
import { masteryLevel, conceptStats, evidenceLine, LEVEL_LABELS } from '../core/mastery.js';
import { esc, icon } from '../utils.js';
import { crumbHtml, areaTabsHtml } from '../data/catalog.js';

const KIND_ORDER = ['lab', 'case', 'lesson', 'dx', 'decoder', 'osce', 'card', 'q'];
const KIND_LABEL = { lab: 'Lab', case: 'Case', lesson: 'Lesson', decoder: 'Decoder', dx: 'Diagnostic', osce: 'OSCE', card: 'Review card', q: 'Question' };
const LEVEL_CLASS = { not_started: '', in_progress: 'pill-info', practised: 'pill-good', provisional: 'pill-violet', review_due: 'pill-amber' };
const COL_TITLE = { cardio: 'Cardiovascular', resp: 'Respiratory', renal: 'Renal & fluids', endocrine: 'Endocrine', neuro: 'Neurological', heme: 'Haematology', immune: 'Immunology' };

// Short node labels so the map stays readable; the full title shows in the detail panel.
const SHORT = {
  frank_starling: 'Frank-Starling',
  preload_afterload: 'Preload & afterload',
  cardiac_output: 'Cardiac output & MAP',
  shock: 'Shock patterns',
  ecg_basics: 'ECG basics',
  pulmonary_ventilation: 'Pulmonary ventilation',
  alveolar_ventilation: 'Alveolar ventilation',
  airway_resistance: 'Airway resistance',
  lung_compliance: 'Lung compliance',
  gas_exchange: 'Alveolar gas exchange',
  oxygen_transport: 'Oxygen transport',
  acid_base_balance: 'Acid-base balance',
  glomerular_filtration: 'Glomerular filtration',
  adh_water_balance: 'ADH & water balance',
  aldosterone_sodium: 'Aldosterone & Na+/K+',
  potassium_homeostasis: 'Potassium homeostasis',
  glucose_homeostasis: 'Glucose homeostasis',
  insulin_signalling: 'Insulin & ketogenesis',
  negative_feedback: 'Hormonal feedback loops',
  action_potential: 'Action potential',
  synaptic_transmission: 'Synaptic transmission',
  reflex_arc: 'Reflex arc',
  hemoglobin_oxygen: 'Hb & O2 content',
  anemia_patterns: 'Anaemia patterns',
  hemostasis: 'Haemostasis',
  anaphylaxis: 'Anaphylaxis'
};

const COL_X0 = 90, COL_W = 164, TOP_Y = 108, ROW_H = 88, NODE_R = 19;

function wrapLabel(text, max = 16) {
  const words = String(text).split(' ');
  let lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= max) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) lines = [lines[0], lines.slice(1).join(' ').slice(0, max - 1) + '…'];
  return lines.slice(0, 2);
}

function prereqDepth() {
  const memo = {};
  const calc = (id) => {
    if (memo[id] != null) return memo[id];
    const c = CONCEPTS.find((x) => x.id === id);
    memo[id] = c && c.prereqs.length ? 1 + Math.max(...c.prereqs.map(calc)) : 0;
    return memo[id];
  };
  CONCEPTS.forEach((c) => calc(c.id));
  return memo;
}

function evidenceCount(st) {
  return st.answered + st.guided + st.challenges + st.masteryDone + st.lessons + st.cases + st.dx + st.osce + st.reviews + st.quizzes;
}

function edgePath(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const sx = a.x + ux * (NODE_R + 5), sy = a.y + uy * (NODE_R + 5);
  const tx = b.x - ux * (NODE_R + 5), ty = b.y - uy * (NODE_R + 5);
  const vy = ty - sy;
  const k = Math.max(22, Math.abs(vy) * 0.5);
  const sgn = vy >= 0 ? 1 : -1;
  return `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${sx.toFixed(1)} ${(sy + sgn * k).toFixed(1)}, ${tx.toFixed(1)} ${(ty - sgn * k).toFixed(1)}, ${tx.toFixed(1)} ${ty.toFixed(1)}`;
}

export function renderMap(container) {
  const store = getStore();
  const events = store.events || [];
  const reviews = store.reviews || {};
  const now = Date.now();
  const mastery = {};
  CONCEPTS.forEach((c) => {
    mastery[c.id] = { level: masteryLevel(c.id, events, reviews, now), stats: conceptStats(events, c.id, now) };
  });

  const sysOrder = Object.keys(SYSTEMS).filter((s) => CONCEPTS.some((c) => c.system === s));
  const depth = prereqDepth();
  const bySys = {};
  sysOrder.forEach((s) => {
    bySys[s] = CONCEPTS
      .map((c, i) => ({ c, i, d: depth[c.id] }))
      .filter((x) => x.c.system === s)
      .sort((a, b) => a.d - b.d || a.i - b.i);
  });
  const pos = {};
  sysOrder.forEach((s, si) => {
    bySys[s].forEach((item, ri) => { pos[item.c.id] = { x: COL_X0 + si * COL_W, y: TOP_Y + ri * ROW_H }; });
  });
  const rows = Math.max(...sysOrder.map((s) => bySys[s].length));
  const vbW = COL_X0 + (sysOrder.length - 1) * COL_W + 108;
  const vbH = TOP_Y + (rows - 1) * ROW_H + 70;

  const counts = { not_started: 0, in_progress: 0, practised: 0, provisional: 0, review_due: 0 };
  CONCEPTS.forEach((c) => { counts[mastery[c.id].level] += 1; });
  const touched = CONCEPTS.length - counts.not_started;

  const edgeList = [];
  CONCEPTS.forEach((c) => c.prereqs.forEach((p) => {
    if (pos[p] && pos[c.id]) edgeList.push({ from: p, to: c.id, d: edgePath(pos[p], pos[c.id]) });
  }));

  const colHeads = sysOrder.map((sid, si) => {
    const sys = SYSTEMS[sid];
    const x = COL_X0 + si * COL_W;
    const done = bySys[sid].filter((it) => mastery[it.c.id].level !== 'not_started').length;
    return `<text class="cm-col-head" x="${x}" y="34" text-anchor="middle" style="fill:${sys.color}">${esc(COL_TITLE[sid] || sys.name)}</text>
      <text class="cm-col-sub" x="${x}" y="51" text-anchor="middle">${done}/${bySys[sid].length} explored</text>`;
  }).join('');

  const edgeEls = edgeList.map((e) => `<path class="cm-edge" data-from="${esc(e.from)}" data-to="${esc(e.to)}" d="${e.d}"/>`).join('');

  const nodeEls = CONCEPTS.map((c) => {
    const p = pos[c.id];
    const m = mastery[c.id];
    const lines = wrapLabel(SHORT[c.id] || c.title);
    const n = evidenceCount(m.stats);
    const tspans = lines.map((ln, li) => `<tspan x="0" dy="${li ? 14 : 0}">${esc(ln)}</tspan>`).join('');
    return `<g class="cm-node" data-concept="${esc(c.id)}" data-level="${esc(m.level)}" data-sys="${esc(c.system)}" transform="translate(${p.x} ${p.y})" tabindex="0" role="button" aria-label="${esc(c.title)}: ${esc(LEVEL_LABELS[m.level])}">
      <circle class="cm-halo" r="27"/>
      <circle class="cm-dot" r="${NODE_R}"/>
      <text class="cm-num" text-anchor="middle" y="4">${n ? esc(n > 99 ? '99+' : String(n)) : '·'}</text>
      <text class="cm-label" text-anchor="middle" y="37">${tspans}</text>
    </g>`;
  }).join('');

  const svg = `<svg class="cm-svg" viewBox="0 0 ${vbW} ${vbH}" role="group" aria-label="Concept map: ${CONCEPTS.length} concepts across ${sysOrder.length} systems; lines show prerequisites" preserveAspectRatio="xMidYMin meet">
      <title>Concept map</title>
      <desc>Each circle is one concept, coloured by your mastery level. A line runs from a prerequisite into the concept that builds on it.</desc>
      ${colHeads}${edgeEls}${nodeEls}
    </svg>`;

  const listHtml = sysOrder.map((sid) => {
    const sys = SYSTEMS[sid];
    return `<div class="cm-lgroup">
      <div class="cm-lhead" style="color:${sys.color}">${esc(COL_TITLE[sid] || sys.name)}</div>
      ${bySys[sid].map(({ c }) => {
        const m = mastery[c.id];
        const ev = evidenceLine(m.stats);
        return `<button class="cm-lrow" type="button" data-concept="${esc(c.id)}" data-level="${esc(m.level)}" aria-pressed="false">
          <span class="cm-ldot" aria-hidden="true"></span>
          <span class="cm-ltext"><b>${esc(c.title)}</b><span>${esc(LEVEL_LABELS[m.level])}${ev ? ' · ' + esc(ev) : ''}</span></span>
          ${icon('arrow', 14)}
        </button>`;
      }).join('')}
    </div>`;
  }).join('');

  container.innerHTML = `<div class="dx-wrap cm-wrap">
    <div class="intro-top">
      ${crumbHtml([{ label: 'Study Planner', href: '#/plan', back: true }])}
      <span class="pill pill-info">Concept Map</span>
      <span class="pill pill-good">Works offline</span>
    </div>
    ${areaTabsHtml('map')}
    <div class="section-head">
      <div class="eyebrow">See how the ideas connect</div>
      <h1 class="page-title">Concept Map</h1>
      <p class="muted">All ${CONCEPTS.length} concepts across ${sysOrder.length} systems, coloured by your mastery on this device. A line runs from a prerequisite into the concept that builds on it. Tap a circle to see the evidence and open what to study next.</p>
    </div>

    <div class="cm-legend" aria-label="Mastery colours">
      <span><i class="cm-lg cm-lg-not"></i>Not started</span>
      <span><i class="cm-lg cm-lg-prog"></i>In progress</span>
      <span><i class="cm-lg cm-lg-prac"></i>Practised</span>
      <span><i class="cm-lg cm-lg-prov"></i>Provisional</span>
      <span><i class="cm-lg cm-lg-due"></i>Review due</span>
      <span class="cm-legend-count" id="cmSummary">${touched} of ${CONCEPTS.length} explored · ${counts.provisional} provisional · ${counts.practised} practised · ${counts.review_due} due</span>
    </div>

    <div class="cm-layout">
      <div class="panel cm-map-panel" id="cmMapPanel">
        <div class="cm-scroll">${svg}</div>
        <p class="muted lo-side-note cm-hint">Circles show how many pieces of evidence you have. Lines follow the prerequisite graph shared with the Study Planner.</p>
      </div>
      <div class="panel cm-list-panel" id="cmListPanel">
        <div class="panel-title">All ${CONCEPTS.length} concepts</div>
        ${listHtml}
      </div>
      <aside class="panel cm-detail" id="cmDetail" aria-live="polite"></aside>
    </div>
    <p class="lo-note muted">Every level comes from your own activity stored in this browser. Clearing site data or browser progress removes it.</p>
  </div>`;

  const detailEl = container.querySelector('#cmDetail');
  const svgEl = container.querySelector('.cm-svg');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let selected = null;

  function detailHtml(id) {
    if (!id) {
      const frontier = CONCEPTS.filter((c) => {
        const lv = mastery[c.id].level;
        if (lv === 'practised' || lv === 'provisional' || lv === 'review_due') return false;
        return c.prereqs.every((p) => ['practised', 'provisional'].includes(mastery[p].level));
      }).sort((a, b) => Number(b.core) - Number(a.core) || a.title.localeCompare(b.title)).slice(0, 6);
      return `<div class="cm-block-label">How to read the map</div>
        <p class="muted cm-detail-sum">Each circle is one concept, coloured by your mastery. A line runs from a prerequisite into the concept that builds on it. Select a node to see your evidence, what it unlocks and the best linked resource.</p>
        <div class="cm-block-label">Suggested starts</div>
        ${frontier.length ? `<div class="cm-starts">${frontier.map((c) => {
          const sys = SYSTEMS[c.system] || { color: 'var(--blue)' };
          return `<button class="cm-start" type="button" data-goto="${esc(c.id)}"><span class="cm-start-dot" style="background:${sys.color}"></span><span>${esc(c.title)}</span>${icon('arrow', 13)}</button>`;
        }).join('')}</div>` : '<p class="muted cm-detail-sum">Every concept already has activity. Open a circle to see its evidence.</p>'}
        <p class="muted lo-side-note">Only resources that are built are linked. Planned labs stay unlinked until they work.</p>`;
    }
    const c = CONCEPTS.find((x) => x.id === id);
    if (!c) return '';
    const m = mastery[id];
    const sys = SYSTEMS[c.system] || { name: c.system, color: 'var(--blue)' };
    const res = resourcesForConcept(id).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
    const pre = c.prereqs.map((p) => `<button class="chip cm-chip" type="button" data-goto="${esc(p)}">${esc(conceptTitle(p))}</button>`).join('');
    const unlocks = dependantsOf(id);
    const next = unlocks.map((p) => `<button class="chip cm-chip" type="button" data-goto="${esc(p)}">${esc(conceptTitle(p))}</button>`).join('');
    const ev = evidenceLine(m.stats);
    return `<div class="cm-detail-head">
        <span class="pill cm-sys" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
        <span class="pill ${LEVEL_CLASS[m.level]}">${esc(LEVEL_LABELS[m.level])}</span>
      </div>
      <h2 class="cm-detail-title" id="cmDetailTitle" tabindex="-1">${esc(c.title)}</h2>
      <p class="cm-detail-sum">${esc(c.summary)}</p>
      <div class="cm-block"><div class="cm-block-label">Your evidence</div>
        <p class="muted cm-ev">${esc(ev || 'No activity yet on this device. Answer questions, run a lab or finish a lesson linked to this concept.')}</p></div>
      <div class="cm-block"><div class="cm-block-label">Builds on</div>
        ${pre ? `<div class="chip-row cm-chips">${pre}</div>` : '<p class="muted cm-ev">A starting concept: nothing comes before it.</p>'}</div>
      ${unlocks.length ? `<div class="cm-block"><div class="cm-block-label">Unlocks</div><div class="chip-row cm-chips">${next}</div></div>` : ''}
      <div class="cm-block"><div class="cm-block-label">Open next</div>
        ${res.length ? `<div class="cm-res-list">${res.map((r) => `<a class="cm-res" href="${esc(r.href)}"><span class="cm-res-kind">${esc(KIND_LABEL[r.kind] || r.kind)}</span><span class="cm-res-title">${esc(r.title)}</span>${icon('arrow', 13)}</a>`).join('')}</div>` : '<p class="muted cm-ev">No linked activity is built for this concept yet. Try one it unlocks or builds on.</p>'}</div>`;
  }

  function select(id, scrollToDetail = false) {
    const c = CONCEPTS.find((x) => x.id === id);
    if (!c) return;
    selected = id;
    const rel = new Set([id, ...c.prereqs, ...dependantsOf(id)]);
    container.querySelectorAll('.cm-node').forEach((n) => {
      const cid = n.dataset.concept;
      n.classList.toggle('sel', cid === id);
      n.classList.toggle('dim', !rel.has(cid));
      if (cid === id) n.setAttribute('aria-pressed', 'true'); else n.removeAttribute('aria-pressed');
    });
    container.querySelectorAll('.cm-lrow').forEach((n) => {
      const on = n.dataset.concept === id;
      n.classList.toggle('sel', on);
      n.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    container.querySelectorAll('.cm-edge').forEach((ed) => {
      const on = ed.dataset.from === id || ed.dataset.to === id;
      ed.classList.toggle('cm-on', on);
      ed.classList.toggle('cm-dim', !on);
    });
    detailEl.innerHTML = detailHtml(id);
    if (scrollToDetail) detailEl.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  if (svgEl) {
    svgEl.addEventListener('click', (e) => {
      const node = e.target.closest('.cm-node');
      if (node) select(node.dataset.concept);
    });
    svgEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const node = e.target.closest('.cm-node');
      if (!node) return;
      e.preventDefault();
      select(node.dataset.concept);
    });
  }
  container.querySelector('#cmListPanel').addEventListener('click', (e) => {
    const row = e.target.closest('.cm-lrow');
    if (row) select(row.dataset.concept, true);
  });
  detailEl.addEventListener('click', (e) => {
    const go = e.target.closest('[data-goto]');
    if (go) select(go.dataset.goto);
  });

  detailEl.innerHTML = detailHtml(null);
}

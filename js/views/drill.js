// Skill Drill view (#/drill): order-the-steps trainer over eight emergency procedures. The learner taps
// the next step among shuffled step tiles and wait-no-more distractors; every tap is explained, a wrong
// tap costs points, and the result shows the right order and the traps to avoid. Each procedure also has
// a read-only Review steps panel, the hub filters by mastery, and an in-progress run is saved locally.
import { SYSTEMS } from '../core/concepts.js';
import { getStore, updateStore, logEvent, getRuns, saveRun, clearRun } from '../core/store.js';
import {
  DRILL_WRONG_COST, drillPool, newDrillState, tapTile, drillScore, drillLabel, drillRecord, drillSeed,
  drillMistakes, cleanDrillRun
} from '../core/drill.js';
import { DRILLS } from '../data/drill.js';
import { esc, icon } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

const TONE_PILL = { good: 'pill-good', warn: 'pill-warn', bad: 'pill-danger' };

function sysOf(id) { return SYSTEMS[id] || { id, name: id, color: 'var(--blue)' }; }

function masteryOf(best) {
  if (best == null) return null;
  if (best >= 90) return { id: 'clean', label: 'Clean pass' };
  if (best >= 70) return { id: 'passed', label: 'Passed' };
  return { id: 'needs_work', label: 'Needs work' };
}

export function renderDrill(container) {
  let phase = 'hub';           // hub | play | result | review
  let drill = null;
  let pool = [];
  let state = newDrillState();
  let feedback = null;         // { cls, head, sub, why }
  let result = null;           // { score, stars, wrongTaps, label, seconds }
  let startedAt = 0;
  let runNo = 1;
  let filter = 'all';          // all | pass | clean
  let reviewDrill = null;
  let saved = null;
  let seq = 0;

  function readSaved() {
    const raw = getRuns(getStore()).drill;
    return raw ? cleanDrillRun(raw, DRILLS) : null;
  }
  saved = readSaved();

  container.innerHTML = `<div class="dx-wrap sd-wrap">
    <div class="intro-top">
      ${crumbHtml([{ label: 'Practise', href: '#/practice', back: true }])}
      <span class="pill pill-info">Skill Drill</span>
      <span class="pill pill-good">Works offline</span>
    </div>
    <div class="section-head">
      <div class="eyebrow">Order the steps</div>
      <h1 class="page-title">Skill Drill</h1>
      <p class="muted">Eight core emergency procedures, each cut into the steps you would take. Tap the steps in the right order. Touch a trap and it is eliminated with the reason it is wrong; touch a step too early and it costs you. Score out of 100, best score kept, works offline.</p>
    </div>
    <div id="sdStage"></div>
    <p class="lo-note muted">Draft teaching content aligned with the cited guidance on each drill and not clinically reviewed. Every procedure is a simplified ordering for practice; local protocols and senior help come first in real care.</p>
  </div>`;

  const stageEl = container.querySelector('#sdStage');

  function pipsHtml() {
    const n = drill.steps.length;
    let h = '';
    for (let i = 0; i < n; i++) h += `<span class="wd-pip ${i < state.placed ? 'ok' : (i === state.placed ? 'now' : 'todo')}"></span>`;
    return `<div class="wd-pips" role="img" aria-label="${state.placed} of ${n} steps placed">${h}</div>`;
  }

  function filterCounts(rec) {
    const pass = DRILLS.filter((d) => rec.best[d.id] == null || rec.best[d.id] < 70).length;
    const clean = DRILLS.filter((d) => rec.best[d.id] != null && rec.best[d.id] >= 90).length;
    return { all: DRILLS.length, pass, clean };
  }

  function resumeHtml() {
    if (!saved) return '';
    const d = DRILLS.find((x) => x.id === saved.drillId);
    if (!d) return '';
    const placed = Math.min(d.steps.length, saved.state.placed);
    const where = placed >= d.steps.length ? 'All steps placed. See your result.' : `Step ${placed + 1} of ${d.steps.length}`;
    return `<div class="panel sd-resume" role="status">
      <div class="sd-resume-text">
        <div class="eyebrow">In progress</div>
        <b>${esc(d.title)}</b>
        <span class="muted wd-small">${where} · score so far ${Math.max(0, 100 - saved.state.wrongTaps * DRILL_WRONG_COST)}</span>
      </div>
      <div class="wd-actions">
        <button class="btn btn-primary btn-sm" id="sdResume" type="button">Continue drill ${icon('arrow', 14)}</button>
        <button class="btn btn-ghost btn-sm" id="sdDismiss" type="button">Discard</button>
      </div>
    </div>`;
  }

  function hubHtml() {
    const rec = drillRecord(getStore());
    const doneCount = DRILLS.filter((d) => rec.done[d.id]).length;
    const counts = filterCounts(rec);
    const cleanCount = counts.clean;
    const list = DRILLS.filter((d) => {
      const best = rec.best[d.id];
      if (filter === 'pass') return best == null || best < 70;
      if (filter === 'clean') return best != null && best >= 90;
      return true;
    });
    const cards = list.map((d) => {
      const sys = sysOf(d.system);
      const best = rec.best[d.id];
      const m = masteryOf(best);
      return `<article class="panel sd-card" data-drill="${esc(d.id)}">
        <div class="sd-card-head">
          <span class="pill wd-sys" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
          <span class="sd-card-tags">
            ${m ? `<span class="sd-mastery sd-mastery--${m.id}">${m.label}</span>` : ''}
            <span class="sd-best${best != null ? ' has' : ''}">${best != null ? `Best ${best}/100` : 'Not tried'}</span>
          </span>
        </div>
        <h3 class="sd-title">${esc(d.title)}</h3>
        <p class="muted">${esc(d.blurb)}</p>
        <div class="sd-card-foot">
          <span class="muted wd-small">${d.steps.length} steps · ${d.distractors.length} traps${rec.done[d.id] ? ` · tried ${rec.done[d.id]}×` : ''}</span>
          <span class="sd-card-actions">
            <button class="btn btn-ghost btn-sm sd-look" type="button" data-drill="${esc(d.id)}">Review steps</button>
            <button class="btn btn-primary btn-sm sd-start" type="button" data-drill="${esc(d.id)}">${best != null ? 'Try again' : 'Start drill'} ${icon('arrow', 14)}</button>
          </span>
        </div>
      </article>`;
    }).join('');
    const chips = [
      ['all', 'All', counts.all],
      ['pass', 'To pass', counts.pass],
      ['clean', 'Clean', counts.clean]
    ].map(([id, label, n]) => `<button class="sd-chip${filter === id ? ' active' : ''}" type="button" data-filter="${id}" aria-pressed="${filter === id ? 'true' : 'false'}">${label} <span>${n}</span></button>`).join('');
    const empty = list.length ? '' : `<div class="panel sd-empty-filter"><b>No procedures in this filter yet.</b><p class="muted">Try a drill and it will show up here once it has a score.</p></div>`;
    return `<div class="sd-hub">
      <div class="panel sd-summary">
        <h2 class="wd-title" id="sdHubTitle" tabindex="-1">Pick a procedure</h2>
        <p class="muted">${doneCount} of ${DRILLS.length} practised · ${cleanCount} clean pass${cleanCount === 1 ? '' : 'es'}. A clean run scores 100; every wrong tap costs ${DRILL_WRONG_COST} points; 70 passes. Missed steps and traps are explained at the end.</p>
        <div class="sd-filter" role="group" aria-label="Filter procedures by mastery">${chips}</div>
      </div>
      ${resumeHtml()}
      ${empty}
      <div class="sd-grid">${cards}</div>
    </div>`;
  }

  function reviewHtml() {
    const d = reviewDrill || DRILLS[0];
    const sys = sysOf(d.system);
    const steps = d.steps.map((s, i) => `<li><span class="sd-num">${i + 1}</span><div><b>${esc(s.text)}</b>${s.why ? `<span class="sd-step-why">${esc(s.why)}</span>` : ''}</div></li>`).join('');
    const traps = d.distractors.map((t) => `<li><b>${esc(t.text)}</b><span class="sd-step-why">${esc(t.why)}</span></li>`).join('');
    const refs = (d.refs || []).map((r) => `<li><b>${esc(r.org)}</b> · ${esc(r.title)} (${esc(r.year)})</li>`).join('');
    return `<div class="panel sd-ref-panel" data-drill="${esc(d.id)}">
      <div class="eyebrow" style="color:${sys.color}">${esc(sys.name)} · Study first</div>
      <h2 class="wd-title" id="sdRefTitle" tabindex="-1">${esc(d.title)}</h2>
      <p class="muted">${esc(d.blurb)} Read the order and the reason behind each move, then try the drill without looking.</p>
      <div class="panel-title">The steps in order</div>
      <ol class="sd-ref-list">${steps}</ol>
      <div class="panel-title" style="margin-top:16px">Traps to avoid</div>
      <ul class="sd-ref-traps">${traps}</ul>
      ${refs ? `<div class="panel-title" style="margin-top:16px">Source</div><ul class="sd-src">${refs}</ul>` : ''}
      <div class="wd-actions">
        <button class="btn btn-primary sd-start" id="sdStartReview" type="button" data-drill="${esc(d.id)}">Start drill ${icon('arrow', 15)}</button>
        <button class="btn btn-ghost" id="sdBackHub" type="button">All drills</button>
      </div>
    </div>`;
  }

  function orderHtml() {
    let h = '';
    for (let i = 0; i < state.placed; i++) {
      const s = drill.steps[i];
      h += `<li class="sd-step-item"><span class="sd-num">${i + 1}</span><div><b>${esc(s.text)}</b>${s.why ? `<span class="sd-step-why">${esc(s.why)}</span>` : ''}</div></li>`;
    }
    return h ? `<ol class="sd-order-list">${h}</ol>` : '<p class="muted sd-empty">No steps placed yet. What is the very first thing you would do?</p>';
  }

  function tilesHtml() {
    const done = state.placed >= drill.steps.length;
    const parts = [];
    let n = 0;
    for (const t of pool) {
      if (t.kind === 'step' && t.index < state.placed) continue;
      if (t.kind === 'distractor' && state.eliminated.includes(t.key)) {
        const why = drill.distractors[t.index].why || '';
        parts.push(`<button class="sd-tile eliminated" type="button" data-key="${esc(t.key)}" disabled>
          <span class="sd-tile-text">${esc(t.text)}</span><span class="sd-why">${esc(why)}</span></button>`);
        continue;
      }
      n += 1;
      const badge = n <= 10 ? `<span class="sd-key" aria-hidden="true">${n === 10 ? 0 : n}</span>` : '';
      const tried = t.kind === 'step' && state.wrongKeys.includes(t.key) ? ' tried' : '';
      parts.push(`<button class="sd-tile${tried}" type="button" data-key="${esc(t.key)}"${done ? ' disabled' : ''}>
        ${badge}<span class="sd-tile-text">${esc(t.text)}</span></button>`);
    }
    return parts.join('');
  }

  function playHtml() {
    const done = state.placed >= drill.steps.length;
    const sc = drillScore(drill, state);
    const sys = sysOf(drill.system);
    const fb = feedback ? `<div class="wd-feedback ${feedback.cls}">
        <div class="wd-fb-head">${feedback.head}<span class="wd-fb-sub">${esc(feedback.sub)}</span></div>
        ${feedback.why ? `<p>${esc(feedback.why)}</p>` : ''}
      </div>` : '';
    return `<div class="sd-play" data-drill="${esc(drill.id)}">
      <div class="wd-play-head">
        <span class="wd-step">Step ${Math.min(state.placed + 1, drill.steps.length)} of ${drill.steps.length}</span>
        <span class="ns-head-right">
          ${pipsHtml()}
          <button class="btn btn-ghost btn-sm ns-leave" id="sdLeave" type="button">Save &amp; exit</button>
        </span>
      </div>
      <div class="ns-bar">
        <div>
          <div class="eyebrow" style="color:${sys.color}">${esc(sys.name)} · ${drill.steps.length} steps</div>
          <h2 class="wd-title" id="sdTitle" tabindex="-1">${esc(drill.title)}</h2>
        </div>
        <div class="ns-bar-stats">
          <span class="sd-score">Score if you finish now: <b>${sc.score}</b></span>
          <span class="sd-misses">Wrong taps: <b>${state.wrongTaps}</b></span>
        </div>
      </div>
      <div id="sdFeedback" tabindex="-1" role="status" aria-live="polite">${fb}</div>
      <div class="sd-cols">
        <div class="panel sd-order">
          <div class="panel-title">Your order</div>
          ${orderHtml()}
        </div>
        <div class="panel sd-pool">
          <div class="panel-title">${done ? 'All steps placed' : 'Tap the next step'}</div>
          <div class="sd-tiles">${tilesHtml()}</div>
          ${done ? `<div class="wd-actions"><button class="btn btn-primary" id="sdFinish" type="button">See result ${icon('arrow', 15)}</button></div>` : ''}
        </div>
      </div>
    </div>`;
  }

  function starsHtml(stars) {
    let h = '';
    for (let i = 0; i < 3; i++) h += `<span class="sd-star${i < stars ? ' on' : ''}" aria-hidden="true">★</span>`;
    return `<div class="sd-stars" role="img" aria-label="${stars} of 3 stars">${h}</div>`;
  }

  function resultHtml() {
    const lab = result.label;
    const rec = drillRecord(getStore());
    const best = rec.best[drill.id] != null ? rec.best[drill.id] : result.score;
    const idx = DRILLS.findIndex((d) => d.id === drill.id);
    const next = idx >= 0 && idx + 1 < DRILLS.length ? DRILLS[idx + 1] : null;
    const mis = drillMistakes(drill, state);
    const blurb = result.score >= 90 ? 'Clean run. Every step first try.'
      : result.score >= 70 ? 'Passed. Read the step you missed and run it again for a clean score.'
      : 'Read the right order below, then run the drill again.';
    const order = drill.steps.map((s, i) => `<li><b>${esc(s.text)}</b><span class="sd-step-why">${esc(s.why)}</span>${mis.early.includes(i) ? '<span class="sd-hit-pill">You tried this early</span>' : ''}</li>`).join('');
    const traps = drill.distractors.map((d, i) => `<li${mis.traps.includes(i) ? ' class="hit"' : ''}><b>${esc(d.text)}</b><span class="sd-step-why">${esc(d.why)}</span>${mis.traps.includes(i) ? '<span class="sd-hit-pill">You tapped this</span>' : ''}</li>`).join('');
    const mistakes = mis.traps.length + mis.early.length
      ? `<p class="sd-mistakes">Traps hit: <b>${mis.traps.length}</b> of ${drill.distractors.length} · early steps tried: <b>${mis.early.length}</b>. They are marked below.</p>` : '';
    return `<div class="panel wd-result tone-${lab.tone}">
        <div class="wd-result-head">
          <div>
            <span class="pill ${TONE_PILL[lab.tone]}">${esc(lab.label)}</span>
            <h2 class="wd-title" id="sdResTitle" tabindex="-1">${esc(drill.title)}: ${result.score}/100</h2>
            <p class="muted">${esc(blurb)}</p>
            ${starsHtml(result.stars)}
          </div>
        </div>
        <div class="wd-stats">
          <div><span>Score</span><b>${result.score}/100</b></div>
          <div><span>Wrong taps</span><b>${result.wrongTaps}</b></div>
          <div><span>Steps</span><b>${drill.steps.length}</b></div>
          <div><span>Best</span><b>${best}/100</b></div>
        </div>
        <div class="wd-actions">
          ${next ? `<button class="btn btn-primary" id="sdNext" type="button" data-drill="${esc(next.id)}">Next: ${esc(next.title)} ${icon('arrow', 15)}</button>` : ''}
          <button class="btn ${next ? 'btn-ghost' : 'btn-primary'}" id="sdAgain" type="button">Try again</button>
          <button class="btn btn-ghost" id="sdHub" type="button">All drills</button>
        </div>
      </div>
      <div class="panel sd-review">
        <div class="panel-title">The right order</div>
        ${mistakes}
        <ol class="sd-review-list">${order}</ol>
        <div class="panel-title" style="margin-top:16px">Traps to avoid</div>
        <ul class="sd-traps">${traps}</ul>
      </div>
      <div class="pr-next" aria-label="Practise next">
        <span class="pr-next-label">Practise next</span>
        <a class="hub-link" href="#/shift">${icon('moon', 15)} Night Shift</a>
        <a class="hub-link" href="#/dose">${icon('pill', 15)} Dose Doctor</a>
        <a class="hub-link" href="#/practice">${icon('bolt', 15)} Practise hub</a>
      </div>`;
  }

  function persist() {
    if (phase !== 'play' || !drill) return;
    saveRun('drill', {
      v: 1, drillId: drill.id, title: drill.title, run: runNo, startedAt,
      state: { placed: state.placed, wrongKeys: state.wrongKeys.slice(), eliminated: state.eliminated.slice(), wrongTaps: state.wrongTaps }
    });
  }

  function paint(focusSel) {
    const my = ++seq;
    stageEl.innerHTML = phase === 'hub' ? hubHtml() : phase === 'play' ? playHtml() : phase === 'result' ? resultHtml() : reviewHtml();
    if (my !== seq) return;
    persist();
    if (focusSel) {
      const el = stageEl.querySelector(focusSel);
      if (el) { try { el.focus({ preventScroll: false }); } catch { el.focus(); } }
    }
  }

  function startDrill(id) {
    const d = DRILLS.find((x) => x.id === id);
    if (!d) return;
    drill = d;
    const run = (drillRecord(getStore()).done[id] || 0) + 1;
    runNo = run;
    pool = drillPool(drill, drillSeed(id, run));
    state = newDrillState();
    feedback = null;
    result = null;
    saved = null;
    startedAt = Date.now();
    phase = 'play';
    paint('#sdTitle');
  }

  function resumeDrill() {
    if (!saved) return;
    const d = DRILLS.find((x) => x.id === saved.drillId);
    if (!d) { saved = null; return; }
    drill = d;
    runNo = saved.run;
    pool = drillPool(drill, drillSeed(drill.id, runNo));
    state = { placed: saved.state.placed, wrongKeys: saved.state.wrongKeys.slice(), eliminated: saved.state.eliminated.slice(), wrongTaps: saved.state.wrongTaps };
    feedback = null;
    result = null;
    startedAt = saved.startedAt || Date.now();
    phase = 'play';
    paint(state.placed >= drill.steps.length ? '#sdFinish' : '#sdTitle');
  }

  function finish() {
    const sc = drillScore(drill, state);
    result = { score: sc.score, stars: sc.stars, wrongTaps: sc.wrongTaps, label: drillLabel(sc.score), seconds: Math.max(0, Math.round((Date.now() - startedAt) / 1000)) };
    updateStore((s) => {
      const prev = drillRecord(s);
      const best = { ...prev.best };
      best[drill.id] = Math.max(best[drill.id] != null ? best[drill.id] : 0, sc.score);
      const done = { ...prev.done };
      done[drill.id] = (done[drill.id] || 0) + 1;
      s.drill = { best, done };
    });
    logEvent({
      type: 'quiz_completed', objectId: `drill:${drill.id}`, concepts: drill.concepts || [],
      meta: { mode: 'drill', drill: drill.id, score: sc.score, wrongTaps: sc.wrongTaps, steps: drill.steps.length, seconds: result.seconds }
    });
    clearRun('drill');
    saved = null;
    phase = 'result';
    paint('#sdResTitle');
  }

  function onKey(e) {
    if (phase !== 'play' || !drill) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const k = String(e.key || '');
    if (!/^[0-9]$/.test(k)) return;
    const n = k === '0' ? 10 : Number(k);
    const tiles = Array.from(stageEl.querySelectorAll('.sd-tile:not(.eliminated):not([disabled])'));
    if (n < 1 || n > tiles.length) return;
    e.preventDefault();
    tiles[n - 1].click();
  }
  window.addEventListener('keydown', onKey);
  container.addEventListener('medmove:leave', () => window.removeEventListener('keydown', onKey), { once: true });

  stageEl.addEventListener('click', (e) => {
    const chip = e.target.closest('.sd-chip');
    if (chip && phase === 'hub') {
      const next = chip.dataset.filter;
      if (next === 'all' || next === 'pass' || next === 'clean') {
        filter = next;
        paint();
        const again = stageEl.querySelector(`.sd-chip[data-filter="${filter}"]`);
        if (again) again.focus();
      }
      return;
    }
    const look = e.target.closest('.sd-look');
    if (look) {
      const d = DRILLS.find((x) => x.id === look.dataset.drill);
      if (d) { reviewDrill = d; phase = 'review'; paint('#sdRefTitle'); }
      return;
    }
    if (e.target.closest('#sdResume')) { resumeDrill(); return; }
    if (e.target.closest('#sdDismiss')) { clearRun('drill'); saved = null; paint('#sdHubTitle'); return; }
    if (e.target.closest('#sdBackHub')) { saved = readSaved(); phase = 'hub'; paint('#sdHubTitle'); return; }
    if (e.target.closest('#sdLeave')) { saved = readSaved(); phase = 'hub'; paint('#sdHubTitle'); return; }
    const start = e.target.closest('.sd-start, #sdNext');
    if (start) { startDrill(start.dataset.drill); return; }
    const tile = e.target.closest('.sd-tile');
    if (tile && !tile.disabled && phase === 'play' && drill) {
      const res = tapTile(drill, state, tile.dataset.key);
      if (res.result === 'ignore') return;
      state = res.state;
      if (res.result === 'ok') {
        feedback = { cls: 'good', head: `${icon('check', 16)} Step ${state.placed} locked in`, sub: 'That is the next thing to do.', why: res.why };
      } else if (res.result === 'done') {
        feedback = { cls: 'good', head: `${icon('check', 16)} Procedure complete`, sub: `All ${drill.steps.length} steps in the right order. See your score.`, why: res.why };
      } else if (res.kind === 'distractor') {
        feedback = { cls: 'bad', head: `${icon('close', 16)} Not that one`, sub: 'Eliminated: it is not part of this procedure.', why: res.why };
      } else {
        feedback = { cls: 'bad', head: `${icon('close', 16)} Not yet`, sub: `Step ${state.placed + 1} comes before that one.`, why: res.why };
      }
      paint(res.result === 'done' ? '#sdFinish' : '#sdFeedback');
      return;
    }
    if (e.target.closest('#sdFinish')) { finish(); return; }
    if (e.target.closest('#sdAgain') && drill) { startDrill(drill.id); return; }
    if (e.target.closest('#sdHub')) { saved = readSaved(); phase = 'hub'; drill = null; paint('#sdHubTitle'); }
  });

  paint('#sdHubTitle');
}

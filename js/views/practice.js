// Practise hub (#/practice): one place for everything done under pressure. On call (Daily Ward
// Round, Night Shift), Skills (Skill Drill, Dose Doctor, OSCE Studio) and Read and test (Diagnostic
// Studio, Assessment Centre), each card carrying the student's live status from the shared store.
import { PRACTICE_GROUPS, workById, crumbHtml } from '../data/catalog.js';
import { getStore, getRuns } from '../core/store.js';
import { shiftRecord, shiftRunSummary } from '../core/shift.js';
import { drillRecord, drillRunSummary } from '../core/drill.js';
import { doseRecord, doseRunSummary } from '../core/dose.js';
import { DRILLS } from '../data/drill.js';
import { localDateKey, wardDays, wardStreak } from '../core/ward.js';
import { esc, icon } from '../utils.js';

function validEntries(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  return Object.values(obj).filter((v) => v && typeof v === 'object');
}

function statusFor(id, store) {
  const runs = getRuns(store);
  if (id === 'shift') {
    const r = shiftRunSummary(runs.shift);
    if (r) return { tone: 'warn', text: `In progress · shift #${r.shiftNumber} · ${r.settled} of ${r.total} settled · ${r.clock} min left` };
  }
  if (id === 'drill') {
    const r = drillRunSummary(runs.drill, DRILLS);
    if (r) return { tone: 'warn', text: `In progress · ${r.title} · ${r.placed >= r.total ? 'result ready' : `step ${r.placed + 1} of ${r.total}`}` };
  }
  if (id === 'dose') {
    const r = doseRunSummary(runs.dose);
    if (r) return { tone: 'warn', text: `In progress · question ${r.idx + 1} of ${r.total}${r.title ? ` · ${r.title} focus` : r.focusCount > 1 ? ' · missed types' : ''}` };
  }
  if (id === 'ward') {
    const days = wardDays(store);
    const key = localDateKey();
    const done = days[key] || null;
    const streak = wardStreak(days, key);
    if (done) {
      return { tone: 'good', text: `Done today: ${done.correct}/${done.total} calls right · stability ${done.stability}%${streak > 1 ? ` · ${streak}-day streak` : ''}` };
    }
    return { tone: streak ? 'warn' : 'todo', text: `Not done today${streak ? ` · ${streak}-day streak on the line` : ' · five calls, one stability meter'}` };
  }
  if (id === 'shift') {
    const r = shiftRecord(store);
    if (!r.played) return { tone: 'todo', text: 'Not tried yet · four patients, one clock' };
    return { tone: r.cleared ? 'good' : 'warn', text: `${r.played} shift${r.played === 1 ? '' : 's'} worked · ${r.cleared} cleared · best ${r.bestSettled}/4 settled` };
  }
  if (id === 'drill') {
    const r = drillRecord(store);
    const tried = DRILLS.filter((d) => r.done[d.id] || r.best[d.id] != null).length;
    const best = Object.values(r.best).reduce((m, v) => Math.max(m, Number(v) || 0), 0);
    if (!tried) return { tone: 'todo', text: `Not tried yet · ${DRILLS.length} procedures` };
    return { tone: best >= 70 ? 'good' : 'warn', text: `${tried}/${DRILLS.length} drilled · best ${best}/100` };
  }
  if (id === 'dose') {
    const r = doseRecord(store);
    if (!r.sets) return { tone: 'todo', text: 'No sets yet · five calculations per set' };
    return { tone: r.best >= 80 ? 'good' : 'warn', text: `${r.sets} set${r.sets === 1 ? '' : 's'} · best ${r.best}% · ${r.correct}/${r.asked} right` };
  }
  if (id === 'osce') {
    const list = validEntries(store.osce);
    if (!list.length) return { tone: 'todo', text: 'Not tried yet · six stations' };
    const best = list.reduce((m, v) => Math.max(m, Number(v.best) || 0), 0);
    return { tone: best >= 60 ? 'good' : 'warn', text: `${list.length} station${list.length === 1 ? '' : 's'} attempted · best ${best}%` };
  }
  if (id === 'diagnostics') {
    const list = validEntries(store.dx);
    if (!list.length) return { tone: 'todo', text: 'Not tried yet · 15 exercises' };
    const solved = list.filter((v) => v.solved === true).length;
    return { tone: solved ? 'good' : 'warn', text: `${list.length} exercise${list.length === 1 ? '' : 's'} attempted · ${solved} solved` };
  }
  if (id === 'exams') {
    const sessions = ((store.exams && Array.isArray(store.exams.sessions)) ? store.exams.sessions : [])
      .filter((s) => s && typeof s === 'object' && Number.isFinite(Number(s.percent)));
    if (!sessions.length) return { tone: 'todo', text: 'No papers yet · 40 questions' };
    const best = sessions.reduce((m, s) => Math.max(m, Number(s.percent) || 0), 0);
    const last = sessions[sessions.length - 1];
    return { tone: best >= 60 ? 'good' : 'warn', text: `${sessions.length} paper${sessions.length === 1 ? '' : 's'} sat · best ${best}% · last ${Number(last.percent) || 0}%` };
  }
  return { tone: 'todo', text: '' };
}

function cardHtml(id, store, featured = false) {
  const w = workById(id);
  if (!w) return '';
  const st = statusFor(id, store);
  return `<a class="pr-card${featured ? ' pr-card--feature' : ''}" href="${esc(w.href)}" data-work="${esc(w.id)}">
    <div class="pr-card-top">
      <span class="pr-ic" aria-hidden="true">${icon(w.icon, 20)}</span>
      <span class="pr-tag">${esc(w.tag)}</span>
    </div>
    <h3 class="pr-title">${esc(w.title)}</h3>
    <p class="pr-blurb">${esc(w.blurb)}</p>
    <div class="pr-status pr-status--${st.tone}"><span class="pr-dot" aria-hidden="true"></span><span>${esc(st.text)}</span></div>
    <span class="pr-go">Open ${esc(w.title)} ${icon('arrow', 14)}</span>
  </a>`;
}

export function renderPractice(container) {
  const store = getStore();
  const groupsHtml = PRACTICE_GROUPS.map((g) => {
    const featured = g.id === 'oncall';
    const cards = g.works.map((id) => cardHtml(id, store, featured)).join('');
    return `<section class="pr-group" aria-labelledby="pr-${esc(g.id)}">
      <div class="pr-group-head">
        <div class="eyebrow">${esc(g.eyebrow)}</div>
        <h2 class="pr-group-title" id="pr-${esc(g.id)}">${esc(g.title)}</h2>
      </div>
      <div class="pr-grid pr-grid--${esc(g.id)}">${cards}</div>
    </section>`;
  }).join('');

  const tried = PRACTICE_GROUPS.reduce((n, g) => n + g.works.length, 0);

  container.innerHTML = `<div class="dx-wrap pr-wrap">
    <div class="intro-top">
      ${crumbHtml([{ label: 'Home', href: '#/', back: true }, { label: 'Practise' }])}
      <span class="pill pill-good">Works offline</span>
    </div>
    <div class="section-head">
      <div>
        <div class="eyebrow">On call, skills and tests</div>
        <h1 class="page-title">Practise</h1>
        <p class="muted">${tried} ways to put the knowledge under pressure: a timed ward, a daily round, emergency procedures, dose calculations, stations and papers. Every mode works offline and feeds the same mastery store, so what you miss here shows up in your Plan.</p>
      </div>
    </div>
    ${groupsHtml}
    <section class="pr-more panel" aria-label="More to explore">
      <div>
        <div class="eyebrow">Keep going</div>
        <h2 class="pr-group-title">Understand it, then change it</h2>
        <p class="muted">The Lounge teaches the concept. The Labs let you change the physiology. The Planner turns your answers into the next step.</p>
      </div>
      <div class="pr-more-links">
        <a class="btn btn-ghost btn-sm" href="#/lounge">${icon('book', 15)} Learning Lounge</a>
        <a class="btn btn-ghost btn-sm" href="#/labs">${icon('activity', 15)} Lab Library</a>
        <a class="btn btn-ghost btn-sm" href="#/plan">${icon('chart', 15)} Study Planner</a>
      </div>
    </section>
    <p class="sources-note">Every Practise mode is draft study material with cited sources where it makes factual claims; none has been clinically reviewed. It is not medical advice.</p>
  </div>`;
}

// Study Planner and Mastery Coach: dashboard, recommendations, review queue and mastery by concept.
// Routes: #/plan (planner) and #/plan/review (the spaced-repetition review runner).
import { CONCEPTS, SYSTEMS, conceptTitle, resourcesForConcept } from '../core/concepts.js';
import { getStore } from '../core/store.js';
import { DAY_MS, masteryLevel, conceptStats, evidenceLine, LEVELS, LEVEL_LABELS } from '../core/mastery.js';
import { recommend, explainPriority } from '../core/recommend.js';
import { dueQueue } from '../core/srs.js';
import { loadQuestions, correctAnswerText, optionOrderFor } from '../core/exams.js';
import { buildCardRegistry, applyReview, upcomingReviews, dueLabel } from '../core/cards.js';
import { esc, icon, toast, focusEl } from '../utils.js';

const KIND_ORDER = ['lesson', 'lab', 'dx', 'decoder', 'case', 'card', 'osce', 'q'];
const LEVEL_CLASS = { not_started: '', in_progress: 'pill-info', practised: 'pill-good', provisional: 'pill-violet', review_due: 'pill-amber' };
const Q_LABELS = [
  { q: 0, label: 'Again', note: "Didn't know it", cls: 'btn-danger-soft' },
  { q: 1, label: 'Hard', note: 'Took effort', cls: 'btn-amber' },
  { q: 2, label: 'Good', note: 'I knew it', cls: 'btn-soft' },
  { q: 3, label: 'Easy', note: 'Instant', cls: 'btn-primary' }
];

function bestResource(conceptId) {
  const list = resourcesForConcept(conceptId).filter((r) => r.available && r.href);
  for (const kind of KIND_ORDER) {
    const hit = list.find((r) => r.kind === kind);
    if (hit) return hit;
  }
  return list[0] || null;
}

// ---------------------------------------------------------------- planner
async function renderPlanner(container) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Building your plan...</p></div>';
  let items = [];
  try { const data = await loadQuestions(); items = data.items; } catch { items = []; }
  if (location.hash !== myHash) return;
  const byId = Object.fromEntries(items.map((it) => [it.id, it]));
  const registry = buildCardRegistry(items);
  let levelFilter = 'all';
  let systemFilter = 'all';

  function render() {
    const store = getStore();
    const events = store.events || [];
    const reviews = store.reviews || {};
    const now = Date.now();

    const mastery = CONCEPTS.map((c) => ({ c, level: masteryLevel(c.id, events, reviews, now), stats: conceptStats(events, c.id, now) }));
    const counts = Object.fromEntries(LEVELS.map((l) => [l, mastery.filter((m) => m.level === l).length]));
    const recs = recommend({ events, reviews, cards: registry, now, limit: 8 });
    const due = dueQueue(reviews, now);
    const upcoming = upcomingReviews(reviews, now);
    const answered = events.filter((e) => e.type === 'question_answered' && typeof e.correct === 'boolean');
    const correct = answered.filter((e) => e.correct).length;
    const accuracy = answered.length ? Math.round((correct / answered.length) * 100) : 0;
    const lessonsDone = new Set(events.filter((e) => e.type === 'lesson_completed').map((e) => e.objectId)).size;
    const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
    const windowStart = dayStart.getTime() - 6 * DAY_MS; // today plus the six days before it
    const activeDays = new Set(events.filter((e) => e.ts > 0 && e.ts >= windowStart).map((e) => new Date(e.ts).toDateString())).size;
    const touched = CONCEPTS.length - counts.not_started;

    const recHtml = recs.length ? recs.map((r) => {
      const isReview = r.type === 'review';
      const label = isReview ? 'Review due' : (r.href ? 'Next step' : 'Next step');
      return `<article class="pl-rec" data-type="${esc(r.type)}" data-concept="${esc(r.conceptId || '')}">
        <div class="pl-rec-top">
          <span class="pill ${isReview ? 'pill-amber' : 'pill-info'}">${label}</span>
          <span class="pill">priority ${r.priority.toFixed(2)}</span>
        </div>
        <h3 class="pl-rec-title">${esc(r.title)}</h3>
        ${!isReview && r.conceptId ? `<div class="muted pl-rec-concept">Concept: ${esc(conceptTitle(r.conceptId))}</div>` : ''}
        <p class="pl-rec-reason">${esc(r.reason)}</p>
        <details class="pl-rec-why"><summary>Why this ranks here</summary>
          <p class="muted">${esc(explainPriority(r.signals))}</p>
          <p class="muted lo-side-note">Weights are transparent starting values, not validated learning-science constants.</p>
        </details>
        ${r.href ? `<a class="btn btn-primary btn-sm" href="${esc(r.href)}">${isReview ? 'Start review' : 'Open'} ${icon('arrow', 14)}</a>` : '<span class="muted pl-rec-nolink">No linked activity for this concept yet.</span>'}
      </article>`;
    }).join('') : `<div class="panel labs-empty pl-empty" id="plEmptyRecs">
        <b>Nothing to recommend yet.</b>
        <p class="muted">Answer some questions, run a lab or finish a lesson and your next steps will appear here. Every recommendation names the evidence behind it.</p>
        <div class="hero-actions" style="margin-top:10px">
          <a class="btn btn-primary btn-sm" href="#/exams">Open Assessment Centre</a>
          <a class="btn btn-ghost btn-sm" href="#/lounge">Open Learning Lounge</a>
          <a class="btn btn-ghost btn-sm" href="#/labs">Open Lab Library</a>
        </div>
      </div>`;

    const queueTitle = (r) => {
      const card = registry[r.cardId] || r;
      return card.title || r.title || r.cardId;
    };
    const subLine = (r, title) => {
      const ct = conceptTitle(r.conceptId || (r.concepts || [])[0] || '');
      return ct && ct.toLowerCase() !== String(title).toLowerCase() ? ct : '';
    };
    const queueHtml = due.length || upcoming.length ? `
      ${due.length ? `<div class="pl-queue-head"><span><b>${due.length} card${due.length === 1 ? '' : 's'} due now</b></span><a class="btn btn-primary btn-sm" href="#/plan/review">Start review ${icon('arrow', 14)}</a></div>
        <div class="pl-qlist">${due.map((r) => `<div class="pl-qrow" data-card="${esc(r.cardId)}">
          <div><b>${esc(queueTitle(r))}</b><div class="muted">${subLine(r, queueTitle(r)) ? esc(subLine(r, queueTitle(r))) + ' · ' : ''}${esc(dueLabel(r.due, now))}</div></div>
          <span class="pill pill-amber">due</span></div>`).join('')}</div>` : '<p class="muted lo-side-note">Nothing due right now.</p>'}
      ${upcoming.length ? `<div class="pl-up-head muted">Scheduled later (${upcoming.length})</div>
        <div class="pl-qlist pl-upcoming">${upcoming.slice(0, 8).map((r) => `<div class="pl-qrow pl-uprow" data-card="${esc(r.cardId)}">
          <div><b>${esc(queueTitle(r))}</b>${subLine(r, queueTitle(r)) ? `<div class="muted">${esc(subLine(r, queueTitle(r)))}</div>` : ''}</div>
          <span class="pill">${esc(dueLabel(r.due, now))}</span></div>`).join('')}${upcoming.length > 8 ? `<p class="muted lo-side-note">and ${upcoming.length - 8} more</p>` : ''}</div>` : ''}` : `
      <div class="panel labs-empty pl-empty" id="plEmptyQueue">
        <b>Your review queue is empty.</b>
        <p class="muted">Questions you miss in the Assessment Centre are added here automatically and scheduled with spaced repetition.</p>
      </div>`;

    const visible = mastery.filter((m) => (levelFilter === 'all' || m.level === levelFilter) && (systemFilter === 'all' || m.c.system === systemFilter));
    const sysIds = Array.from(new Set(CONCEPTS.map((c) => c.system)));
    const rowsHtml = visible.length ? visible.map(({ c, level, stats }) => {
      const res = bestResource(c.id);
      const sys = SYSTEMS[c.system] || { name: c.system, color: 'var(--blue)' };
      return `<div class="pl-mrow" data-concept="${esc(c.id)}" data-level="${esc(level)}" data-system="${esc(c.system)}">
        <div class="pl-mrow-main">
          <div class="pl-mrow-title"><span class="pl-mtitle">${esc(c.title)}</span>
            <span class="pill ${LEVEL_CLASS[level]}">${esc(LEVEL_LABELS[level])}</span>
            <span class="pill pl-sys" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
          </div>
          <div class="muted pl-evidence">${esc(evidenceLine(stats) || 'No activity yet.')}</div>
        </div>
        ${res ? `<a class="btn btn-ghost btn-sm pl-mlink" href="${esc(res.href)}">${esc(res.title)} ${icon('arrow', 13)}</a>` : ''}
      </div>`;
    }).join('') : '<div class="panel labs-empty"><b>No concepts match this filter.</b><p class="muted">Clear the filter to see all concepts.</p></div>';

    container.innerHTML = `<div class="dx-wrap pl-wrap">
      <div class="intro-top">
        <a class="btn btn-ghost btn-sm" href="#/">${icon('back', 15)} Home</a>
        <span class="pill pill-info">Study Planner</span>
        <span class="pill pill-good">Works offline</span>
        <a class="btn btn-ghost btn-sm" href="#/map">Concept map ${icon('arrow', 13)}</a>
      </div>
      <div class="section-head">
        <div class="eyebrow">Know what to do next</div>
        <h1 class="page-title">Study Planner</h1>
        <p class="muted">Your next steps, built from your own answers, confidence ratings, labs, lessons and reviews on this device. Nothing here is random and nothing leaves your phone.</p>
      </div>

      <div class="pl-stats" id="plStats">
        <div class="panel pl-stat"><div class="pl-stat-big">${touched}/${CONCEPTS.length}</div><div class="pl-stat-label">Concepts with activity</div><div class="muted pl-stat-sub">${counts.provisional} provisional · ${counts.practised} practised · ${counts.review_due} due to review</div></div>
        <div class="panel pl-stat"><div class="pl-stat-big">${answered.length ? accuracy + '%' : '—'}</div><div class="pl-stat-label">Answer accuracy</div><div class="muted pl-stat-sub">${correct} of ${answered.length} answers correct</div></div>
        <div class="panel pl-stat"><div class="pl-stat-big">${due.length}</div><div class="pl-stat-label">Review cards due now</div><div class="muted pl-stat-sub">${upcoming.length} scheduled later</div></div>
        <div class="panel pl-stat"><div class="pl-stat-big">${activeDays}</div><div class="pl-stat-label">Active days in the last 7</div><div class="muted pl-stat-sub">${lessonsDone} lesson${lessonsDone === 1 ? '' : 's'} completed</div></div>
      </div>

      <section class="panel pl-section" aria-label="Recommended next steps">
        <div class="panel-title">Your next steps</div>
        <p class="muted lo-side-note">Ranked by weakness, overdue reviews, prerequisite importance, confidence mismatch and exam relevance. Open "Why this ranks here" to see the arithmetic.</p>
        <div class="pl-recs" id="plRecs">${recHtml}</div>
      </section>

      <section class="panel pl-section" aria-label="Review queue">
        <div class="panel-title">Review queue</div>
        <p class="muted lo-side-note">Spaced repetition: a card you miss comes back now, a card you know comes back in days. Rate yourself honestly when you review.</p>
        <div id="plQueue">${queueHtml}</div>
      </section>

      <section class="panel pl-section" aria-label="Mastery by concept">
        <div class="panel-title">Mastery by concept</div>
        <p class="muted lo-side-note">Every level is computed from your own activity on this device. Click a filter to see which concepts sit where.</p>
        <div class="chip-row pl-filters" id="plFilters" role="group" aria-label="Filter by mastery level">
          <button class="chip ${levelFilter === 'all' ? 'active' : ''}" data-level="all" type="button" aria-pressed="${levelFilter === 'all'}">All (${CONCEPTS.length})</button>
          ${LEVELS.slice().reverse().map((l) => `<button class="chip ${levelFilter === l ? 'active' : ''}" data-level="${l}" type="button" aria-pressed="${levelFilter === l}">${esc(LEVEL_LABELS[l])} (${counts[l]})</button>`).join('')}
        </div>
        <label class="pl-syssel"><span class="muted">System</span>
          <select id="plSystem" aria-label="Filter by system">
            <option value="all">All systems</option>
            ${sysIds.map((s) => `<option value="${s}" ${systemFilter === s ? 'selected' : ''}>${esc((SYSTEMS[s] || {}).name || s)}</option>`).join('')}
          </select>
        </label>
        <div class="pl-mlist" id="plList">${rowsHtml}</div>
        <details class="pl-levels-help"><summary>What the mastery levels mean</summary>
          <ul class="lo-list">
            <li><b>Not started:</b> no linked activity yet.</li>
            <li><b>In progress:</b> some activity, not yet enough evidence of understanding.</li>
            <li><b>Practised:</b> 3 or more answers at 50% or better, or a guided lab experiment, lab challenge, case or mastery test completed.</li>
            <li><b>Provisional mastery:</b> 5 or more answers at 75% or better across 2 different days, with no confident wrong answers in the last 14 days.</li>
            <li><b>Review due:</b> provisional mastery, with a scheduled review now due.</li>
          </ul>
          <p class="muted lo-side-note">These thresholds and the recommendation weights are transparent starting values. They have not been validated in a student study and are meant to be tuned.</p>
        </details>
      </section>
      <p class="lo-note muted">Everything on this page comes from your own activity stored in this browser. Clearing site data or browser progress removes it.</p>
    </div>`;

    container.querySelectorAll('#plFilters [data-level]').forEach((b) => b.addEventListener('click', () => {
      levelFilter = b.dataset.level;
      render();
      focusEl(`#plFilters [data-level="${levelFilter}"]`, container);
    }));
    const sysSel = container.querySelector('#plSystem');
    if (sysSel) sysSel.addEventListener('change', () => { systemFilter = sysSel.value; render(); focusEl('#plSystem', container); });
  }

  render();
}

// ---------------------------------------------------------------- review runner
async function renderReview(container) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading your review queue...</p></div>';
  let items = [];
  try { const data = await loadQuestions(); items = data.items; } catch { items = []; }
  if (location.hash !== myHash) return;
  const byId = Object.fromEntries(items.map((it) => [it.id, it]));

  const start = getStore().reviews || {};
  const queue = dueQueue(start, Date.now()).map((r) => r.cardId);
  let idx = 0;
  let revealed = false;
  let done = 0;
  const again = [];

  function shell(inner) {
    container.innerHTML = `<div class="dx-wrap pl-review-wrap">
      <div class="intro-top">
        <a class="btn btn-ghost btn-sm" href="#/plan">${icon('back', 15)} Study Planner</a>
        <span class="pill pill-info">Review session</span>
      </div>
      <h1 class="sr-only">Review session</h1>
      ${inner}
    </div>`;
  }

  function renderEmpty() {
    const reviews = getStore().reviews || {};
    const upcoming = upcomingReviews(reviews, Date.now());
    shell(`<div class="panel labs-empty pl-empty" id="plNothingDue">
      <b>Nothing is due for review right now.</b>
      <p class="muted">${upcoming.length ? `${upcoming.length} card${upcoming.length === 1 ? ' is' : 's are'} scheduled for later.` : 'Miss a question in the Assessment Centre and it lands in this queue.'}</p>
      ${upcoming.length ? `<div class="pl-qlist pl-upcoming" style="margin-top:10px;text-align:left">${upcoming.slice(0, 10).map((r) => { const ct = conceptTitle(r.conceptId || (r.concepts || [])[0] || ''); const st = ct && ct.toLowerCase() !== String(r.title || '').toLowerCase() ? ct : ''; return `<div class="pl-qrow pl-uprow"><div><b>${esc(r.title || r.cardId)}</b>${st ? `<div class="muted">${esc(st)}</div>` : ''}</div><span class="pill">${esc(dueLabel(r.due))}</span></div>`; }).join('')}</div>` : ''}
      <div class="gexp-foot"><a class="btn btn-primary btn-sm" href="#/exams">Open Assessment Centre</a><a class="btn btn-ghost btn-sm" href="#/plan">Back to Study Planner</a></div>
    </div>`);
  }

  function renderCard() {
    if (idx >= queue.length) return renderDone();
    const rec = (getStore().reviews || {})[queue[idx]];
    if (!rec) { idx += 1; return renderCard(); }
    const item = rec.refId ? byId[rec.refId] : null;
    const concept = rec.conceptId || (rec.concepts || [])[0] || '';
    let front;
    if (item) {
      const opts = item.options ? `<ul class="pl-card-opts">${optionOrderFor(item).map((oi) => `<li>${esc(item.options[oi].text)}</li>`).join('')}</ul>` : '';
      front = `${item.vignette ? `<p class="ex-vignette">${esc(item.vignette)}</p>` : ''}
        <p class="ex-question">${esc(item.question)}</p>${opts}`;
    } else {
      front = `<p class="ex-question">${esc(rec.title || 'Review card')}</p><p class="muted">The source question is no longer in the bank. Recall what you can about ${esc(conceptTitle(concept))}, then rate yourself.</p>`;
    }
    const answerHtml = revealed ? `<div class="pl-answer" id="plAnswer" tabindex="-1">
        ${item ? `<div class="gexp-result good"><b>Answer.</b> ${esc(correctAnswerText(item))}</div>
        <div class="gexp-explain"><b>Why</b><p>${esc((item.explanation || {}).correct || '')}</p></div>
        ${(item.explanation || {}).misconception ? `<div class="gexp-explain"><b>Common misconception</b><p>${esc(item.explanation.misconception)}</p></div>` : ''}` : `<div class="gexp-explain"><b>${esc(conceptTitle(concept))}</b><p>${esc(rec.title || '')}</p></div>`}
      </div>
      <div class="pl-rate" id="plRate" role="group" aria-label="Rate your recall">
        ${Q_LABELS.map((b) => `<button class="btn ${b.cls} btn-sm pl-rate-btn" type="button" data-q="${b.q}"><b>${b.label}</b><span>${b.note}</span></button>`).join('')}
      </div>
      <p class="muted lo-side-note">Your rating sets when this card returns. Again brings it back in 10 minutes, Good in at least a day, Easy sooner or later depending on past reviews.</p>` : '';

    shell(`<div class="panel ex-q-card pl-card" data-card="${esc(rec.cardId)}">
      <div class="dx-card-head">
        <span class="pill">Card ${idx + 1} of ${queue.length}</span>
        <span class="pill pill-amber">Due now</span>
        ${concept ? `<span class="pill">${esc(conceptTitle(concept))}</span>` : ''}
      </div>
      ${front}
      ${!revealed ? `<div class="gexp-foot"><button class="btn btn-primary" id="plReveal" type="button">Show answer</button></div>
        <p class="muted lo-side-note">Try to answer before revealing. Retrieval is what makes the memory stick.</p>` : answerHtml}
    </div>`);

    const rev = container.querySelector('#plReveal');
    if (rev) rev.addEventListener('click', () => { revealed = true; renderCard(); focusEl('#plAnswer', container); });
    const rateEl = container.querySelector('#plRate');
    if (rateEl) rateEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      const q = Number(b.dataset.q);
      applyReview(rec, q, Date.now());
      done += 1;
      if (q === 0) again.push(rec.cardId);
      idx += 1;
      revealed = false;
      renderCard();
      focusEl(idx < queue.length ? '#plReveal' : '#plDone', container);
    });
  }

  function renderDone() {
    const reviews = getStore().reviews || {};
    const reviewed = queue.map((id) => reviews[id]).filter(Boolean);
    if (done > 0) toast('good', 'Review session complete', `${done} card${done === 1 ? '' : 's'} reviewed`);
    shell(`<div class="panel pl-done" id="plDone" tabindex="-1">
      <h2 class="page-title" style="margin:0 0 6px">Review session complete</h2>
      <p class="muted">You reviewed ${done} card${done === 1 ? '' : 's'}${again.length ? `. ${again.length} will come back in about 10 minutes.` : '. Nothing comes back immediately.'}</p>
      <div class="pl-qlist pl-upcoming" style="margin-top:12px">${reviewed.map((r) => { const ct = conceptTitle(r.conceptId || (r.concepts || [])[0] || ''); const st = ct && ct.toLowerCase() !== String(r.title || '').toLowerCase() ? ct : ''; return `<div class="pl-qrow pl-uprow"><div><b>${esc(r.title || r.cardId)}</b>${st ? `<div class="muted">${esc(st)}</div>` : ''}</div><span class="pill">next ${esc(dueLabel(r.due))}</span></div>`; }).join('')}</div>
      <div class="gexp-foot" style="margin-top:14px"><a class="btn btn-primary btn-sm" href="#/plan">Back to Study Planner</a><a class="btn btn-ghost btn-sm" href="#/exams">Assessment Centre</a></div>
    </div>`);
  }

  if (!queue.length) renderEmpty();
  else renderCard();
}

export async function renderPlan(container, sub) {
  if (sub === 'review') return renderReview(container);
  return renderPlanner(container);
}

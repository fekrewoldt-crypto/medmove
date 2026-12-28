// Lesson page: renders one Learning Lounge lesson (sections, blocks, knowledge checks) and records progress.
import { loadLounge } from '../core/lounge.js';
import { getStore, updateStore, logEvent } from '../core/store.js';
import { lessonConcepts, lessonResources, LEVEL_LABELS, SYSTEM_NAME_TO_ID } from '../data/lounge-map.js';
import { SYSTEMS, RESOURCES, conceptTitle } from '../core/concepts.js';
import { optionOrder } from '../core/lab.js';
import { esc, icon, bindRetry, focusEl } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

function hashStr(s) {
  let h = 7;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) & 0x7fffffff;
  return h || 1;
}

function blockHtml(b) {
  switch (b.type) {
    case 'paragraph': return `<p>${esc(b.text)}</p>`;
    case 'definition': return `<div class="lo-def"><b>${esc(b.term)}</b><p>${esc(b.text)}</p></div>`;
    case 'equation': return `<div class="lo-eq"><code>${esc(b.expression)}</code>${b.caption ? `<span>${esc(b.caption)}</span>` : ''}</div>`;
    case 'callout': return `<div class="lo-callout ${b.tone === 'warning' ? 'warn' : 'info'}"><b>${esc(b.title || '')}</b><p>${esc(b.text)}</p></div>`;
    case 'list': {
      const tag = b.ordered ? 'ol' : 'ul';
      return `<${tag} class="lo-list">${(b.items || []).map((i) => `<li>${esc(i)}</li>`).join('')}</${tag}>`;
    }
    case 'table':
      return `<div class="lo-table-wrap"><table class="lo-table"><thead><tr>${(b.headers || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${(b.rows || []).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    default: return '';
  }
}

export async function renderLesson(container, id) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading lesson...</p></div>';
  let data;
  try {
    data = await loadLounge();
  } catch (err) {
    if (location.hash === myHash) {
      container.innerHTML = `<div class="panel" style="max-width:640px;margin:40px auto"><h2>Could not load the lounge</h2><p class="muted" style="margin:8px 0 14px">${esc(String(err && err.message ? err.message : err))}. Check your connection and try again.</p><div class="gexp-foot"><button class="btn btn-primary" id="retryLoad" type="button">Try again</button><a class="btn btn-ghost" href="#/lounge">Back to Lounge</a></div></div>`;
      bindRetry(container, () => renderLesson(container, id));
    }
    return;
  }
  if (location.hash !== myHash) return;
  const lesson = data.lessons.find((l) => l.id === id);
  if (!lesson) {
    container.innerHTML = '<div class="panel" style="max-width:640px;margin:40px auto"><h2>Lesson not found</h2><p class="muted" style="margin:8px 0 14px">This lesson is not in the lounge yet.</p><a class="btn btn-primary" href="#/lounge">Open Learning Lounge</a></div>';
    return;
  }

  const sysId = SYSTEM_NAME_TO_ID[lesson.system];
  const sys = SYSTEMS[sysId] || { name: lesson.system, color: 'var(--blue)' };
  const concepts = lessonConcepts(lesson.id);
  const checks = lesson.knowledgeChecks || [];
  const saved = (getStore().lessons || {})[lesson.id] || { started: false, done: false, checks: {} };
  const cheques = { ...(saved.checks || {}) };

  if (!saved.started) {
    updateStore((s) => { const cur = s.lessons[lesson.id] || {}; s.lessons[lesson.id] = { started: true, done: Boolean(cur.done), checks: cur.checks || {} }; });
    logEvent({ type: 'lesson_started', objectId: `lesson:${lesson.id}`, concepts, meta: { lesson: lesson.id } });
  }

  const related = lessonResources(lesson.id).map((rid) => ({ id: rid, ...(RESOURCES[rid] || {}) })).filter((r) => r.title && r.available);
  const relatedLessons = (lesson.relatedLessonIds || []).map((lid) => data.lessons.find((l) => l.id === lid)).filter(Boolean);
  const pathwayNext = (() => {
    const pw = data.pathways[0];
    if (!pw) return null;
    const i = (pw.steps || []).findIndex((s) => s.lessonId === lesson.id);
    if (i < 0 || i + 1 >= pw.steps.length) return null;
    const next = pw.steps[i + 1];
    return data.lessons.find((l) => l.id === next.lessonId) || null;
  })();

  container.innerHTML = `
    <div class="lesson-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Learning Lounge', href: '#/lounge', back: true }])}
        <span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
        <span class="pill">${esc(LEVEL_LABELS[lesson.level] || lesson.level)}</span>
        <span class="pill">${icon('clock', 12)} ${lesson.estimatedMinutes} min</span>
        <span class="pill pill-amber">Draft · not clinically reviewed</span>
      </div>
      <div class="lesson-layout">
        <article class="panel lesson-article">
          <div class="eyebrow">${esc(lesson.subject)} · ${esc(lesson.topic)}</div>
          <h1 class="page-title">${esc(lesson.title)}</h1>
          <p class="lesson-summary">${esc(lesson.summary)}</p>
          ${(lesson.learningObjectives || []).length ? `<div class="lesson-objs"><b>By the end of this lesson you can</b><ul>${lesson.learningObjectives.map((o) => `<li>${esc(typeof o === 'string' ? o : (o.text || o.statement || ''))}</li>`).join('')}</ul></div>` : ''}

          ${lesson.sections.map((sec) => `<section class="lesson-sec" id="sec-${esc(sec.id)}">
            <h2>${esc(sec.heading)}</h2>
            ${(sec.blocks || []).map(blockHtml).join('')}
          </section>`).join('')}

          ${checks.length ? `<section class="lesson-sec" id="sec-checks">
            <h2>Knowledge checks</h2>
            <p class="lo-sec-note">Answer to check your understanding. Every answer is explained, right or wrong.</p>
            <div id="lessonChecks"></div>
          </section>` : ''}
          <div id="lessonFoot"></div>
        </article>

        <aside class="lesson-side">
          <div class="panel">
            <div class="panel-title">In this lesson</div>
            <nav class="lesson-toc" aria-label="Sections">
              ${lesson.sections.map((sec, i) => `<a href="#sec-${esc(sec.id)}" data-toc="${esc(sec.id)}">${esc(sec.heading)}</a>`).join('')}
              ${checks.length ? '<a href="#sec-checks" data-toc="checks">Knowledge checks</a>' : ''}
            </nav>
          </div>
          ${related.length ? `<div class="panel">
            <div class="panel-title">Practise this</div>
            ${related.map((r) => `<a class="btn btn-ghost btn-sm btn-block lo-related" href="${r.href}">${icon('arrow', 14)} ${esc(r.title)}</a>`).join('')}
            <p class="muted lo-side-note">Connect the idea in this lesson to a lab, a case or an exercise.</p>
          </div>` : ''}
          ${(lesson.references || []).length ? `<div class="panel">
            <div class="panel-title">References</div>
            <ul class="lo-refs">${lesson.references.map((r) => `<li>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).</a>` : `${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).`}${r.note ? `<span class="muted"> ${esc(r.note)}</span>` : ''}</li>`).join('')}</ul>
          </div>` : ''}
          <div class="panel">
            <div class="panel-title">Content status</div>
            <p class="muted lo-side-note">${esc(saved.reviewNote || (lesson.review && lesson.review.notes) || 'Educational draft. Not clinically reviewed.')}</p>
            ${concepts.length ? `<div class="lab-concept-row" style="margin-top:8px">${concepts.map((c) => `<span class="pill">${esc(conceptTitle(c))}</span>`).join('')}</div>` : ''}
          </div>
        </aside>
      </div>
    </div>`;

  const checksEl = container.querySelector('#lessonChecks');
  const footEl = container.querySelector('#lessonFoot');

  function answeredCount() { return checks.filter((c) => cheques[c.id]).length; }
  function allAnswered() { return checks.length > 0 && answeredCount() === checks.length; }

  function renderFooter() {
    const done = Boolean((((getStore().lessons || {})[lesson.id]) || {}).done);
    footEl.innerHTML = `<div class="lesson-done-bar">
      <div><b>${done ? 'Lesson complete' : allAnswered() ? 'All checks answered' : 'Not finished yet'}</b>
      <span class="muted">${checks.length ? `${answeredCount()} of ${checks.length} checks answered. ` : ''}This is draft study material, not a clinical protocol.</span></div>
      <div class="lesson-done-actions">
        ${!done && !checks.length ? '<button class="btn btn-primary btn-sm" id="lessonComplete" type="button">Mark lesson complete</button>' : ''}
        ${pathwayNext ? `<a class="btn btn-ghost btn-sm" href="#/lounge/lesson/${esc(pathwayNext.id)}">Next: ${esc(pathwayNext.title)} ${icon('arrow', 14)}</a>` : ''}
        <a class="btn btn-ghost btn-sm" href="#/lounge">All lessons</a>
      </div>
    </div>`;
    const mc = container.querySelector('#lessonComplete');
    if (mc) mc.addEventListener('click', markComplete);
  }

  function markComplete() {
    const cur = (getStore().lessons || {})[lesson.id] || {};
    if (cur.done) return;
    updateStore((s) => { const c = s.lessons[lesson.id] || {}; s.lessons[lesson.id] = { ...c, started: true, done: true, checks: c.checks || {} }; });
    const right = checks.filter((c) => cheques[c.id] && cheques[c.id].correct).length;
    logEvent({ type: 'lesson_completed', objectId: `lesson:${lesson.id}`, concepts, correct: checks.length ? right === checks.length : true, meta: { lesson: lesson.id, checksAnswered: answeredCount(), checksCorrect: right, checksTotal: checks.length } });
    renderFooter();
  }

  function renderChecks() {
    if (!checksEl) return;
    checksEl.innerHTML = checks.map((c) => {
      const ans = cheques[c.id];
      const order = optionOrder(hashStr(c.id), c.options.length);
      return `<div class="lo-check" data-check="${esc(c.id)}" tabindex="-1">
        <p class="lo-check-q">${esc(c.prompt)}</p>
        <div class="gexp-opts">${order.map((oi) => {
          const o = c.options[oi];
          const chosen = ans && ans.chosen === o.id;
          const cls = ans ? (o.id === c.correctOptionId ? 'correct' : chosen ? 'wrong' : '') : '';
          return `<button class="quiz-opt ${cls}" type="button" data-q="${esc(c.id)}" data-opt="${esc(o.id)}" ${ans ? 'disabled' : ''}>${esc(o.text)}</button>`;
        }).join('')}</div>
        ${ans ? `<div class="quiz-explain"><b>${ans.correct ? 'Correct.' : 'Not this one.'}</b> ${esc(c.explanation)}${!ans.correct && c.distractorExplanations && c.distractorExplanations[ans.chosen] ? ' ' + esc(c.distractorExplanations[ans.chosen]) : ''}</div>` : ''}
      </div>`;
    }).join('');
  }

  if (checksEl) {
    checksEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-q]');
      if (!btn) return;
      const cid = btn.dataset.q, oid = btn.dataset.opt;
      if (cheques[cid]) return;
      const c = checks.find((x) => x.id === cid);
      if (!c) return;
      const correct = oid === c.correctOptionId;
      cheques[cid] = { chosen: oid, correct, ts: Date.now() };
      updateStore((s) => {
        const cur = s.lessons[lesson.id] || { started: true, done: false, checks: {} };
        s.lessons[lesson.id] = { ...cur, started: true, checks: { ...(cur.checks || {}), [cid]: { chosen: oid, correct, ts: Date.now() } } };
      });
      logEvent({ type: 'question_answered', objectId: `q:${c.id}`, concepts, correct, difficulty: lesson.level === 'advanced' ? 3 : lesson.level === 'intermediate' ? 2 : 1, meta: { lesson: lesson.id, check: c.id } });
      renderChecks();
      focusEl(`.lo-check[data-check="${cid}"]`, checksEl);
      if (allAnswered()) markComplete();
      else renderFooter();
    });
    renderChecks();
  }
  renderFooter();

  container.querySelectorAll('[data-toc]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const target = container.querySelector('#sec-' + CSS.escape(a.dataset.toc));
    if (target) target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }));
}

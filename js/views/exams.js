// Assessment Centre: question bank hub, practice mode, timed examination and reports (#/exams).
import {
  loadQuestions, filterQuestions, buildSession, timeLimitSeconds, optionOrderFor, gradeQuestion,
  correctAnswerText, answerText, optionFeedback, summarizeSession, QUESTION_TYPES, EXAM_MODES
} from '../core/exams.js';
import { SYSTEMS, conceptTitle } from '../core/concepts.js';
import { getStore, updateStore, logEvent } from '../core/store.js';
import { scheduleMissedQuestion } from '../core/cards.js';
import { esc, icon, toast, bindRetry, focusEl } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

const DIFF_LABEL = { 1: 'Foundation', 2: 'Intermediate', 3: 'Advanced' };
const MISSING = '<div class="panel" style="max-width:640px;margin:40px auto"><h2>Could not load the question bank</h2><p class="muted" style="margin:8px 0 14px">Check your connection and try again. Everything else in MedMove still works.</p><button class="btn btn-primary" id="retryLoad" type="button">Try again</button></div>';
const CONF_LABELS = { 1: 'Completely unsure', 2: 'Somewhat unsure', 3: 'Fairly confident', 4: 'Very confident' };

const fmtClock = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};
const fmtSecs = (sec) => (sec < 60 ? sec + ' s' : Math.floor(sec / 60) + ' min ' + (sec % 60 ? (sec % 60) + ' s' : '').trim());

export async function renderExams(container) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading the question bank...</p></div>';
  let data;
  try { data = await loadQuestions(); } catch { if (location.hash === myHash) { container.innerHTML = MISSING; bindRetry(container, () => renderExams(container)); } return; }
  if (location.hash !== myHash) return;
  const items = data.items;
  const byId = Object.fromEntries(items.map((it) => [it.id, it]));
  const systemsPresent = Array.from(new Set(items.map((it) => it.system)));
  let timerId = null;

  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
  container.addEventListener('medmove:leave', stopTimer, { once: true });

  // ------------------------------------------------------------ hub
  function renderHub() {
    stopTimer();
    const store = getStore();
    const sessions = ((store.exams && store.exams.sessions) || []).filter((s) => s && typeof s === 'object' && Number.isFinite(s.at));
    let mode = 'practice';
    let system = 'all';
    let count = 10;
    const poolSize = (sys) => items.filter((it) => sys === 'all' || it.system === sys).length;

    container.innerHTML = `
      <div class="dx-wrap">
        <div class="intro-top">
          ${crumbHtml([{ label: 'Practise', href: '#/practice', back: true }])}
          <span class="pill pill-info">Assessment Centre</span>
          <span class="pill pill-good">Works offline</span>
        </div>
        <div class="section-head">
          <div class="eyebrow">Check what you actually know</div>
          <h1 class="page-title">Assessment Centre</h1>
          <p class="muted">${items.length} original questions across ${systemsPresent.length} systems, every one with an explanation for the answer and for each wrong option. Practise with feedback or sit a timed paper. Draft content, not clinically reviewed.</p>
        </div>

        <div class="ex-grid">
          <section class="panel ex-config" aria-label="Start an assessment">
            <div class="panel-title">Set up an assessment</div>
            <div class="ex-modes" role="radiogroup" aria-label="Assessment mode">
              ${Object.values(EXAM_MODES).map((m) => `<button class="ex-mode ${m.id === mode ? 'active' : ''}" type="button" role="radio" aria-checked="${m.id === mode}" data-mode="${m.id}"><b>${esc(m.name)}</b><span>${esc(m.blurb)}</span></button>`).join('')}
            </div>
            <div class="ex-opts-row">
              <label class="ex-field"><span class="muted">Topic</span>
                <select id="exSystem" aria-label="Choose a system">
                  <option value="all">All systems (${items.length})</option>
                  ${systemsPresent.map((s) => `<option value="${s}">${esc(SYSTEMS[s].name)} (${poolSize(s)})</option>`).join('')}
                </select>
              </label>
              <label class="ex-field"><span class="muted">Questions</span>
                <select id="exCount" aria-label="Number of questions">
                  ${[10, 20, 30, 40].map((n) => `<option value="${n}" ${n === count ? 'selected' : ''}>${n}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="gexp-foot"><button class="btn btn-primary" id="exStart" type="button">${icon('play', 14)} <span id="exStartLabel"></span></button></div>
            <p class="muted lo-side-note" id="exNote"></p>
          </section>

          <section class="panel" aria-label="Question bank">
            <div class="panel-title">The question bank</div>
            <div class="ex-bank" id="exBank">
              ${systemsPresent.map((s) => `<div class="ex-bank-row"><span class="pill" style="border-color:${SYSTEMS[s].color};color:${SYSTEMS[s].color}">${esc(SYSTEMS[s].name)}</span><b>${poolSize(s)}</b></div>`).join('')}
            </div>
            <div class="lab-concept-row" style="margin-top:10px">${Object.values(QUESTION_TYPES).map((t) => `<span class="pill">${esc(t.name)}: ${items.filter((i) => i.type === t.id).length}</span>`).join('')}</div>
          </section>
        </div>

        <section class="panel" style="margin-top:14px" aria-label="Recent sessions">
          <div class="panel-title">Your recent sessions</div>
          ${sessions.length ? `<div class="ex-history">${sessions.slice().reverse().map((s) => `<div class="ex-history-row"><span>${new Date(s.at).toLocaleDateString()} · ${esc((EXAM_MODES[s.mode] || {}).name || s.mode)} · ${s.total} questions</span><b>${s.correct}/${s.total} (${s.percent}%)</b></div>`).join('')}</div>` : '<p class="muted lo-side-note">No sessions yet. Start with a 10-question practice paper on any topic.</p>'}
        </section>
        <p class="lo-note muted">A short paper is a rough check of the topics it covers, not a measure of clinical competence. All questions are draft study material with cited sources; none has been clinically reviewed.</p>
      </div>`;

    const sysSel = container.querySelector('#exSystem');
    const cntSel = container.querySelector('#exCount');
    const startBtn = container.querySelector('#exStart');
    const startLabel = container.querySelector('#exStartLabel');
    const noteEl = container.querySelector('#exNote');

    function syncStart() {
      const pool = poolSize(system);
      const n = Math.min(count, pool);
      startBtn.disabled = pool === 0;
      startLabel.textContent = mode === 'practice' ? `Start practice (${n} question${n === 1 ? '' : 's'})` : `Start timed exam (${n} min)`;
      noteEl.textContent = mode === 'practice'
        ? 'Immediate feedback, one explanation per option, optional hints and confidence rating.'
        : `One minute per question. No feedback until you submit. ${n === count ? '' : `Only ${pool} questions exist for this topic, so the paper will have ${n}.`}`;
    }
    container.querySelectorAll('.ex-mode').forEach((b) => b.addEventListener('click', () => {
      mode = b.dataset.mode;
      container.querySelectorAll('.ex-mode').forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-checked', x === b); });
      syncStart();
    }));
    sysSel.addEventListener('change', () => { system = sysSel.value; syncStart(); });
    cntSel.addEventListener('change', () => { count = Number(cntSel.value); syncStart(); });
    startBtn.addEventListener('click', () => startSession(mode, system, Math.min(count, poolSize(system))));
    syncStart();
  }

  // ------------------------------------------------------------ session
  function startSession(mode, system, count) {
    const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) & 0x7fffffff;
    const order = buildSession(items, { system, count, seed });
    if (!order.length) return;
    const limit = timeLimitSeconds(order.length);
    const session = {
      id: 'ex' + Date.now(), mode, system, order, idx: 0,
      raw: {}, responses: {}, flags: new Set(), revealed: new Set(),
      startedAt: Date.now(), limit, endsAt: mode === 'timed' ? Date.now() + limit * 1000 : null,
      sel: null, numVal: '', textVal: '', hintShown: false, checked: false,
      confidence: ''
    };
    if (mode === 'practice') renderPractice(session); else renderTimed(session);
  }

  function questionHead(item, n, total) {
    const sys = SYSTEMS[item.system] || { name: item.system, color: 'var(--blue)' };
    return `<div class="dx-card-head">
      <span class="pill">Question ${n} of ${total}</span>
      <span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
      <span class="pill">${esc(DIFF_LABEL[item.difficulty] || '')}</span>
      <span class="pill">${esc((QUESTION_TYPES[item.type] || {}).name || item.type)}</span>
    </div>`;
  }

  function answerArea(item, session, locked) {
    const n = session.order.length;
    let html = '';
    if (item.type === 'single_best_answer' || item.type === 'multiple_select') {
      const multi = item.type === 'multiple_select';
      const order = optionOrderFor(item);
      const chosen = session.sel ? (multi ? session.sel : [session.sel]) : [];
      const fb = session.checked && item.concepts ? optionFeedback(item, multi ? (session.sel || []) : session.sel) : null;
      const fbById = fb ? Object.fromEntries(fb.map((f) => [f.id, f])) : {};
      html += `<div class="gexp-opts ex-opts">${order.map((oi) => {
        const o = item.options[oi];
        const isChosen = chosen.includes(o.id);
        let cls = isChosen ? 'sel' : '';
        if (session.checked) cls = fbById[o.id].state === 'correct' ? 'correct' : fbById[o.id].state === 'wrong' ? 'wrong' : fbById[o.id].state === 'missed' ? 'missed' : '';
        return `<button class="quiz-opt ${cls}" type="button" data-opt="${esc(o.id)}" aria-pressed="${isChosen}" ${locked ? 'disabled' : ''}>${esc(o.text)}</button>`;
      }).join('')}</div>`;
      if (multi && !locked) html += '<p class="muted lo-side-note">Select every correct option.</p>';
      if (session.checked && fb) {
        html += `<div class="dx-fb-list">${fb.filter((f) => f.state !== 'neutral' || item.type === 'single_best_answer').map((f) => `<div class="dx-fb ${f.state}"><b>${f.state === 'correct' ? 'Correct' : f.state === 'missed' ? 'Also correct, not chosen' : f.state === 'wrong' ? 'Not this one' : 'Why not'}:</b> ${esc(f.text)}. ${esc(f.explain || '')}</div>`).join('')}</div>`;
      }
    } else if (item.type === 'calculation') {
      html += `<div class="dx-num-row"><label class="sr-only" for="exNum">Your numerical answer</label>
        <input type="number" step="any" inputmode="decimal" id="exNum" class="dx-num" value="${esc(String(session.numVal || ''))}" ${locked ? 'disabled' : ''} placeholder="Your value" />
        ${item.answer && item.answer.unit ? `<span class="muted">${esc(item.answer.unit)}</span>` : ''}</div>`;
    } else if (item.type === 'short_answer') {
      html += `<div class="dx-num-row"><label class="sr-only" for="exText">Your short answer</label>
        <input type="text" id="exText" class="os-input" maxlength="120" value="${esc(String(session.textVal || ''))}" ${locked ? 'disabled' : ''} placeholder="Type your answer" /></div>`;
    }
    return html;
  }

  function explanationBlock(item) {
    const ex = item.explanation || {};
    return `<div class="ex-explain" id="exExplain" tabindex="-1">
      <div class="gexp-result ${item._lastCorrect ? 'good' : 'warn'}"><b>${item._lastCorrect ? 'Correct.' : 'Not quite.'}</b> ${item._lastCorrect ? '' : `The correct answer is: ${esc(correctAnswerText(item))}.`}</div>
      <div class="gexp-explain"><b>Why</b><p>${esc(ex.correct || '')}</p></div>
      <div class="gexp-explain"><b>Concept</b><p>${esc(ex.concept || '')}</p></div>
      <div class="gexp-explain"><b>Common misconception</b><p>${esc(ex.misconception || '')}</p></div>
      <div class="lab-concept-row">${(item.concepts || []).map((c) => `<span class="pill">${esc(conceptTitle(c))}</span>`).join('')}</div>
    </div>`;
  }

  function confidenceSelect(val) {
    return `<label class="ex-conf"><span class="muted">How sure are you?</span>
      <select id="exConf" aria-label="Confidence">
        <option value="">Skip</option>
        ${[1, 2, 3, 4].map((n) => `<option value="${n}" ${String(val) === String(n) ? 'selected' : ''}>${CONF_LABELS[n]}</option>`).join('')}
      </select></label>`;
  }

  // ------------------------------------------------------------ practice
  function renderPractice(session) {
    stopTimer();
    const item = byId[session.order[session.idx]];
    const n = session.order.length;
    const answeredSoFar = Object.values(session.responses).filter((r) => r.correct).length;
    container.innerHTML = `<div class="dx-wrap">
      <div class="intro-top">
        <button class="btn btn-ghost btn-sm" id="exQuit" type="button">${icon('back', 15)} End practice</button>
        <span class="pill pill-info">Practice · ${esc(session.system === 'all' ? 'All systems' : (SYSTEMS[session.system] || {}).name || session.system)}</span>
        <span class="pill pill-good">${answeredSoFar} correct so far</span>
      </div>
      <div class="panel ex-q-card">
        <div class="ex-q" data-qid="${esc(item.id)}">
          ${questionHead(item, session.idx + 1, n)}
          ${item.vignette ? `<p class="ex-vignette">${esc(item.vignette)}</p>` : ''}
          <h1 class="ex-question" tabindex="-1">${esc(item.question)}</h1>
          <div id="exAnswer">${answerArea(item, session, session.checked)}</div>
          ${session.checked
            ? explanationBlock(item)
            : `${session.hintShown && (item.hints || []).length ? `<div class="gexp-hints"><p><b>Hint.</b> ${esc(item.hints[0])}</p></div>` : ''}
               ${confidenceSelect(session.confidence)}
               <div class="gexp-foot">
                 ${(item.hints || []).length ? '<button class="btn btn-amber btn-sm" id="exHint" type="button">Show hint</button>' : ''}
                 <button class="btn btn-primary btn-sm" id="exCheck" type="button" disabled>Check answer</button>
               </div>`}
          ${session.checked ? `<div class="gexp-foot"><button class="btn btn-primary btn-sm" id="exNext" type="button">${session.idx + 1 < n ? 'Next question' : 'See report'} ${icon('arrow', 14)}</button></div>` : ''}
        </div>
      </div>
      <p class="lo-note muted">Draft study content, not clinically reviewed. Practice feedback is for learning only.</p>
    </div>`;

    const answerEl = container.querySelector('#exAnswer');
    const checkBtn = container.querySelector('#exCheck');
    const syncCheck = () => {
      if (!checkBtn) return;
      const has = item.type === 'calculation' ? String(session.numVal || '').trim() !== ''
        : item.type === 'short_answer' ? String(session.textVal || '').trim() !== ''
        : session.sel !== null && !(Array.isArray(session.sel) && !session.sel.length);
      checkBtn.disabled = !has;
    };
    const bindAnswer = () => {
      answerEl.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => {
        if (session.checked) return;
        const oid = b.dataset.opt;
        if (item.type === 'multiple_select') { const cur = new Set(Array.isArray(session.sel) ? session.sel : []); if (cur.has(oid)) cur.delete(oid); else cur.add(oid); session.sel = Array.from(cur); }
        else session.sel = oid;
        answerEl.innerHTML = answerArea(item, session, false);
        bindAnswer();
        syncCheck();
        focusEl(`[data-opt="${oid}"]`, answerEl);
      }));
      const num = answerEl.querySelector('#exNum');
      if (num) num.addEventListener('input', () => { session.numVal = num.value; syncCheck(); });
      const txt = answerEl.querySelector('#exText');
      if (txt) txt.addEventListener('input', () => { session.textVal = txt.value; syncCheck(); });
    };
    bindAnswer();
    syncCheck();
    const conf = container.querySelector('#exConf');
    if (conf) conf.addEventListener('change', () => { session.confidence = conf.value; });
    const hintBtn = container.querySelector('#exHint');
    if (hintBtn) hintBtn.addEventListener('click', () => { session.hintShown = true; renderPractice(session); });
    if (checkBtn) checkBtn.addEventListener('click', () => {
      const response = item.type === 'calculation' ? session.numVal.trim() : item.type === 'short_answer' ? session.textVal.trim() : session.sel;
      const g = gradeQuestion(item, response);
      session.responses[item.id] = { response, correct: g.correct, confidence: session.confidence ? Number(session.confidence) : undefined };
      item._lastCorrect = g.correct;
      session.checked = true;
      if (!g.correct) scheduleMissedQuestion(item);
      logEvent({ type: 'question_answered', objectId: `q:${item.id}`, concepts: item.concepts || [], objectives: item.objectives || [], correct: g.correct, confidence: session.confidence ? Number(session.confidence) : undefined, difficulty: item.difficulty, meta: { exam: 'practice', session: session.id, system: item.system } });
      renderPractice(session);
      focusEl('#exExplain', container);
    });
    const nextBtn = container.querySelector('#exNext');
    if (nextBtn) nextBtn.addEventListener('click', () => {
      session.checked = false;
      session.sel = null; session.numVal = ''; session.textVal = ''; session.hintShown = false; session.confidence = '';
      if (session.idx + 1 < n) { session.idx += 1; renderPractice(session); focusEl('#exAnswer .quiz-opt, #exAnswer #exNum, #exAnswer #exText', container); }
      else finishSession(session);
    });
    container.querySelector('#exQuit').addEventListener('click', () => { stopTimer(); renderHub(); });
  }

  // ------------------------------------------------------------ timed
  function renderTimed(session) {
    const item = byId[session.order[session.idx]];
    const n = session.order.length;
    // Restore whatever the candidate already entered for this question.
    const saved = session.raw[item.id];
    if (item.type === 'multiple_select') session.sel = Array.isArray(saved) ? saved : [];
    else if (item.type === 'single_best_answer') session.sel = saved || null;
    else session.sel = null;
    session.numVal = item.type === 'calculation' && saved !== undefined ? String(saved) : '';
    session.textVal = item.type === 'short_answer' && saved !== undefined ? String(saved) : '';
    const left = Math.max(0, Math.round((session.endsAt - Date.now()) / 1000));
    container.innerHTML = `<div class="dx-wrap">
      <div class="intro-top">
        <span class="pill pill-info">Timed examination</span>
        <span class="pill ${left < 120 ? 'pill-danger' : 'pill-amber'}" id="exTimer" role="timer" aria-live="off">${fmtClock(left)} left</span>
        <span class="pill">${n} questions · 1 min each</span>
      </div>
      <div class="panel ex-nav-panel">
        <div class="panel-title">Questions</div>
        <div class="ex-nav" id="exNav" role="group" aria-label="Jump to question">
          ${session.order.map((qid, i) => {
            const answered = session.raw[qid] !== undefined && !(Array.isArray(session.raw[qid]) && !session.raw[qid].length) && !(typeof session.raw[qid] === 'string' && !session.raw[qid].trim());
            return `<button class="ex-nav-btn ${i === session.idx ? 'cur' : ''} ${answered ? 'done' : ''} ${session.flags.has(qid) ? 'flag' : ''}" type="button" data-nav-q="${i}" aria-label="Question ${i + 1}${answered ? ', answered' : ''}${session.flags.has(qid) ? ', flagged' : ''}">${i + 1}</button>`;
          }).join('')}
        </div>
      </div>
      <div class="panel ex-q-card">
        <div class="ex-q" data-qid="${esc(item.id)}">
          ${questionHead(item, session.idx + 1, n)}
          ${item.vignette ? `<p class="ex-vignette">${esc(item.vignette)}</p>` : ''}
          <h1 class="ex-question" tabindex="-1">${esc(item.question)}</h1>
          <div id="exAnswer">${answerArea(item, session, false)}</div>
          <div class="gexp-foot">
            <button class="btn btn-ghost btn-sm" id="exPrev" type="button" ${session.idx === 0 ? 'disabled' : ''}>${icon('back', 14)} Previous</button>
            <button class="btn btn-amber btn-sm" id="exFlag" type="button" aria-pressed="${session.flags.has(item.id)}">${session.flags.has(item.id) ? 'Flagged for review' : 'Flag for review'}</button>
            <button class="btn btn-ghost btn-sm" id="exNextQ" type="button" ${session.idx + 1 >= n ? 'disabled' : ''}>Next ${icon('arrow', 14)}</button>
            <button class="btn btn-primary btn-sm" id="exSubmit" type="button">Submit exam</button>
          </div>
        </div>
      </div>
      <p class="lo-note muted">Draft study material, not clinically reviewed. No feedback during the paper. Your answers are saved on this device only when you submit.</p>
    </div>`;

    const answerEl = container.querySelector('#exAnswer');
    const save = (val) => { session.raw[item.id] = val; };
    const bindAnswer = () => {
      answerEl.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => {
        const oid = b.dataset.opt;
        if (item.type === 'multiple_select') {
          const cur = new Set(Array.isArray(session.raw[item.id]) ? session.raw[item.id] : []);
          if (cur.has(oid)) cur.delete(oid); else cur.add(oid);
          save(Array.from(cur));
          session.sel = Array.from(cur);
        } else { save(oid); session.sel = oid; }
        answerEl.innerHTML = answerArea(item, session, false);
        bindAnswer();
        refreshNav();
        focusEl(`[data-opt="${oid}"]`, answerEl);
      }));
      const num = answerEl.querySelector('#exNum');
      if (num) num.addEventListener('input', () => { session.numVal = num.value; save(num.value); refreshNav(); });
      const txt = answerEl.querySelector('#exText');
      if (txt) txt.addEventListener('input', () => { session.textVal = txt.value; save(txt.value); refreshNav(); });
    };
    const refreshNav = () => {
      const nav = container.querySelector('#exNav');
      if (!nav) return;
      nav.innerHTML = session.order.map((qid, i) => {
        const v = session.raw[qid];
        const answered = v !== undefined && !(Array.isArray(v) && !v.length) && !(typeof v === 'string' && !v.trim());
        return `<button class="ex-nav-btn ${i === session.idx ? 'cur' : ''} ${answered ? 'done' : ''} ${session.flags.has(qid) ? 'flag' : ''}" type="button" data-nav-q="${i}" aria-label="Question ${i + 1}${answered ? ', answered' : ''}${session.flags.has(qid) ? ', flagged' : ''}">${i + 1}</button>`;
      }).join('');
    };
    bindAnswer();
    container.querySelector('#exNav').addEventListener('click', (e) => {
      const b = e.target.closest('[data-nav-q]');
      if (!b) return;
      session.idx = Number(b.dataset.navQ);
      renderTimed(session);
      focusEl('.ex-q h1', container);
    });
    container.querySelector('#exPrev').addEventListener('click', () => { if (session.idx > 0) { session.idx -= 1; renderTimed(session); focusEl('.ex-q h1', container); } });
    container.querySelector('#exNextQ').addEventListener('click', () => { if (session.idx + 1 < n) { session.idx += 1; renderTimed(session); focusEl('.ex-q h1', container); } });
    container.querySelector('#exFlag').addEventListener('click', () => {
      if (session.flags.has(item.id)) session.flags.delete(item.id); else session.flags.add(item.id);
      renderTimed(session);
      focusEl('#exFlag', container);
    });
    container.querySelector('#exSubmit').addEventListener('click', () => {
      const unanswered = session.order.filter((qid) => {
        const v = session.raw[qid];
        return v === undefined || (Array.isArray(v) && !v.length) || (typeof v === 'string' && !v.trim());
      }).length;
      if (unanswered && !window.confirm(`${unanswered} question${unanswered === 1 ? ' is' : 's are'} unanswered. Submit anyway?`)) return;
      submitTimed(session);
    });

    stopTimer();
    timerId = setInterval(() => {
      const t = container.querySelector('#exTimer');
      if (!t) { stopTimer(); return; }
      const l = Math.max(0, Math.round((session.endsAt - Date.now()) / 1000));
      t.textContent = fmtClock(l) + ' left';
      t.classList.toggle('pill-danger', l < 120);
      if (l <= 0) { stopTimer(); toast('warn', 'Time is up', 'The paper was submitted automatically.'); submitTimed(session); }
    }, 1000);
  }

  function submitTimed(session) {
    stopTimer();
    for (const qid of session.order) {
      const item = byId[qid];
      const response = session.raw[qid] !== undefined ? session.raw[qid] : (item.type === 'multiple_select' ? [] : '');
      const g = gradeQuestion(item, response);
      session.responses[qid] = { response, correct: g.correct };
      if (!g.correct) scheduleMissedQuestion(item);
      logEvent({ type: 'question_answered', objectId: `q:${item.id}`, concepts: item.concepts || [], objectives: item.objectives || [], correct: g.correct, difficulty: item.difficulty, meta: { exam: 'timed', session: session.id, system: item.system } });
    }
    finishSession(session);
  }

  // ------------------------------------------------------------ finish + report
  function finishSession(session) {
    stopTimer();
    const seconds = Math.round((Date.now() - session.startedAt) / 1000);
    const summary = summarizeSession(byId, session.responses, session.order);
    const concepts = Array.from(new Set(session.order.flatMap((qid) => (byId[qid] && byId[qid].concepts) || [])));
    updateStore((s) => {
      const rec = { id: session.id, mode: session.mode, at: Date.now(), total: summary.total, correct: summary.correct, percent: summary.percent, seconds, system: session.system };
      s.exams.sessions = [...(s.exams.sessions || []), rec].slice(-20);
    });
    logEvent({ type: 'quiz_completed', objectId: `exam:${session.id}`, concepts, meta: { mode: session.mode, total: summary.total, correct: summary.correct, percent: summary.percent, seconds } });
    renderReport(session, summary, seconds);
  }

  function renderReport(session, summary, seconds) {
    const modeName = (EXAM_MODES[session.mode] || {}).name || session.mode;
    const sysRows = Object.entries(summary.bySystem).map(([sys, d]) => {
      const pct = d.total ? Math.round((d.correct / d.total) * 100) : 0;
      const info = SYSTEMS[sys] || { name: sys, color: 'var(--blue)' };
      return `<div class="os-domain-row"><div class="os-domain-head"><b>${esc(info.name)}</b><span>${d.correct} / ${d.total} (${pct}%)</span></div><div class="os-bar" aria-hidden="true"><span style="width:${pct}%" class="${pct >= 70 ? 'good' : pct >= 40 ? 'warn' : 'low'}"></span></div></div>`;
    }).join('');
    const review = session.order.map((qid, i) => {
      const item = byId[qid];
      const r = session.responses[qid] || { response: '', correct: false };
      const fb = optionFeedback(item, r.response);
      return `<details class="ex-review" data-review="${esc(qid)}">
        <summary><span class="ex-review-mark ${r.correct ? 'ok' : 'no'}">${r.correct ? '✓' : '✗'}</span> <b>Q${i + 1}.</b> ${esc(item.question.slice(0, 90))}${item.question.length > 90 ? '…' : ''}</summary>
        <div class="ex-review-body">
          ${item.vignette ? `<p class="ex-vignette">${esc(item.vignette)}</p>` : ''}
          <p class="ex-question">${esc(item.question)}</p>
          <p><b>Your answer:</b> ${esc(answerText(item, r.response))}</p>
          <p><b>Correct answer:</b> ${esc(correctAnswerText(item))}</p>
          ${fb.length ? `<div class="dx-fb-list">${fb.filter((f) => f.state !== 'neutral' || item.type === 'single_best_answer').map((f) => `<div class="dx-fb ${f.state}"><b>${f.state === 'correct' ? 'Correct' : f.state === 'missed' ? 'Also correct' : f.state === 'wrong' ? 'Your choice' : 'Why not'}:</b> ${esc(f.text)}. ${esc(f.explain || '')}</div>`).join('')}</div>` : ''}
          <div class="gexp-explain"><b>Why</b><p>${esc((item.explanation || {}).correct || '')}</p></div>
          <div class="gexp-explain"><b>Common misconception</b><p>${esc((item.explanation || {}).misconception || '')}</p></div>
        </div>
      </details>`;
    }).join('');

    container.innerHTML = `<div class="dx-wrap" id="exReport">
      <div class="intro-top">
        <span class="pill pill-info">${esc(modeName)} report</span>
        <span class="pill">${esc(session.system === 'all' ? 'All systems' : (SYSTEMS[session.system] || {}).name || session.system)}</span>
      </div>
      <div class="panel ex-report-head">
        <div class="os-score ${summary.percent >= 60 ? 'pass' : 'fail'}"><b>${summary.percent}%</b><span>${summary.correct} / ${summary.total}</span></div>
        <div>
          <h1 class="page-title" style="margin:0 0 4px">${summary.correct} of ${summary.total} correct</h1>
          <p class="muted">Time: ${esc(fmtSecs(seconds))}${session.mode === 'timed' ? ` of ${esc(fmtSecs(session.limit))} allowed` : ''}.</p>
          <p class="muted lo-side-note">A short paper is a rough check of the topics it covers, not a measure of clinical competence. Questions are draft study material with cited sources; none has been clinically reviewed. Your answers below are logged to your study record.</p>
        </div>
      </div>
      <div class="ex-report-grid">
        <section class="panel">
          <div class="panel-title">By system</div>
          ${sysRows}
        </section>
        <section class="panel">
          <div class="panel-title">Topics to revisit</div>
          ${summary.weakConcepts.length ? `<p class="muted lo-side-note">Concepts where at least half of the questions were missed:</p><div class="lab-concept-row">${summary.weakConcepts.map((c) => `<span class="pill pill-amber">${esc(conceptTitle(c))}${summary.conceptMisses[c] ? ` (${summary.conceptMisses[c]} missed)` : ''}</span>`).join('')}</div>` : '<p class="muted lo-side-note">No concept was missed in at least half of its questions. Well done.</p>'}
          <p class="muted lo-side-note">Missed questions are added to your review queue. <a class="how-link" href="#/plan" style="color:var(--mint);font-weight:650">Open the Study Planner</a> to review them and see what to do next.</p>
        </section>
      </div>
      <section class="panel" style="margin-top:14px">
        <div class="panel-title">Review every question (${summary.missed.length} missed)</div>
        <div class="ex-review-list">${review}</div>
      </section>
      <div class="gexp-foot" style="margin-top:14px">
        <button class="btn btn-primary btn-sm" id="exAgain" type="button">${icon('refresh', 14)} New ${esc(session.mode)} paper</button>
        <a class="btn btn-ghost btn-sm" href="#/plan">Open Study Planner</a>
        <button class="btn btn-ghost btn-sm" id="exHome" type="button">Back to Assessment Centre</button>
      </div>
    </div>`;
    container.querySelector('#exAgain').addEventListener('click', () => startSession(session.mode, session.system, Math.min(session.order.length, items.filter((it) => session.system === 'all' || it.system === session.system).length)));
    container.querySelector('#exHome').addEventListener('click', renderHub);
    toast(summary.percent >= 60 ? 'good' : 'warn', session.mode === 'timed' ? 'Exam submitted' : 'Practice complete', `${summary.correct} of ${summary.total} correct (${summary.percent}%)`);
    focusEl('#exReport h1', container);
  }

  renderHub();
}

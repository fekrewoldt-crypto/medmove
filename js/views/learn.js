import { CASES } from '../data/cases.js';
import { bodySVG, setBodyState, organReport } from '../ui/body.js';
import * as Dka from '../sim/dka.js';
import * as Ana from '../sim/ana.js';
import { getData, recordQuizResult, esc, icon } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

export function renderLearn(container, caseId) {
  if (!Object.prototype.hasOwnProperty.call(CASES, caseId)) { container.innerHTML = '<p>Case not found. <a href="#/">Go home</a></p>'; return; }
  const c = CASES[caseId];
  const learn = c.learn;
  const sim = caseId === 'dka' ? Dka : Ana;
  const base = caseId === 'dka' ? Dka.createDka() : Ana.createAna();
  const report = organReport(caseId, base, sim.derived(base));
  const bodyStates = {};
  for (const [k, v] of Object.entries(report)) bodyStates[k] = v.state;

  let step = 0;
  let playing = false;
  let timer = null;
  let qi = 0;
  let chosen = null;
  const langNow = () => getData().language || 'en';
  // Deterministic option order per question: the correct answer is not always first.
  function optionOrder(qIndex, n) {
    const order = Array.from({ length: n }, (_, i) => i);
    let seed = (caseId === 'dka' ? 17 : 53) + qIndex * 31;
    for (let i = n - 1; i > 0; i--) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const j = seed % (i + 1);
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    return order;
  }
  let correctCount = 0;
  let quizDone = false;
  const best = (getData().quiz[caseId] || {});

  container.innerHTML = `
    <div class="learn-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Case', href: '#/case/${caseId}', back: true }])}
        <span class="pill pill-violet">Disease decoder</span>
        ${best.total ? `<span class="pill pill-good">Quiz best ${best.best}/${best.total}</span>` : ''}
      </div>
      <div class="learn-head">
        <div>
          <div class="eyebrow">Go inside the body</div>
          <h1>${esc(learn.title)}</h1>
          <p class="muted">${esc(learn.sub)}</p>
        </div>
        <a class="btn btn-ghost btn-sm" href="#/room/${caseId}">${icon('steth', 15)} Back to patient</a>
      </div>

      <div class="learn-grid">
        <div>
          <div class="learn-steps" id="steps"></div>
          <div class="learn-play">
            <button class="btn btn-ghost btn-sm" id="prevStep" aria-label="Previous step">${icon('back', 15)}</button>
            <button class="btn btn-primary btn-sm" id="playSteps">${icon('play', 14)} Play</button>
            <button class="btn btn-ghost btn-sm" id="nextStep" aria-label="Next step">${icon('arrow', 15)}</button>
          </div>
          <div class="panel" style="margin-top:18px">
            <div class="panel-title">How treatment breaks the chain</div>
            <div class="tx-map">
              ${learn.treatmentMap.map((t) => `<div class="tx-map-item tone-${t.tone}"><b>${esc(t.name)}</b><span>${esc(t.text)}</span></div>`).join('')}
            </div>
          </div>
        </div>
        <div class="learn-body-card">
          <div id="learnBody">${bodySVG()}</div>
          <div class="learn-metrics" id="learnMetrics"></div>
          <div class="muted" style="text-align:center;font-size:.78rem;margin-top:6px">The highlighted organ is acting at this step.</div>
        </div>
      </div>

      <div class="panel quiz-card" id="quizCard"></div>
    </div>`;

  const stepsEl = container.querySelector('#steps');
  const bodyEl = container.querySelector('#learnBody');
  const playBtn = container.querySelector('#playSteps');
  const quizEl = container.querySelector('#quizCard');

  function paintSteps() {
    stepsEl.innerHTML = learn.steps.map((st, i) =>
      `<button class="learn-step ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}" data-step="${i}">
        <span class="learn-step-num">${i + 1}</span>
        <span>
          <span class="ls-title">${esc(st.title)}</span>
          <div class="ls-text">${esc(st.text)}</div>
          ${langNow() === 'am' ? `<div class="ls-am" lang="am">${esc(st.am)}</div>` : ''}
        </span>
      </button>`).join('');
    const active = learn.steps[step];
    setBodyState(bodyEl, bodyStates, active ? active.organ : null);
    const metEl = container.querySelector('#learnMetrics');
    if (metEl) metEl.innerHTML = active && active.metrics ? active.metrics.map((m) => `<span class="metric-chip">${esc(m)}</span>`).join('') : '';
  }

  function stopPlay() {
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
    playBtn.innerHTML = `${icon('play', 14)} Play`;
  }

  function startPlay() {
    if (playing) { stopPlay(); return; }
    if (step >= learn.steps.length - 1) step = 0;
    playing = true;
    playBtn.innerHTML = 'Pause';
    paintSteps();
    timer = setInterval(() => {
      if (!document.body.contains(stepsEl)) { stopPlay(); return; }
      if (document.hidden) return;
      if (step >= learn.steps.length - 1) { stopPlay(); return; }
      step += 1; paintSteps();
    }, 4200);
  }

  stepsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]');
    if (!b) return;
    stopPlay();
    step = Number(b.dataset.step);
    paintSteps();
  });
  container.querySelector('#prevStep').addEventListener('click', () => { stopPlay(); step = Math.max(0, step - 1); paintSteps(); });
  container.querySelector('#nextStep').addEventListener('click', () => { stopPlay(); step = Math.min(learn.steps.length - 1, step + 1); paintSteps(); });
  playBtn.addEventListener('click', startPlay);

  function renderQuiz() {
    const total = c.quiz.length;
    if (quizDone) {
      const pct = Math.round((correctCount / total) * 100);
      quizEl.innerHTML = `
        <div class="panel-title"><span>Check yourself</span><span class="quiz-progress">Result</span></div>
        <div style="text-align:center;padding:14px 0">
          <div class="score-num" style="font-size:2.4rem">${correctCount}/${total}</div>
          <div class="muted" style="margin:6px 0 14px">${pct === 100 ? 'Perfect. You can teach this case.' : pct >= 60 ? 'Good. Review the missed point in the steps above.' : 'Go back through the steps, then try again.'}</div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" id="retryQuiz">${icon('refresh', 14)} Try again</button>
            <a class="btn btn-primary btn-sm" href="#/case/${caseId === 'dka' ? 'ana' : 'dka'}">Next case ${icon('arrow', 14)}</a>
            <a class="btn btn-ghost btn-sm" href="#/">All cases</a>
          </div>
        </div>`;
      quizEl.querySelector('#retryQuiz').addEventListener('click', () => { qi = 0; chosen = null; correctCount = 0; quizDone = false; renderQuiz(); });
      return;
    }
    const q = c.quiz[qi];
    quizEl.innerHTML = `
      <div class="panel-title"><span>Check yourself</span><span class="quiz-progress">Question ${qi + 1} of ${total} · ${correctCount} correct</span></div>
      <div class="quiz-q">${esc(q.q)}</div>
      <div class="quiz-opts">
        ${optionOrder(qi, q.options.length).map((i) => {
          let cls = '';
          if (chosen !== null) cls = i === q.answer ? 'correct' : i === chosen ? 'wrong' : '';
          return `<button class="quiz-opt ${cls}" data-opt="${i}" ${chosen !== null ? 'disabled' : ''}>${esc(q.options[i])}</button>`;
        }).join('')}
      </div>
      ${chosen !== null ? `<div class="quiz-why"><b>${chosen === q.answer ? 'Correct.' : 'Not quite.'}</b> ${esc(q.why)}</div>
        <div style="margin-top:12px"><button class="btn btn-primary btn-sm" id="nextQ">${qi === total - 1 ? 'See result' : 'Next question'} ${icon('arrow', 14)}</button></div>` : ''}`;
  }

  quizEl.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-opt]');
    if (opt && chosen === null) {
      chosen = Number(opt.dataset.opt);
      if (chosen === c.quiz[qi].answer) correctCount++;
      renderQuiz();
      return;
    }
    if (e.target.closest('#nextQ')) {
      if (qi === c.quiz.length - 1) {
        quizDone = true;
        recordQuizResult(caseId, correctCount, c.quiz.length);
      } else {
        qi++; chosen = null;
      }
      renderQuiz();
    }
  });

  function onLang() {
    if (!document.body.contains(stepsEl)) { window.removeEventListener('medmove:lang', onLang); return; }
    paintSteps();
  }
  window.addEventListener('medmove:lang', onLang);

  paintSteps();
  renderQuiz();
}

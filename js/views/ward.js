// Daily Ward Round view (#/ward): one deterministic five-call round per calendar day.
// Built from the real question bank and the shared ward core, so it works offline, feeds the same
// mastery store as the Assessment Centre, and shows the same round in every tab on the same day.
import { SYSTEMS, SUBJECTS, conceptTitle } from '../core/concepts.js';
import { getStore, updateStore, logEvent } from '../core/store.js';
import { loadQuestions } from '../core/exams.js';
import {
  WARD_PENALTY, OUTCOMES, buildWardRound, localDateKey, stabilityFor, wardDays, wardStreak, bestStreak,
  shareText, msUntilNextRound, formatCountdown
} from '../core/ward.js';
import { esc, icon, toast } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

const TONE_PILL = { good: 'pill-good', warn: 'pill-warn', bad: 'pill-danger' };

function prettyDate(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  try {
    return dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  } catch { return dateKey; }
}

function sysOf(id) {
  return SYSTEMS[id] || { id, name: id, color: 'var(--blue)' };
}

function meterHtml(stab) {
  const oc = stab.outcome;
  return `<div class="wd-meter tone-${oc.tone}" role="img" aria-label="Patient stability ${stab.value} percent, ${esc(oc.label)}">
    <div class="wd-meter-top"><span class="wd-meter-label">Patient stability</span><span class="wd-meter-val">${stab.value}%</span><span class="wd-meter-state">${esc(oc.label)}</span></div>
    <div class="wd-meter-track"><div class="wd-meter-fill" style="width:${stab.value}%"></div></div>
  </div>`;
}

function pipsHtml(answers, n, active = true) {
  let h = '';
  for (let i = 0; i < n; i++) {
    const a = answers[i];
    const cls = a ? (a.correct ? 'ok' : 'miss') : (active && i === answers.length ? 'now' : 'todo');
    h += `<span class="wd-pip ${cls}"></span>`;
  }
  const right = answers.filter((a) => a.correct).length;
  return `<div class="wd-pips" role="img" aria-label="${right} of ${answers.length} calls right, ${answers.length - right} missed">${h}</div>`;
}

export async function renderWard(container) {
  const dateKey = localDateKey();
  let bank;
  try {
    bank = await loadQuestions();
  } catch (err) {
    container.innerHTML = `<div class="dx-wrap wd-wrap"><div class="panel lo-loading"><h2>Today's ward could not be loaded</h2>
      <p class="muted" style="margin:8px 0 14px">${esc(String(err && err.message ? err.message : err))}</p>
      <button class="btn btn-primary" id="wdRetry" type="button">Try again</button></div></div>`;
    const btn = container.querySelector('#wdRetry');
    if (btn) btn.addEventListener('click', () => renderWard(container));
    return;
  }
  if (!location.hash.startsWith('#/ward')) return;

  const round = buildWardRound(bank.items, dateKey);
  const theme = round.theme;
  const n = round.items.length;
  if (!n) {
    container.innerHTML = `<div class="dx-wrap wd-wrap"><div class="panel lo-loading"><h2>No calls on today's ward</h2>
      <p class="muted" style="margin:8px 0 14px">The question bank has no single-best-answer items right now. Try the Assessment Centre instead.</p>
      <a class="btn btn-primary" href="#/exams">Open Assessment Centre</a></div></div>`;
    return;
  }
  const byId = new Map(round.items.map((it) => [it.id, it]));

  let phase = wardDays(getStore())[dateKey] ? 'result' : 'lobby';
  let idx = 0;
  let picked = null;
  let answers = [];
  let record = wardDays(getStore())[dateKey] || null;
  let startedAt = 0;
  let seq = 0; // guards async repaints if the learner leaves

  container.innerHTML = `<div class="dx-wrap wd-wrap">
    <div class="intro-top">
      ${crumbHtml([{ label: 'Practise', href: '#/practice', back: true }])}
      <span class="pill pill-info">Daily Ward Round</span>
      <span class="pill pill-good">Works offline</span>
    </div>
    <div class="section-head">
      <div class="eyebrow">One shift a day</div>
      <h1 class="page-title">Daily Ward Round</h1>
      <p class="muted">Round #${round.round} · ${esc(prettyDate(dateKey))} · ${esc(theme.name)} ward. Five bedside calls to keep your patient stable. A new ward every day, the same calls on every device that day, and everything works offline.</p>
    </div>
    <div class="wd-top" id="wdTop"></div>
    <div id="wdStage"></div>
    <p class="lo-note muted">Today's round is fixed by the date and drawn from the same 40-question bank as the Assessment Centre. Every call you answer is logged to your study record, so the Study Planner and Concept Map move with it. One record per day: finishing today's round is what keeps your streak going.</p>
  </div>`;

  const topEl = container.querySelector('#wdTop');
  const stageEl = container.querySelector('#wdStage');

  function currentStreak() { return wardStreak(wardDays(getStore()), dateKey); }

  function topHtml() {
    const streak = currentStreak();
    const best = bestStreak(wardDays(getStore()));
    return `<div class="wd-top-row">
      <span class="pill wd-theme" style="border-color:${theme.color};color:${theme.color}">Today's ward: ${esc(theme.name)}</span>
      <span class="wd-top-stat">${icon('bolt', 14)} ${streak ? `${streak}-day streak` : 'No streak yet'}${best ? ` · best ${best}` : ''}</span>
      ${phase === 'result' ? `<span class="wd-top-stat">${icon('clock', 14)} Next round in ${esc(formatCountdown(msUntilNextRound()))}</span>` : ''}
    </div>`;
  }

  function lobbyHtml() {
    const systems = round.items.map((it) => sysOf(it.system));
    const firstStreak = currentStreak();
    return `<div class="panel wd-intro">
      <div class="wd-intro-grid">
        <div>
          <div class="eyebrow" style="color:${theme.color}">Round #${round.round} · ${esc(theme.name)} ward</div>
          <h2 class="wd-title" id="wdLobbyTitle" tabindex="-1">Five calls to keep your patient stable</h2>
          <p class="muted">You are on the ${esc(theme.name)} ward today. Two calls come from this ward and three from across the hospital. Each call is a single best answer: a right call holds the line, a wrong call drops patient stability by ${WARD_PENALTY}. No hints and no going back.</p>
          <div class="wd-mix" aria-label="Today's calls come from these wards">${systems.map((s) => `<span class="wd-mix-pill" style="border-color:${s.color};color:${s.color}">${esc(s.name)}</span>`).join('')}</div>
          <div class="wd-actions">
            <button class="btn btn-primary" id="wdStart" type="button">Start today's round ${icon('arrow', 15)}</button>
            <span class="muted wd-small">About 3 minutes · ${firstStreak ? `a ${firstStreak}-day streak on the line` : 'start a streak today'}</span>
          </div>
        </div>
        <div class="wd-intro-meter">
          ${meterHtml(stabilityFor([]))}
          ${pipsHtml([], n, false)}
          <p class="muted wd-small">Stability starts at 100%. It stays there when every call is right.</p>
        </div>
      </div>
    </div>`;
  }

  function playHtml() {
    const it = round.items[idx];
    const sys = sysOf(it.system);
    const order = round.optionOrders[it.id] || it.options.map((o) => o.id);
    const optById = new Map(it.options.map((o) => [o.id, o]));
    const stab = stabilityFor(answers);
    const fb = picked ? (picked.correct
      ? { cls: 'good', head: `${icon('check', 16)} Right call`, text: 'Stability held.' }
      : { cls: 'bad', head: `${icon('close', 16)} Near miss`, text: `Stability fell to ${stab.value}%.` }) : null;
    const correctId = it.answer;
    const correctOpt = optById.get(correctId);
    const chosenOpt = picked ? optById.get(picked.choice) : null;
    const exp = it.explanation && typeof it.explanation === 'object' ? it.explanation : { correct: typeof it.explanation === 'string' ? it.explanation : '' };
    const opts = order.map((oid, i) => {
      const o = optById.get(oid);
      let cls = 'wd-opt';
      if (picked) {
        if (oid === correctId) cls += ' correct';
        else if (oid === picked.choice) cls += ' wrong';
        else cls += ' faded';
      }
      return `<button class="${cls}" type="button" data-opt="${esc(oid)}"${picked ? ' disabled' : ''}>
        <span class="wd-opt-key">${String.fromCharCode(65 + i)}</span><span class="wd-opt-text">${esc(o.text)}</span>
        ${picked && oid === correctId ? `<span class="wd-opt-mark" aria-hidden="true">${icon('check', 16)}</span>` : ''}
        ${picked && oid === picked.choice && oid !== correctId ? `<span class="wd-opt-mark" aria-hidden="true">${icon('close', 16)}</span>` : ''}
      </button>`;
    }).join('');
    return `<div class="wd-play" data-qid="${esc(it.id)}">
      <div class="wd-play-head">
        <span class="wd-step">Call ${idx + 1} of ${n}</span>
        ${pipsHtml(answers, n)}
      </div>
      ${meterHtml(stab)}
      <div class="panel wd-card">
        <div class="wd-card-meta">
          <span class="pill wd-sys" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
          <span class="wd-topic">${esc(SUBJECTS[it.subject] || it.subject || '')}${it.concepts && it.concepts[0] ? ' · ' + esc(conceptTitle(it.concepts[0])) : ''}</span>
        </div>
        ${it.vignette ? `<p class="wd-vig">${esc(it.vignette)}</p>` : ''}
        <h2 class="wd-q" id="wdQ" tabindex="-1">${esc(it.question)}</h2>
        <div class="wd-opts" role="group" aria-label="Choose the single best answer">${opts}</div>
        ${picked ? `<div class="wd-feedback ${fb.cls}" role="status" aria-live="polite">
          <div class="wd-fb-head">${fb.head}<span class="wd-fb-sub">${esc(fb.text)}</span></div>
          <p><b>Correct answer:</b> ${esc(correctOpt ? correctOpt.text : String(correctId))}</p>
          ${exp.correct ? `<p>${esc(exp.correct)}</p>` : ''}
          ${picked.correct ? '' : (chosenOpt && chosenOpt.explain ? `<p class="wd-misc"><b>Your pick:</b> ${esc(chosenOpt.explain)}</p>` : '')}
          ${exp.misconception ? `<p class="wd-misc"><b>Watch out:</b> ${esc(exp.misconception)}</p>` : ''}
          <div class="wd-actions">
            <button class="btn btn-primary" id="wdNext" type="button">${idx + 1 >= n ? 'See the outcome' : 'Next call'} ${icon('arrow', 15)}</button>
          </div>
        </div>` : ''}
      </div>
    </div>`;
  }

  function resultHtml(rec) {
    const oc = OUTCOMES[rec.outcome] || OUTCOMES.guarded;
    const squares = rec.answers.length ? rec.answers : Array.from({ length: rec.total }, (_, i) => ({ correct: i < rec.correct }));
    const streak = currentStreak();
    const text = shareText({ ...rec, answers: squares }, streak);
    return `<div class="panel wd-result tone-${oc.tone}">
        <div class="wd-result-head">
          <div>
            <span class="pill ${TONE_PILL[oc.tone]}">${esc(oc.label)}</span>
            <h2 class="wd-title" id="wdResTitle" tabindex="-1">${rec.correct} of ${rec.total} calls right</h2>
            <p class="muted">${esc(oc.blurb)}</p>
          </div>
          <div class="wd-result-meter">
            ${meterHtml({ value: rec.stability, outcome: oc })}
            ${pipsHtml(squares, rec.total, false)}
          </div>
        </div>
        <div class="wd-stats">
          <div><span>Stability</span><b>${rec.stability}%</b></div>
          <div><span>Accuracy</span><b>${rec.percent}%</b></div>
          <div><span>Streak</span><b>${streak} day${streak === 1 ? '' : 's'}</b></div>
          <div><span>Best streak</span><b>${bestStreak(wardDays(getStore()))} day${bestStreak(wardDays(getStore())) === 1 ? '' : 's'}</b></div>
        </div>
        <div class="wd-actions wd-share-row">
          <button class="btn btn-primary" id="wdCopy" type="button">${icon('share', 15)} Copy result</button>
          <span class="muted wd-small">Next round in ${esc(formatCountdown(msUntilNextRound()))}</span>
        </div>
        <pre class="wd-share-text" id="wdShareText" aria-label="Share text">${esc(text)}</pre>
      </div>
      <div class="panel wd-review">
        <div class="panel-title">Review today's calls</div>
        ${round.items.map((it) => {
          const a = rec.answers.find((x) => x.qid === it.id) || null;
          const right = Boolean(a && a.correct);
          const sys = sysOf(it.system);
          const optById = new Map(it.options.map((o) => [o.id, o]));
          const correctOpt = optById.get(it.answer);
          const chosenOpt = a ? optById.get(a.choice) : null;
          const exp = it.explanation && typeof it.explanation === 'object' ? it.explanation : { correct: typeof it.explanation === 'string' ? it.explanation : '' };
          return `<details class="wd-rev"${right ? '' : ' open'}>
            <summary>
              <span class="wd-pip ${a ? (right ? 'ok' : 'miss') : 'todo'}" aria-hidden="true"></span>
              <span class="wd-rev-q">${esc(it.question)}</span>
              <span class="wd-rev-tag ${right ? 'ok' : 'miss'}">${a ? (right ? 'Right' : 'Missed') : 'Not recorded'}</span>
            </summary>
            <div class="wd-rev-body">
              <div class="wd-card-meta"><span class="pill wd-sys" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span><span class="wd-topic">${esc(conceptTitle(it.concepts[0] || ''))}</span></div>
              ${it.vignette ? `<p class="wd-vig">${esc(it.vignette)}</p>` : ''}
              <p class="wd-rev-line"><b>Your answer:</b> ${a ? esc(chosenOpt ? chosenOpt.text : a.choice || '(none)') : '(not recorded)'}</p>
              <p class="wd-rev-line"><b>Correct answer:</b> ${esc(correctOpt ? correctOpt.text : String(it.answer))}</p>
              ${exp.correct ? `<p class="muted">${esc(exp.correct)}</p>` : ''}
              ${!right && chosenOpt && chosenOpt.explain ? `<p class="wd-misc"><b>Your pick:</b> ${esc(chosenOpt.explain)}</p>` : ''}
              ${exp.misconception ? `<p class="wd-misc"><b>Watch out:</b> ${esc(exp.misconception)}</p>` : ''}
            </div>
          </details>`;
        }).join('')}
      </div>`;
  }

  function paint(focusSel) {
    const my = ++seq;
    topEl.innerHTML = topHtml();
    stageEl.innerHTML = phase === 'lobby' ? lobbyHtml() : phase === 'play' ? playHtml() : resultHtml(record);
    if (my !== seq) return;
    if (focusSel) {
      const el = stageEl.querySelector(focusSel);
      if (el) { try { el.focus({ preventScroll: false }); } catch { el.focus(); } }
    }
  }

  function start() {
    phase = 'play'; idx = 0; picked = null; answers = []; startedAt = Date.now();
    paint('#wdQ');
  }

  function finish() {
    const stab = stabilityFor(answers);
    const total = answers.length;
    const percent = total ? Math.round((stab.correct / total) * 100) : 0;
    const now = Date.now();
    record = {
      round: round.round, theme: theme.id, correct: stab.correct, total, percent,
      stability: stab.value, outcome: stab.outcome.id,
      answers: answers.map((a) => ({ qid: a.qid, choice: a.choice, correct: a.correct })),
      ts: now, seconds: Math.max(0, Math.round((now - startedAt) / 1000))
    };
    updateStore((s) => {
      if (!s.ward || typeof s.ward !== 'object' || Array.isArray(s.ward)) s.ward = {};
      if (!s.ward.days || typeof s.ward.days !== 'object' || Array.isArray(s.ward.days)) s.ward.days = {};
      s.ward.days[dateKey] = record;
    });
    const concepts = Array.from(new Set(answers.flatMap((a) => (byId.get(a.qid) || {}).concepts || [])));
    logEvent({
      type: 'quiz_completed', objectId: `ward:${dateKey}`, concepts,
      meta: { mode: 'ward', round: round.round, theme: theme.id, total, correct: stab.correct, percent, stability: stab.value, outcome: stab.outcome.id, seconds: record.seconds }
    });
    phase = 'result';
    paint('#wdResTitle');
  }

  stageEl.addEventListener('click', (e) => {
    if (e.target.closest('#wdStart')) { start(); return; }
    const opt = e.target.closest('.wd-opt');
    if (opt && !picked) {
      const it = round.items[idx];
      const choice = opt.dataset.opt;
      const correct = choice === it.answer;
      picked = { choice, correct };
      answers.push({ qid: it.id, choice, correct });
      logEvent({
        type: 'question_answered', objectId: `q:${it.id}`, concepts: it.concepts || [], objectives: it.objectives || [],
        correct, difficulty: it.difficulty,
        meta: { source: 'ward', round: round.round, day: dateKey, system: it.system }
      });
      paint('#wdNext');
      return;
    }
    if (e.target.closest('#wdNext')) {
      if (idx + 1 >= n) { finish(); return; }
      idx += 1; picked = null;
      paint('#wdQ');
      return;
    }
    if (e.target.closest('#wdCopy')) {
      const squares = record.answers.length ? record.answers : Array.from({ length: record.total }, (_, i) => ({ correct: i < record.correct }));
      const text = shareText({ ...record, answers: squares }, currentStreak());
      const copy = async () => {
        try { await navigator.clipboard.writeText(text); toast('good', 'Result copied', 'Paste it in your class group chat.'); }
        catch { toast('warn', 'Could not copy automatically', 'Select the share text below and copy it.'); }
      };
      copy();
    }
  });

  paint(phase === 'lobby' ? '#wdLobbyTitle' : phase === 'result' ? '#wdResTitle' : '#wdQ');
}

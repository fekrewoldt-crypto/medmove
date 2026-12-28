import { createHeart, derivedHeart, applyHeartAction, setHeartParam, HEART_ACTIONS, HEART_CHALLENGES } from '../sim/heart.js';
import { askAI } from '../ai.js';
import { getData, setData, esc, toast, icon } from '../utils.js';
import { vizPalette, FONT } from '../core/viz.js';
import { crumbHtml } from '../data/catalog.js';

const SLIDERS = [
  { key: 'hr', label: 'Heart rate', min: 35, max: 190, step: 1, fmt: (v) => Math.round(v) + ' bpm' },
  { key: 'contractility', label: 'Contractility', min: 0.25, max: 2.2, step: 0.05, fmt: (v) => Number(v).toFixed(2) },
  { key: 'preload', label: 'Preload (volume)', min: 0.25, max: 1.7, step: 0.05, fmt: (v) => Number(v).toFixed(2) },
  { key: 'afterload', label: 'Afterload (resistance)', min: 0.45, max: 1.9, step: 0.05, fmt: (v) => Number(v).toFixed(2) }
];

const PRESET_TONE = { adrenaline: '', dobutamine: '', atropine: '', adenosine: '', noradrenaline: '', propranolol: 'amber', nitroglycerin: 'blue', fluids: 'blue', bleed: 'danger', exercise: 'violet' };

function ecgWave(p) {
  if (p < 0.08) return 0;
  if (p < 0.16) return 0.12 * Math.sin(((p - 0.08) / 0.08) * Math.PI);
  if (p < 0.20) return 0;
  if (p < 0.22) return -0.15 * ((p - 0.20) / 0.02);
  if (p < 0.26) return -0.15 + 1.2 * ((p - 0.22) / 0.04);
  if (p < 0.30) return 1.05 - 1.5 * ((p - 0.26) / 0.04);
  if (p < 0.33) return -0.45 + 0.45 * ((p - 0.30) / 0.03);
  if (p < 0.42) return 0;
  if (p < 0.58) return 0.25 * Math.sin(((p - 0.42) / 0.16) * Math.PI);
  return 0;
}

function pressureWave(p) {
  if (p < 0.10) return 0;
  if (p < 0.22) { const t = (p - 0.10) / 0.12; return 1 - Math.pow(1 - t, 3); }
  if (p < 0.55) { const t = (p - 0.22) / 0.33; return 1 - 0.52 * t; }
  if (p < 0.72) { const t = (p - 0.55) / 0.17; return 0.48 + 0.07 * Math.sin(t * Math.PI); }
  const t = (p - 0.72) / 0.28; return 0.48 * (1 - t);
}

function heartFallback(s, d) {
  let mech = 'You changed the circulation. Cardiac output is ' + d.co + ' L/min and MAP is ' + d.map + ' mmHg.';
  if (/fluid|blood loss/i.test(s.lastAction)) mech = 'Preload is ' + s.preload.toFixed(2) + '. Stroke volume follows preload through the Frank-Starling mechanism: more venous return stretches the ventricle, so it contracts harder and ejects more blood.';
  else if (/Nitroglycerin/i.test(s.lastAction)) mech = 'Afterload is ' + s.afterload.toFixed(2) + '. Nitroglycerin dilates veins and arteries, lowering the resistance the left ventricle must push against. Stroke volume rises and cardiac work falls.';
  else if (/Propranolol/i.test(s.lastAction)) mech = 'Propranolol blocks beta-1 receptors, so heart rate (' + Math.round(s.hr) + ' bpm) and contractility (' + s.contractility.toFixed(2) + ') fall. That lowers oxygen demand but also cardiac output.';
  else if (/Adrenaline/i.test(s.lastAction)) mech = 'Adrenaline stimulates beta-1 receptors (higher heart rate and contractility), beta-2 receptors (bronchodilation and vasodilation), and alpha-1 receptors (vasoconstriction, higher afterload). Net effect here: CO ' + d.co + ' L/min, MAP ' + d.map + ' mmHg.';
  else if (/Dobutamine/i.test(s.lastAction)) mech = 'Dobutamine is a beta-1 agonist. Contractility rises to ' + s.contractility.toFixed(2) + ', so stroke volume rises to ' + d.sv + ' mL with only a small rise in heart rate.';
  else if (/Atropine/i.test(s.lastAction)) mech = 'Atropine blocks muscarinic receptors and removes vagal slowing, so heart rate rises to ' + Math.round(s.hr) + ' bpm. Stroke volume is unchanged, so cardiac output rises in step with rate.';
  else if (/Adenosine/i.test(s.lastAction)) mech = 'Adenosine slows conduction through the AV node, so heart rate falls to ' + Math.round(s.hr) + ' bpm. Stroke volume is unchanged, so cardiac output follows the slower rate.';
  else if (/Noradrenaline/i.test(s.lastAction)) mech = 'Noradrenaline is an alpha-1 vasoconstrictor with mild beta-1 inotropy. Afterload rises to ' + s.afterload.toFixed(2) + ', which raises MAP to ' + d.map + ' mmHg but also makes the heart work against more resistance.';
  else if (/Exercise/i.test(s.lastAction)) mech = 'A sympathetic surge raises heart rate (' + Math.round(s.hr) + ' bpm) and contractility (' + s.contractility.toFixed(2) + '), so cardiac output climbs to ' + d.co + ' L/min. MAP rises modestly because muscle vasodilation lowers afterload.';
  return mech + ' CO = HR × SV = ' + Math.round(s.hr) + ' × ' + d.sv + ' mL = ' + d.co + ' L/min. MAP = CO × SVR / 80 = ' + d.map + ' mmHg.';
}

export function renderHeart(container) {
  let hs = createHeart();
  let active = null;
  let busy = false;
  let busyStarted = 0;
  let busyTimer = null;
  let tutorLog = [];
  let pendingAct = null;
  let lastPredict = null;
  const store = getData();
  let doneMap = { ...(store.challenges || {}) };
  const amInit = (store.language || 'en') === 'am';
  let predictOn = store.predictOn !== false;
  const reduceMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  container.innerHTML = `
    <div class="heart-head">
      <div>
        <div class="intro-top" style="margin-bottom:8px">${crumbHtml([{ label: 'Labs', href: '#/labs', back: true }])}<span class="pill pill-info">Lab Library</span><span class="pill pill-amber">Draft teaching model</span></div>
        <h1>Heart Lab</h1>
        <p class="muted">Change one variable. Watch the heart, the ECG and the numbers answer. Then explain why.</p>
      </div>
      <button class="btn btn-ghost btn-sm" id="hReset">${icon('refresh', 15)} Reset to healthy adult</button>
    </div>
    <div class="heart-grid">
      <div class="stage-panel">
        <div class="panel">
          <div class="heart-stage">
            <svg class="heart-big" id="heartBig" viewBox="-40 -18 80 84" aria-hidden="true">
              <defs>
                <radialGradient id="hgrad" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ffa3b0"/><stop offset="1" stop-color="#d92645"/></radialGradient>
              </defs>
              <path d="M0 10 C-10 -6 -32 -2 -32 16 C-32 34 -12 48 0 60 C12 48 32 34 32 16 C32 -2 10 -6 0 10 Z" fill="url(#hgrad)" stroke="#ffb3bf" stroke-width="1.2"/>
              <path d="M5 10 Q5 -6 15 -8" stroke="#ffb3bf" stroke-width="4" fill="none" stroke-linecap="round"/>
              <path d="M-15 7 Q-19 21 -9 32" stroke="#ffffff" stroke-width="2.4" fill="none" opacity="0.25" stroke-linecap="round"/>
            </svg>
            <div class="stage-readout" id="hReadout"></div>
          </div>
        </div>
        <div class="mini-nums" id="hMiniNums" aria-label="Key numbers"></div>
        <div class="panel">
          <div class="monitor-cap">ECG</div>
          <canvas class="monitor-canvas" id="ecgCanvas" width="640" height="150"></canvas>
          <div class="monitor-cap" style="margin-top:10px">Arterial pressure waveform</div>
          <canvas class="monitor-canvas small" id="pressureCanvas" width="640" height="120"></canvas>
        </div>
      </div>

      <div class="panel ctrl-panel">
        <button class="btn btn-ghost btn-sm ctrl-toggle" id="ctrlToggle" type="button">Controls &amp; drugs</button>
        <div class="panel-title">Physiology controls</div>
        <div id="hSliders" style="display:grid;gap:10px"></div>
        <div class="panel-title" style="margin-top:6px">Drugs &amp; events</div>
        <label class="switch predict-switch"><input type="checkbox" id="hPredict" ${predictOn ? 'checked' : ''}/> Predict first (what happens to MAP?)</label>
        <div class="predict-bar" id="predictBar" hidden></div>
        <div class="preset-grid" id="hPresets"></div>
        <div class="muted" id="hPredictAcc" style="font-size:.76rem;margin-top:8px"></div>
      </div>

      <div class="panel numbers-panel">
        <div class="panel-title">Live numbers</div>
        <div class="numbers-grid" id="hNumbers"></div>
        <div class="panel-title" style="margin-top:16px">Challenges</div>
        <div class="challenge-list" id="hChallenges"></div>
        <div class="heart-tutor">
          <div class="panel-title">Tutor</div>
          <div class="tutor-controls">
            <button class="btn btn-primary btn-sm" id="hExplain">${icon('spark', 14)} Explain this state</button>
            <label class="switch"><input type="checkbox" id="hAm" ${amInit ? 'checked' : ''}/> አማርኛ</label>
          </div>
          <div class="tutor-log" id="hTutor" style="max-height:240px" aria-live="polite"></div>
        </div>
      </div>
    </div>`;

  const slidersEl = container.querySelector('#hSliders');
  const presetsEl = container.querySelector('#hPresets');
  const numbersEl = container.querySelector('#hNumbers');
  const challengesEl = container.querySelector('#hChallenges');
  const readoutEl = container.querySelector('#hReadout');
  const tutorEl = container.querySelector('#hTutor');
  const heartBig = container.querySelector('#heartBig');
  const predictBar = container.querySelector('#predictBar');
  const predictAcc = container.querySelector('#hPredictAcc');
  const miniNums = container.querySelector('#hMiniNums');
  const ctrlPanel = container.querySelector('.ctrl-panel');
  const ctrlToggle = container.querySelector('#ctrlToggle');
  if (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) ctrlPanel.classList.add('collapsed');
  ctrlToggle.addEventListener('click', () => {
    ctrlPanel.classList.toggle('collapsed');
    ctrlToggle.textContent = ctrlPanel.classList.contains('collapsed') ? 'Controls & drugs' : 'Hide controls';
  });

  slidersEl.innerHTML = SLIDERS.map((s) =>
    `<div class="slider-row">
      <label for="in-${s.key}">${s.label} <b id="val-${s.key}"></b></label>
      <input type="range" id="in-${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" />
    </div>`).join('');

  presetsEl.innerHTML = HEART_ACTIONS.map((a) =>
    `<button class="preset ${PRESET_TONE[a.id] || ''}" data-preset="${a.id}"><b>${esc(a.label)}</b><span>${esc(a.tag)} · ${esc(a.desc)}</span></button>`).join('');

  function renderTutorLog() {
    if (!tutorLog.length && !busy) {
      tutorEl.innerHTML = '<div class="chart-empty">Press "Explain this state" and the tutor will read the live numbers: CO, MAP, preload, afterload, and the mechanism behind the last change. Educational simulation only.</div>';
      return;
    }
    const pending = busy ? `<div class="msg tutor typing"><span class="msg-name">MedMove tutor</span>Reading the numbers<span class="pending-text">… ${Math.floor((Date.now() - busyStarted) / 1000)} s</span></div>` : '';
    tutorEl.innerHTML = tutorLog.map((m) => {
      const note = m.role === 'student' ? '' : m.note ? ' · ' + esc(m.note) : m.live ? ' · ' + esc('Live AI · ' + (m.ms / 1000).toFixed(1) + ' s') : '';
      return `<div class="msg ${m.role === 'student' ? 'student' : 'tutor'}"><span class="msg-name">${m.role === 'student' ? 'You' : 'MedMove tutor'}${note}</span>${esc(m.text)}</div>`;
    }).join('') + pending;
    tutorEl.scrollTop = tutorEl.scrollHeight;
  }

  function renderChallenges() {
    const d = derivedHeart(hs);
    challengesEl.innerHTML = HEART_CHALLENGES.map((ch) => {
      const done = Boolean(doneMap[ch.id]);
      const isActive = active && active.id === ch.id;
      const passed = isActive && ch.check(d, hs);
      return `<div class="challenge ${isActive ? 'active' : ''} ${done ? 'done' : ''}" data-ch="${ch.id}">
        <div class="challenge-title"><span>${esc(ch.title)}</span><span class="pill ${done ? 'pill-good' : isActive ? 'pill-warn' : ''}">${done ? 'Solved' : isActive ? 'Active' : 'Try'}</span></div>
        <div class="challenge-goal">${esc(ch.goalText)}</div>
        ${isActive ? `<div class="challenge-hint">${passed ? 'Goal met!' : esc(ch.hint)}</div>` : ''}
      </div>`;
    }).join('');
  }

  function checkActive() {
    if (!active) return;
    const d = derivedHeart(hs);
    if (active.check(d, hs) && !doneMap[active.id]) {
      doneMap = { ...doneMap, [active.id]: true };
      setData({ challenges: doneMap });
      toast('good', 'Challenge solved: ' + active.title, 'Goal met. Try another, or keep experimenting.');
    }
  }

  function renderPredictBar() {
    if (!predictBar) return;
    if (pendingAct) {
      const act = HEART_ACTIONS.find((a) => a.id === pendingAct.id);
      predictBar.hidden = false;
      predictBar.innerHTML = `<div class="predict-q"><b>${esc(act ? act.label : pendingAct.id)}</b> — predict first: what happens to MAP?</div>
        <div class="predict-opts">
          <button class="btn btn-ghost btn-sm" data-pred="up">↑ Up</button>
          <button class="btn btn-ghost btn-sm" data-pred="down">↓ Down</button>
          <button class="btn btn-ghost btn-sm" data-pred="same">= Same</button>
          <button class="btn btn-ghost btn-sm" data-pred="skip">Skip</button>
        </div>`;
    } else if (lastPredict) {
      const lp = lastPredict;
      const word = lp.dir === 'up' ? 'up' : lp.dir === 'down' ? 'down' : 'unchanged';
      predictBar.hidden = false;
      predictBar.innerHTML = `<div class="predict-result ${lp.right ? 'right' : 'wrong'}">${lp.right ? 'Correct prediction.' : 'Not quite.'} MAP moved from <b>${lp.before}</b> to <b>${lp.after}</b> mmHg (${word}) after ${esc(lp.label)}.</div>`;
    } else {
      predictBar.hidden = true;
      predictBar.innerHTML = '';
    }
    presetsEl.querySelectorAll('[data-preset]').forEach((b) => {
      b.classList.toggle('predicting', Boolean(pendingAct && pendingAct.id === b.dataset.preset));
    });
    const p = getData().predict || { right: 0, total: 0 };
    predictAcc.textContent = p.total ? `Predictions: ${p.right} of ${p.total} correct.` : (predictOn ? 'Turn off Predict first to apply a drug immediately.' : 'Predict first is off: drugs apply immediately.');
  }

  function updateAll() {
    const d = derivedHeart(hs);
    for (const s of SLIDERS) {
      const input = container.querySelector('#in-' + s.key);
      const val = container.querySelector('#val-' + s.key);
      if (input && Number(input.value) !== Number(hs[s.key])) input.value = hs[s.key];
      if (val) val.textContent = s.fmt(hs[s.key]);
    }
    const coTag = d.co < 4 ? 'low' : d.co > 8 ? 'high' : 'normal';
    const mapTag = d.map < 65 ? 'low' : d.map > 110 ? 'high' : 'normal';
    numbersEl.innerHTML = `
      <div class="num-tile"><div class="nl">Cardiac output</div><div class="nv">${d.co}</div><div class="nu">L/min · ${coTag}</div></div>
      <div class="num-tile"><div class="nl">MAP</div><div class="nv">${d.map}</div><div class="nu">mmHg · ${mapTag}</div></div>
      <div class="num-tile"><div class="nl">Blood pressure</div><div class="nv">${d.sbp}/${d.dbp}</div><div class="nu">mmHg</div></div>
      <div class="num-tile"><div class="nl">Stroke volume</div><div class="nv">${d.sv}</div><div class="nu">mL/beat</div></div>
      <div class="num-tile"><div class="nl">Heart rate</div><div class="nv">${Math.round(hs.hr)}</div><div class="nu">bpm</div></div>
      <div class="num-tile"><div class="nl">SVR</div><div class="nv">${d.svr}</div><div class="nu">dyn·s·cm⁻⁵</div></div>`;
    if (miniNums) {
      miniNums.innerHTML = `
        <div class="mn-tile"><span>CO</span><b>${d.co}</b><i>L/min</i></div>
        <div class="mn-tile"><span>MAP</span><b>${d.map}</b><i>mmHg</i></div>
        <div class="mn-tile"><span>BP</span><b>${d.sbp}/${d.dbp}</b><i>mmHg</i></div>
        <div class="mn-tile"><span>HR</span><b>${Math.round(hs.hr)}</b><i>bpm</i></div>`;
    }
    readoutEl.innerHTML = `
      <div class="sr-line">Last change: <b>${esc(hs.lastAction)}</b></div>
      <div class="sr-line">CO <b>${d.co} L/min</b> · MAP <b>${d.map} mmHg</b></div>
      <div class="sr-line">SV <b>${d.sv} mL</b> · BP <b>${d.sbp}/${d.dbp}</b></div>
      <div class="sr-line">Preload <b>${hs.preload.toFixed(2)}</b> · Afterload <b>${hs.afterload.toFixed(2)}</b> · Contractility <b>${hs.contractility.toFixed(2)}</b></div>`;
    heartBig.style.animationDuration = (60 / Math.max(35, hs.hr)).toFixed(3) + 's';
    checkActive();
    renderChallenges();
    renderPredictBar();
    if (reduceMotion) drawStatic();
  }

  slidersEl.addEventListener('input', (e) => {
    const inp = e.target.closest('input[type=range]');
    if (!inp) return;
    const key = inp.id.replace('in-', '');
    hs = setHeartParam(hs, key, Number(inp.value));
    pendingAct = null;
    lastPredict = null;
    updateAll();
  });
  slidersEl.addEventListener('change', (e) => {
    if (e.target.closest('input[type=range]')) setData({ heartUses: (getData().heartUses || 0) + 1 });
  });

  function applyAction(id, predChoice) {
    const before = derivedHeart(hs);
    const act = HEART_ACTIONS.find((a) => a.id === id);
    hs = applyHeartAction(hs, id);
    const after = derivedHeart(hs);
    setData({ heartUses: (getData().heartUses || 0) + 1 });
    if (predChoice) {
      const dir = after.map > before.map + 1 ? 'up' : after.map < before.map - 1 ? 'down' : 'same';
      const right = dir === predChoice;
      const cur = getData().predict || { right: 0, total: 0 };
      setData({ predict: { right: (cur.right || 0) + (right ? 1 : 0), total: (cur.total || 0) + 1 } });
      lastPredict = { right, dir, before: before.map, after: after.map, label: act ? act.label : id };
    } else {
      lastPredict = null;
    }
    updateAll();
  }

  presetsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    const id = b.dataset.preset;
    if (predictOn) {
      pendingAct = { id };
      lastPredict = null;
      renderPredictBar();
    } else {
      applyAction(id, null);
    }
  });

  predictBar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pred]');
    if (!b || !pendingAct) return;
    const id = pendingAct.id;
    const choice = b.dataset.pred;
    pendingAct = null;
    applyAction(id, choice === 'skip' ? null : choice);
  });

  container.querySelector('#hPredict').addEventListener('change', (e) => {
    predictOn = e.target.checked;
    setData({ predictOn });
    pendingAct = null;
    lastPredict = null;
    renderPredictBar();
  });

  challengesEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ch]');
    if (!b) return;
    const ch = HEART_CHALLENGES.find((x) => x.id === b.dataset.ch);
    if (!ch) return;
    active = ch;
    pendingAct = null;
    lastPredict = null;
    hs = { ...createHeart(), ...ch.setup, actionsLog: [] };
    toast('info', 'Challenge: ' + ch.title, ch.goalText);
    updateAll();
  });

  container.querySelector('#hReset').addEventListener('click', () => {
    active = null;
    pendingAct = null;
    lastPredict = null;
    hs = createHeart();
    updateAll();
  });

  // ---- canvases ----
  const ecgCanvas = container.querySelector('#ecgCanvas');
  const presCanvas = container.querySelector('#pressureCanvas');
  const ecgCtx = ecgCanvas.getContext('2d');
  const presCtx = presCanvas.getContext('2d');
  let phase = 0.18;
  let lastT = performance.now();
  let lastDraw = 0;

  function drawMonitor(ctx, canvas, color, kind) {
    const W = canvas.width, H = canvas.height;
    const vp = vizPalette();
    ctx.fillStyle = vp.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = vp.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const d = derivedHeart(hs);
    // 25 mm/s style paper: R-R spacing shrinks as the heart rate rises.
    const beatPx = 200 * 75 / Math.max(35, hs.hr);
    const lo = kind === 'pressure' ? Math.max(0, d.dbp - 15) : 0;
    const hi = kind === 'pressure' ? Math.max(lo + 30, d.sbp + 15) : 0;
    let lastY = H / 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 2) {
      const bp = (((phase - (W - x) / beatPx) % 1) + 1) % 1;
      let y;
      if (kind === 'ecg') {
        y = H * 0.64 - ecgWave(bp) * H * 0.24;
      } else {
        const p = pressureWave(bp);
        const val = d.dbp + (d.sbp - d.dbp) * p;
        const clamped = Math.max(lo, Math.min(hi, val));
        y = H - H * 0.12 - ((clamped - lo) / (hi - lo)) * H * 0.78;
      }
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      lastY = y;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = reduceMotion ? 0 : 8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (kind === 'pressure') {
      ctx.fillStyle = vp.muted;
      ctx.font = `600 11px ${FONT}`;
      ctx.fillText(d.sbp + ' mmHg', 6, 14);
      ctx.fillText(d.dbp + ' mmHg', 6, H - 6);
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(W - 2, lastY, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBoth() {
    const vp = vizPalette();
    drawMonitor(ecgCtx, ecgCanvas, vp.mint, 'ecg');
    drawMonitor(presCtx, presCanvas, vp.coral, 'pressure');
  }
  function drawStatic() {
    if (document.body.contains(ecgCanvas)) drawBoth();
  }
  // Repaint monitors on a theme flip (the frame loop also picks it up on its next pass).
  const onTheme = () => drawStatic();
  window.addEventListener('medmove:theme', onTheme);
  container.addEventListener('medmove:leave', () => window.removeEventListener('medmove:theme', onTheme), { once: true });

  function frame(now) {
    if (!document.body.contains(ecgCanvas)) return;
    requestAnimationFrame(frame);
    if (document.hidden) return;
    if (now - lastDraw < 32) return; // cap near 30 fps for low-end phones
    lastDraw = now;
    const dt = Math.min(0.12, (now - lastT) / 1000);
    lastT = now;
    phase += dt * (hs.hr / 60);
    drawBoth();
  }

  // ---- tutor ----
  async function explain() {
    if (busy) return;
    busy = true;
    busyStarted = Date.now();
    tutorLog.push({ role: 'student', text: 'Explain this state and why the last change produced it.' });
    renderTutorLog();
    if (busyTimer) clearInterval(busyTimer);
    busyTimer = setInterval(() => {
      const t = tutorEl.querySelector('.pending-text');
      if (t) t.textContent = '… ' + Math.floor((Date.now() - busyStarted) / 1000) + ' s';
    }, 1000);
    const d = derivedHeart(hs);
    const language = (getData().language || 'en') === 'am' ? 'am' : 'en';
    const res = await askAI({
      mode: 'heart', language,
      state: { heart_rate_bpm: Math.round(hs.hr), contractility: hs.contractility, preload: hs.preload, afterload: hs.afterload, stroke_volume_mL: d.sv, cardiac_output_L_min: d.co, MAP_mmHg: d.map, BP: d.sbp + '/' + d.dbp, SVR: d.svr },
      lastAction: hs.lastAction
    });
    if (busyTimer) { clearInterval(busyTimer); busyTimer = null; }
    if (!document.body.contains(tutorEl)) return;
    if (res.ok) tutorLog.push({ role: 'tutor', text: res.text, live: true, ms: Date.now() - busyStarted });
    else tutorLog.push({ role: 'tutor', text: heartFallback(hs, d), note: 'scripted' + (res.reason ? ' · ' + res.reason : '') });
    busy = false;
    renderTutorLog();
  }

  container.querySelector('#hExplain').addEventListener('click', explain);
  container.querySelector('#hAm').addEventListener('change', (e) => {
    setData({ language: e.target.checked ? 'am' : 'en' });
    window.dispatchEvent(new CustomEvent('medmove:lang', { detail: e.target.checked ? 'am' : 'en' }));
  });

  updateAll();
  renderTutorLog();
  if (!reduceMotion) requestAnimationFrame(frame);
  // heartUses counts real experiments only: preset clicks and slider releases (not page mounts).
}

import { CASES } from '../data/cases.js';
import { bodySVG } from '../ui/body.js';
import { workById } from '../data/catalog.js';
import { getData, icon } from '../utils.js';
import { getStore, getRuns } from '../core/store.js';
import { WARD_SIZE, OUTCOMES, localDateKey, roundNumberOf, wardTheme, wardDays, wardStreak } from '../core/ward.js';

export function renderHome(container) {
  const data = getData();
  const store = getStore();
  const dkaBest = data.cases.dka;
  const anaBest = data.cases.ana;
  // Today's Ward Round status, read straight from the shared store (cheap, no question bank needed).
  const wKey = localDateKey();
  const wRound = roundNumberOf(wKey);
  const wTheme = wardTheme(wKey);
  const wDays = wardDays(store);
  const wDone = wDays[wKey] || null;
  const wStreak = wardStreak(wDays, wKey);

  // Live status for the showcase cards, read with small guards so malformed records can never break home.
  const count = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : 0; };
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const shRaw = obj(store.shift);
  const shPlayed = count(shRaw.played, 0, 100000), shCleared = count(shRaw.cleared, 0, 100000), shBest = count(shRaw.bestSettled, 0, 4);
  const drRec = obj(store.drill);
  const drBest = obj(drRec.best), drDone = obj(drRec.done);
  const drTried = new Set([...Object.keys(drBest), ...Object.keys(drDone)]).size;
  const drTop = Object.values(drBest).reduce((m, v) => Math.max(m, count(v, 0, 100)), 0);
  const doRaw = obj(store.dose);
  const doSets = count(doRaw.sets, 0, 100000), doBest = count(doRaw.best, 0, 100);
  const osceN = Object.values(obj(store.osce)).filter((v) => v && typeof v === 'object').length;
  const dxN = Object.values(obj(store.dx)).filter((v) => v && typeof v === 'object').length;
  const examSessions = ((store.exams && Array.isArray(store.exams.sessions)) ? store.exams.sessions : [])
    .filter((s) => s && typeof s === 'object' && Number.isFinite(Number(s.percent)));
  const examTop = examSessions.reduce((m, s) => Math.max(m, count(s.percent, 0, 100)), 0);
  const labsN = Object.keys(obj(store.labs)).length;
  const lessonsN = Object.keys(obj(store.lessons)).length;
  // In-progress practice runs, read with the same small guards so home never depends on a mode's core.
  const runs = getRuns(store);
  const shiftRun = (() => {
    const r = obj(runs.shift); const st = obj(r.state);
    const pts = Array.isArray(st.patients) ? st.patients.filter((p) => p && typeof p === 'object') : [];
    if (!pts.length || pts.length > 8) return '';
    const settled = pts.filter((p) => p.settled === true).length;
    if (settled >= pts.length) return '';
    return `In progress · ${settled} of ${pts.length} settled · ${count(st.clock, 0, 26)} min left`;
  })();
  const drillRun = (() => {
    const r = obj(runs.drill); const st = obj(r.state);
    if (!r.drillId || !Number.isFinite(Number(st.placed))) return '';
    const title = typeof r.title === 'string' && r.title ? r.title.slice(0, 60) : 'Skill Drill';
    return `In progress · ${title}`;
  })();
  const doseRun = (() => {
    const r = obj(runs.dose);
    if (!Number.isFinite(Number(r.seed)) || Number(r.seed) < 1) return '';
    const idx = count(r.idx, 0, 4);
    return `In progress · question ${idx + 1} of 5`;
  })();

  const homeStatus = {
    ward: wDone ? `Today: ${wDone.correct}/${wDone.total} calls right · stability ${wDone.stability}%` : (wStreak ? `${wStreak}-day streak · not done today` : 'Five calls today · one stability meter'),
    shift: shiftRun || (shPlayed ? `${shPlayed} worked · ${shCleared} cleared · best ${shBest}/4 settled` : 'Not tried yet · four patients, one clock'),
    drill: drillRun || (drTried ? `${drTried} drilled · best ${drTop}/100` : 'Not tried yet · 8 procedures'),
    dose: doseRun || (doSets ? `${doSets} set${doSets === 1 ? '' : 's'} · best ${doBest}%` : 'No sets yet · five sums a set'),
    osce: osceN ? `${osceN} station${osceN === 1 ? '' : 's'} attempted` : 'Six scripted stations',
    diagnostics: dxN ? `${dxN} exercise${dxN === 1 ? '' : 's'} attempted` : '15 exercises',
    exams: examSessions.length ? `${examSessions.length} paper${examSessions.length === 1 ? '' : 's'} sat · best ${examTop}%` : '40 questions · practice or timed',
    labs: labsN ? `${labsN} lab${labsN === 1 ? '' : 's'} opened` : 'Heart, Respiratory, Renal',
    lounge: lessonsN ? `${lessonsN} lesson${lessonsN === 1 ? '' : 's'} opened` : '7 lessons · 26 diagrams',
    heart: 'ECG · pressure wave · drugs',
    plan: 'Next steps from your own answers',
    progress: 'Scores saved on this device',
    map: '26 concepts · mastery colours'
  };
  const homeTone = {
    ward: wDone ? 'good' : (wStreak ? 'warn' : 'todo'),
    shift: shiftRun ? 'warn' : (shCleared ? 'good' : (shPlayed ? 'warn' : 'todo')),
    drill: drillRun ? 'warn' : (drTop >= 70 ? 'good' : (drTried ? 'warn' : 'todo')),
    dose: doseRun ? 'warn' : (doBest >= 80 ? 'good' : (doSets ? 'warn' : 'todo')),
    osce: osceN ? 'good' : 'todo',
    diagnostics: dxN ? 'warn' : 'todo',
    exams: examSessions.length ? (examTop >= 60 ? 'good' : 'warn') : 'todo',
    labs: labsN ? 'good' : 'todo',
    lounge: lessonsN ? 'good' : 'todo'
  };
  const showCard = (id, { feature = false, extra = '' } = {}) => {
    const w = workById(id);
    if (!w) return '';
    const tone = homeTone[id] || 'todo';
    return `<a class="how-card show-card${feature ? ' show-card--feature' : ''}" href="${esc(w.href)}" data-work="${esc(w.id)}">
      <div class="show-card-top">
        <span class="show-ic" aria-hidden="true">${icon(w.icon, 18)}</span>
        <span class="show-tag">${esc(w.tag)}</span>
      </div>
      <h3>${esc(w.title)}</h3>
      <p>${esc(w.blurb)}</p>
      ${extra}
      <div class="show-status show-status--${tone}"><span class="show-dot" aria-hidden="true"></span><span>${esc(homeStatus[id] || '')}</span></div>
    </a>`;
  };
  const wSquares = wDone
    ? (wDone.answers.length ? wDone.answers : Array.from({ length: wDone.total }, (_, i) => ({ correct: i < wDone.correct })))
    : [];
  const wPips = Array.from({ length: wDone ? wDone.total : WARD_SIZE }, (_, i) => `<span class="wd-pip ${wDone ? (wSquares[i] && wSquares[i].correct ? 'ok' : 'miss') : 'todo'}"></span>`).join('');
  const wOutcome = wDone ? (OUTCOMES[wDone.outcome] || OUTCOMES.guarded) : null;
  const wardExtra = `<span class="show-pips" aria-hidden="true">${wPips}</span>`;

  const caseCard = (c, best) => `
    <article class="case-card" style="--accent:${c.accent}">
      <div class="case-badge">
        <span class="pill">${esc(c.tag)}</span>
        <span class="pill pill-amber">${esc(c.difficulty)}</span>
        <span class="pill">${esc(c.timeEstimate)}</span>
      </div>
      <h3 class="case-title">${esc(c.title)}</h3>
      <p class="case-desc"><b>${esc(c.patient.name)}, ${c.patient.age}</b> — ${esc(c.patient.complaint)}. ${esc(c.story.split('. ').slice(0, 2).join('. '))}.</p>
      <div class="case-meta">
        <span>${icon('steth', 14)} ${esc(c.short)}</span>
        <span>${icon('clock', 14)} ${esc(c.timeEstimate)}</span>
      </div>
      <div class="case-card-foot">
        <a class="btn ${best ? 'btn-soft' : 'btn-primary'} btn-sm" href="#/case/${c.id}">${best ? 'Replay case' : 'Enter the case'} ${icon('arrow', 15)}</a>
        ${best ? `<span class="case-done">Best ${best.best}/100 · ${esc(best.grade)}</span>` : '<span class="muted" style="font-size:.78rem">Not attempted yet</span>'}
      </div>
    </article>`;

  container.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow">AIGEN Hackathon 2026 · For Ethiopian medical students</div>
        <h1 class="hero-title">Treat the patient.<br/><em>See the body.</em><br/>Learn the why.</h1>
        <p class="hero-sub">MedMove is a study app built around virtual patients. Question them, examine them, run tests, experiment with treatments, get scored, then go inside the body to watch how the disease and the cure work.</p>
        <div class="hero-cta">
          <a class="btn btn-primary" href="#/case/dka">Start with Aster ${icon('arrow', 16)}</a>
          <a class="btn btn-ghost" href="#/heart">${icon('heart', 16)} Open Heart Lab</a>
        </div>
        <div class="hero-note">
          <span class="pill pill-good">Works offline</span>
          <span class="pill pill-info">Fits a phone</span>
          <span class="pill pill-violet">AI tutor inside</span>
        </div>
      </div>
      <div class="hero-visual">
        <div class="hero-art">
          <div class="hero-art-body">${bodySVG()}</div>
          <svg class="hero-ecg" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 20 H60 L72 20 L79 8 L88 34 L97 4 L106 30 L113 20 H165 L177 10 L186 32 L195 6 L204 28 L212 20 H300" />
          </svg>
          <div class="hero-tags">
            <span class="pill pill-warn">Heart</span>
            <span class="pill pill-info">Lungs</span>
            <span class="pill pill-violet">Brain</span>
            <span class="pill pill-good">Blood</span>
          </div>
        </div>
      </div>
    </section>

    <section class="section wd-home" aria-label="Daily Ward Round">
      <a class="wd-banner${wDone ? ' done' : ''}" href="#/ward">
        <div class="wd-banner-main">
          <div class="eyebrow">Daily Ward Round · Round #${wRound} · Today's ward: <span style="color:${wTheme.color}">${esc(wTheme.name)}</span></div>
          <h2 class="wd-banner-title">${wDone ? `Today's round: ${wDone.correct}/${wDone.total} calls right` : 'Five calls to keep your patient stable'}</h2>
          <p class="wd-banner-sub">${wDone ? `${esc(wOutcome.label)} · stability ${wDone.stability}% · a new ward tomorrow` : "Two calls from today's ward and three from across the hospital. One patient stability meter. A new ward every day."}</p>
        </div>
        <div class="wd-banner-side">
          <span class="wd-banner-pips" aria-hidden="true">${wPips}</span>
          <span class="wd-banner-streak">${icon('bolt', 14)} ${wStreak ? `${wStreak}-day streak` : 'No streak yet'}</span>
          <span class="btn ${wDone ? 'btn-ghost' : 'btn-primary'} btn-sm">${wDone ? "See today's result" : "Start today's round"} ${icon('arrow', 14)}</span>
        </div>
      </a>
    </section>

    <section class="why-band" aria-label="Why I built this">
      <div class="why-eyebrow">Why I built this</div>
      <p class="why-lead">I learned DKA from a textbook. I never got to make a mistake and watch what happened to the patient.</p>
      <p class="why-sub">Most of my classmates study from notes on a phone. MedMove is built for that phone. The simulations, labs and scoring run in the browser and work offline once loaded. No account and no data bundle. The AI tutor needs a network connection, and every reply says whether it came from the AI or from a scripted fallback.</p>
    </section>

    <section class="section" id="cases">
      <div class="sec-head">
        <div>
          <div class="eyebrow">Patient cases</div>
          <h2 class="sec-title">Your decisions change the patient</h2>
          <p class="sec-sub">Ask, examine, test, experiment. The monitor, the labs and the score all answer to what you do. Then step inside the body, and see how the disease and the cure work from the inside.</p>
        </div>
      </div>
      <div class="case-grid">
        ${caseCard(CASES.dka, dkaBest)}
        ${caseCard(CASES.ana, anaBest)}
      </div>
      <div style="margin-top:12px"><a class="btn btn-ghost btn-sm" href="#/cases">${icon('book', 15)} Browse the Case Library</a></div>
    </section>

    <section class="section">
      <div class="sec-head">
        <div>
          <div class="eyebrow">How it works</div>
          <h2 class="sec-title">The study loop</h2>
        </div>
      </div>
      <div class="how-grid">
        <div class="how-card"><div class="how-num">01</div><h3>Ask the patient</h3><p>Chat with the patient in English or Amharic, or tap a suggested question. Uncover the key history.</p></div>
        <div class="how-card"><div class="how-num">02</div><h3>Examine and test</h3><p>Perform focused exams and order labs. Results appear live and change as the patient changes.</p></div>
        <div class="how-card"><div class="how-num">03</div><h3>Treat and experiment</h3><p>Give fluids, drugs, oxygen. Let time pass. Watch vitals respond, then try something else and see why it worked.</p></div>
        <div class="how-card"><div class="how-num">04</div><h3>Score and go inside</h3><p>Lock in your diagnosis. Get a full breakdown and an AI debrief. Then see the disease and the cure move inside the body.</p></div>
      </div>
    </section>

    <section class="section show" aria-label="Explore the platform">
      <div class="sec-head">
        <div>
          <div class="eyebrow">The platform</div>
          <h2 class="sec-title">Understand it, read it, practise it</h2>
          <p class="sec-sub">Three areas hold the rest of the work. <b>Practise</b> puts the knowledge under pressure: a timed ward, a daily round, emergency procedures, dose calculations, stations and papers. <b>Learn</b> teaches the concept and lets you change the physiology. <b>Plan</b> turns your own answers into the next step.</p>
        </div>
      </div>

      <section class="show-group" aria-labelledby="show-practice">
        <div class="show-head">
          <div>
            <div class="eyebrow">On call, skills and tests</div>
            <h3 class="show-title" id="show-practice">Practise</h3>
          </div>
          <a class="btn btn-ghost btn-sm" href="#/practice">Open the Practise hub ${icon('arrow', 14)}</a>
        </div>
        <div class="show-grid show-grid--practice">
          ${showCard('ward', { feature: true, extra: wardExtra })}
          ${showCard('shift', { feature: true })}
          ${showCard('drill')}
          ${showCard('dose')}
          ${showCard('osce')}
          ${showCard('diagnostics')}
          ${showCard('exams')}
        </div>
      </section>

      <section class="show-group" aria-labelledby="show-learn">
        <div class="show-head">
          <div>
            <div class="eyebrow">The concept and the experiment</div>
            <h3 class="show-title" id="show-learn">Learn</h3>
          </div>
          <a class="btn btn-ghost btn-sm" href="#/lounge">Open the Learning Lounge ${icon('arrow', 14)}</a>
        </div>
        <div class="show-grid show-grid--learn">
          ${showCard('labs', { feature: true })}
          ${showCard('lounge')}
          ${showCard('heart')}
        </div>
      </section>

      <section class="show-group" aria-labelledby="show-plan">
        <div class="show-head">
          <div>
            <div class="eyebrow">Know what to do next</div>
            <h3 class="show-title" id="show-plan">Plan</h3>
          </div>
          <a class="btn btn-ghost btn-sm" href="#/plan">Open the Study Planner ${icon('arrow', 14)}</a>
        </div>
        <div class="show-grid show-grid--plan">
          ${showCard('plan', { feature: true })}
          ${showCard('progress')}
          ${showCard('map')}
        </div>
      </section>

      <div class="show-foot">
        <a class="how-card show-card show-card--wide" href="#/cases" data-work="cases">
          <div class="show-card-top">
            <span class="show-ic" aria-hidden="true">${icon('cases', 18)}</span>
            <span class="show-tag">Cases</span>
          </div>
          <h3>Case Library</h3>
          <p>Both live patient cases with their systems, concepts, learning objectives, skills practised, related resources and background sources.</p>
          <span class="show-more">Browse the Case Library ${icon('arrow', 14)}</span>
        </a>
      </div>
    </section>

    <section class="section">
      <div class="heart-promo">
        <div>
          <div class="eyebrow" style="color:var(--blue)">Lab Library</div>
          <h3>Labs you can change, predict and explain</h3>
          <p>In Heart Lab, change heart rate, contractility, preload and afterload. Give adrenaline, a beta blocker, fluids, or a litre of blood loss, and watch the ECG, the pressure wave and the numbers respond. In the Respiratory Lab, set rate, tidal volume, dead space, resistance, compliance, oxygen and shunt, then read alveolar ventilation, blood gases and the oxygen dissociation curve. In the Renal &amp; Fluid Lab, adjust GFR, ADH, aldosterone and solute load, then follow sodium, potassium and water. Respiratory and Renal have guided experiments and mastery tests; Heart Lab has four challenges. Three more labs are listed as in development.</p>
          <div style="margin-top:16px;display:flex;flex-wrap:wrap;gap:8px"><a class="btn btn-primary" href="#/labs">Open Lab Library ${icon('arrow', 16)}</a><a class="btn btn-ghost" href="#/heart">${icon('heart', 16)} Heart Lab</a></div>
        </div>
        <div class="heart-promo-art">
          <svg viewBox="0 0 220 130" width="100%" height="100%" aria-hidden="true">
            <path d="M0 65 H40 L50 65 L56 48 L64 88 L72 30 L80 84 L88 65 H130 L142 52 L150 80 L158 40 L166 74 L173 65 H220" fill="none" stroke="#ff5d73" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
      </div>
    </section>

    <p class="sources-note">MedMove is an educational simulation. Every case, lesson, question and station is draft study material with cited sources where it makes factual claims; none has been clinically reviewed. It is not medical advice and must never be used for real patient care.</p>
  `;
}

function esc(s = '') { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

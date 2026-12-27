import { CASES } from '../data/cases.js';
import { bodySVG } from '../ui/body.js';
import { getData, icon } from '../utils.js';

export function renderHome(container) {
  const data = getData();
  const dkaBest = data.cases.dka;
  const anaBest = data.cases.ana;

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
        <div class="how-card"><div class="how-num">01</div><h4>Ask the patient</h4><p>Chat with the patient in English or Amharic, or tap a suggested question. Uncover the key history.</p></div>
        <div class="how-card"><div class="how-num">02</div><h4>Examine and test</h4><p>Perform focused exams and order labs. Results appear live and change as the patient changes.</p></div>
        <div class="how-card"><div class="how-num">03</div><h4>Treat and experiment</h4><p>Give fluids, drugs, oxygen. Let time pass. Watch vitals respond, then try something else and see why it worked.</p></div>
        <div class="how-card"><div class="how-num">04</div><h4>Score and go inside</h4><p>Lock in your diagnosis. Get a full breakdown and an AI debrief. Then see the disease and the cure move inside the body.</p></div>
      </div>
    </section>

    <section class="section" aria-label="More of the platform">
      <div class="sec-head">
        <div>
          <div class="eyebrow">The platform</div>
          <h2 class="sec-title">Understand it, read it, practise it</h2>
          <p class="sec-sub">The Lounge teaches the concept. The Lab lets you change it. The Diagnostic Studio trains you to read the numbers. The OSCE Studio trains you to talk to the patient. The Assessment Centre checks what stuck. The Study Planner tells you what to do next.</p>
        </div>
      </div>
      <div class="how-grid platform-grid">
        <a class="how-card how-link" href="#/cases"><div class="how-num">Cases</div><h4>Case Library</h4><p>Both live patient cases with their systems, concepts, learning objectives, skills practised, related resources and background sources.</p></a>
        <a class="how-card how-link" href="#/lounge"><div class="how-num">Lounge</div><h4>Learning Lounge</h4><p>Seven sourced physiology lessons with knowledge checks, 26 original diagrams, a glossary and a learning pathway. Draft content, labelled as such.</p></a>
        <a class="how-card how-link" href="#/labs"><div class="how-num">Labs</div><h4>Lab Library</h4><p>Heart Lab with four challenges, plus Respiratory and Renal labs with guided experiments, challenges and mastery tests. Three more labs are shown as in development until they work.</p></a>
        <a class="how-card how-link" href="#/diagnostics"><div class="how-num">Read</div><h4>Diagnostic Studio</h4><p>15 exercises: blood gases, described ECGs, full blood counts, urea and electrolytes, urinalysis. Spot the abnormality, name the pattern, read the interpretation.</p></a>
        <a class="how-card how-link" href="#/osce"><div class="how-num">Say</div><h4>OSCE Studio</h4><p>Six stations for history taking, examination and communication. A scripted patient who only knows the station's facts, an observable checklist and feedback against the published rubric.</p></a>
        <a class="how-card how-link" href="#/exams"><div class="how-num">Test</div><h4>Assessment Centre</h4><p>40 original questions across seven systems. Practise with hints, per-option explanations and confidence rating, or sit a timed paper with flagging and a full review report.</p></a>
        <a class="how-card how-link" href="#/plan"><div class="how-num">Plan</div><h4>Study Planner</h4><p>Your next steps built from your own answers and confidence ratings: a spaced review queue, weak-topic recommendations that show their reasons, and mastery by concept.</p></a>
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

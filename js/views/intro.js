import { CASES } from '../data/cases.js';
import * as Dka from '../sim/dka.js';
import * as Ana from '../sim/ana.js';
import { icon, esc } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

export function renderIntro(container, caseId) {
  if (!Object.prototype.hasOwnProperty.call(CASES, caseId)) { container.innerHTML = '<p>Case not found. <a href="#/">Go home</a></p>'; return; }
  const c = CASES[caseId];
  const sim = caseId === 'dka' ? Dka : Ana;
  const init = caseId === 'dka' ? Dka.createDka() : Ana.createAna();
  const d = sim.derived(init);
  const triage = [
    ['HR', d.hr + ' bpm'], ['BP', d.sbp + '/' + d.dbp], ['RR', d.rr + '/min'],
    ['SpO₂', d.spo2 + '%'], ['Temp', d.temp.toFixed(1) + ' °C'], ['GCS', d.gcs + '/15']
  ];

  container.innerHTML = `
    <div class="intro-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Case Library', href: '#/cases', back: true }])}
        <span class="pill">${esc(c.tag)}</span>
        <span class="pill pill-amber">${esc(c.difficulty)}</span>
      </div>
      <div class="intro-card">
        <div class="intro-head">
          <div class="intro-avatar" style="color:${c.accent}">${icon('steth', 34)}</div>
          <div>
            <div class="eyebrow">${esc(c.short)}</div>
            <h1>${esc(c.title)}</h1>
            <div class="muted">${esc(c.patient.name)} · ${c.patient.age} y · ${esc(c.patient.sex)} · ${esc(c.patient.weight)} · ${esc(c.patient.from)}</div>
          </div>
        </div>
        <p class="intro-story">${esc(c.story)}</p>
        <div class="triage-row">
          ${triage.map(([k, v]) => `<span class="triage-chip"><span>${k}</span> <b>${esc(v)}</b></span>`).join('')}
        </div>
        <div class="intro-grid">
          <div>
            <div class="group-label" style="margin-top:0">In this case you will</div>
            <ul class="intro-list">${c.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
          </div>
          <div>
            <div class="group-label" style="margin-top:0">How the simulation works</div>
            <ul class="intro-list">
              <li>Nothing happens in real time. The clock moves only when you let time pass.</li>
              <li>Your actions change vitals, labs and the body picture. You can experiment freely.</li>
              <li>Key decisions are tracked and scored. A few comfort measures are noted but earn no points. You can lock in your diagnosis whenever you are ready.</li>
              <li>Tap "Look inside the body" at any moment to see the disease at work.</li>
              <li>Live AI needs internet. Offline, the patient and tutor use clearly labelled scripted replies.</li>
            </ul>
          </div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <a class="btn btn-primary" href="#/room/${caseId}">Enter the patient room ${icon('arrow', 16)}</a>
          <a class="btn btn-ghost" href="#/learn/${caseId}">${icon('book', 16)} How this disease works</a>
          <span class="muted" style="font-size:.78rem">Educational simulation only — not for real patient care.</span>
        </div>
      </div>
    </div>`;
}

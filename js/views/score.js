import { CASES, debriefFallback } from '../data/cases.js';
import { pickVivaItem, parseViva, scriptedViva, VIVA_LABELS } from '../data/viva.js';
import { askAI } from '../ai.js';
import { getData, esc, icon, toast } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

export function renderScore(container, caseId) {
  if (!Object.prototype.hasOwnProperty.call(CASES, caseId)) { container.innerHTML = '<p>Case not found.</p>'; return; }
  const c = CASES[caseId];
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('medmove.last') || 'null'); } catch { /* ignore */ }
  if (!saved || saved.caseId !== caseId || !saved.report) {
    const stored = (getData().lastReport || {})[caseId];
    if (stored && stored.report) saved = stored;
  }
  if (!saved || !saved.report) {
    container.innerHTML = `<div class="intro-wrap"><div class="intro-card" style="text-align:center;padding:40px 22px">
      <h2>No score card yet</h2>
      <p class="muted" style="margin:10px 0 18px">Enter a patient room, treat the patient, and lock in your decision to see your score breakdown.</p>
      <a class="btn btn-primary" href="#/case/${caseId}">Start ${esc(c ? c.title : 'a case')} ${icon('arrow', 15)}</a>
    </div></div>`;
    return;
  }
  const r = saved.report;
  const otherId = caseId === 'dka' ? 'ana' : 'dka';
  const other = CASES[otherId];
  const C = 2 * Math.PI * 78;
  const pct = Math.max(0, Math.min(100, r.total));
  const dash = C * (1 - pct / 100);
  const viva = pickVivaItem(caseId, r);

  const actionLabels = (r.actions || []).map((id) => {
    const t = c.treatments.find((x) => x.id === id);
    return t ? t.label : id;
  });

  container.innerHTML = `
    <div class="score-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Case Library', href: '#/cases', back: true }])}
        <span class="pill">${esc(c.short)}</span>
      </div>

      <div class="score-top">
        <div>
          <div class="eyebrow">Case debrief</div>
          <h1 style="font-size:clamp(1.6rem,3.4vw,2.2rem);margin:6px 0 4px">${esc(c.title)}</h1>
          <div class="muted" style="font-size:.9rem">${esc(c.patient.name)}${r.minutes ? ' · simulated time ' + formatMinutes(r.minutes) : ''}</div>
        </div>
      </div>

      <div class="panel">
        <div class="score-main">
          <div class="ring-wrap">
            <svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true">
              <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3ddc97"/><stop offset="1" stop-color="#5aa7ff"/></linearGradient></defs>
              <circle class="ring-bg" cx="100" cy="100" r="78"></circle>
              <circle class="ring-fg" id="ringFg" cx="100" cy="100" r="78" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}"></circle>
            </svg>
            <div class="ring-label">
              <div class="score-num">${r.total}</div>
              <div class="score-grade">out of 100 · ${esc(r.grade)}</div>
            </div>
          </div>
          <div>
            <div class="score-outcome">${esc(r.outcome)}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
              <span class="pill ${r.total >= 80 ? 'pill-good' : r.total >= 60 ? 'pill-warn' : 'pill-danger'}">${r.total >= 80 ? 'Strong pass' : r.total >= 60 ? 'Needs review' : 'Repeat this case'}</span>
              ${r.diagnosisLabel ? `<span class="pill pill-info">Your diagnosis: ${esc(r.diagnosisLabel)}</span>` : ''}
            </div>
            <div class="group-label" style="margin-top:0">What you did</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">${actionLabels.length ? actionLabels.map((a) => `<span class="pill">${esc(a)}</span>`).join('') : '<span class="muted" style="font-size:.85rem">No treatments given.</span>'}</div>
          </div>
        </div>
      </div>

      <div class="debrief-card">
        <h3>${icon('spark', 17)} AI tutor debrief</h3>
        <div class="debrief-text" id="debriefText"><span class="loading-dots">Reading your decisions</span></div>
        <div class="muted" id="debriefNote" style="font-size:.76rem;margin-top:6px"></div>
      </div>

      ${viva ? `
      <div class="panel viva-card" id="vivaCard">
        <div class="panel-title"><span>Viva: one question on your weakest line</span><span class="pill pill-info" id="vivaChip">${viva.stretch ? 'Stretch' : 'Examiner'}</span></div>
        <div class="muted" style="font-size:.82rem;margin-bottom:8px">${viva.stretch ? 'You scored full marks on every line. One stretch question to finish.' : 'The tutor asks about the line where you lost the most points: ' + esc(viva.item.topic) + '.'}</div>
        <p class="viva-q">${esc(viva.item.question)}</p>
        <label class="sr-only" for="vivaAnswer">Your answer</label>
        <textarea class="viva-answer" id="vivaAnswer" rows="3" maxlength="600" placeholder="Answer in 2 to 4 sentences."></textarea>
        <div class="viva-actions">
          <button class="btn btn-primary btn-sm" id="vivaSubmit">${icon('spark', 14)} Submit answer</button>
          <span class="muted" style="font-size:.78rem">Graded 0 to 2 against key points. The model answer is shown after.</span>
        </div>
        <div class="viva-pending" id="vivaPending" hidden><span class="loading-dots">Examiner is reading your answer</span><span class="pending-text"></span></div>
        <div id="vivaResult" hidden></div>
      </div>` : ''}

      <div class="panel">
        <div class="panel-title">Breakdown</div>
        <div class="breakdown">
          ${r.breakdown.map((b) => {
            const p = b.max ? b.got / b.max : 0;
            const cls = p < 0.5 ? 'low' : p < 0.8 ? 'mid' : '';
            return `<div class="bd-row">
              <div class="bd-label">${esc(b.label)}</div>
              <div class="bd-bar"><div class="bd-fill ${cls}" style="width:${Math.round(p * 100)}%"></div></div>
              <div class="bd-got">${b.got}/${b.max}</div>
              ${b.note ? `<div class="bd-note">${esc(b.note)}</div>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="score-actions">
        <a class="btn btn-primary" href="#/learn/${caseId}">${icon('body', 16)} Go inside the body: how this works</a>
        <a class="btn btn-ghost" href="#/room/${caseId}">${icon('refresh', 16)} Try again</a>
        <a class="btn btn-ghost" href="#/case/${otherId}">${icon('arrow', 16)} Next case: ${esc(other.title)}</a>
        <button class="btn btn-ghost" id="shareBtn">${icon('share', 16)} Share result</button>
      </div>
      <div class="sr-only" id="shareStatus" aria-live="polite"></div>
    </div>`;

  const ring = container.querySelector('#ringFg');
  requestAnimationFrame(() => { setTimeout(() => { ring.style.strokeDashoffset = dash.toFixed(1); }, 60); });

  // ---- AI debrief ----
  const out = container.querySelector('#debriefText');
  const noteEl = container.querySelector('#debriefNote');
  askAI({
    mode: 'debrief', caseId, score: r.total,
    breakdown: r.breakdown.map((b) => ({ label: b.label, got: b.got, max: b.max, note: b.note })),
    actions: r.actions, outcome: r.outcome, language: getData().language || 'en'
  }).then((res) => {
    if (!document.body.contains(out)) return;
    if (res.ok) {
      out.textContent = res.text;
      noteEl.textContent = 'Live AI · grounded in your score breakdown. Educational simulation only, not medical advice.';
    } else {
      out.textContent = debriefFallback(caseId, r);
      noteEl.textContent = 'Scripted debrief shown: the AI could not be reached (offline or server busy). Educational simulation only.';
    }
  });

  // ---- Viva ----
  const vivaEl = container.querySelector('#vivaCard');
  if (viva && vivaEl) {
    let vivaBusy = false;
    const ta = vivaEl.querySelector('#vivaAnswer');
    const btn = vivaEl.querySelector('#vivaSubmit');
    const pendingEl = vivaEl.querySelector('#vivaPending');
    const resultEl = vivaEl.querySelector('#vivaResult');

    const submitViva = async () => {
      if (vivaBusy) return;
      const answer = ta.value.trim();
      if (answer.length < 5) { toast('warn', 'Write a short answer', 'Answer in 2 to 4 sentences.'); return; }
      vivaBusy = true;
      btn.disabled = true;
      ta.disabled = true;
      btn.textContent = 'Grading…';
      const started = Date.now();
      pendingEl.hidden = false;
      resultEl.hidden = true;
      const tick = setInterval(() => {
        const t = pendingEl.querySelector('.pending-text');
        if (t) t.textContent = '… ' + Math.floor((Date.now() - started) / 1000) + ' s';
      }, 1000);
      const res = await askAI({ mode: 'viva', caseId, itemId: viva.id, answer, language: getData().language || 'en' });
      clearInterval(tick);
      if (!document.body.contains(vivaEl)) return;
      pendingEl.hidden = true;
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      let graded = null;
      let note = '';
      if (res.ok) {
        const parsed = parseViva(res.text);
        if (parsed) { graded = { score: parsed.score, feedback: parsed.feedback }; note = 'Live AI · ' + secs + ' s'; }
      }
      if (!graded) {
        graded = scriptedViva(viva.item, answer);
        note = 'Scripted' + (res.ok ? ' · unreadable AI reply' : res.reason ? ' · ' + res.reason : '');
      }
      const lower = answer.toLowerCase();
      const checks = (viva.item.keyPoints || []).map(([label, re]) => {
        const hit = re.test(lower);
        return `<li class="${hit ? 'hit' : ''}"><span class="kp-mark">${hit ? '✓' : '·'}</span>${esc(label)}</li>`;
      }).join('');
      const gradeCls = graded.score === 2 ? 'pill-good' : graded.score === 1 ? 'pill-warn' : 'pill-danger';
      resultEl.hidden = false;
      resultEl.innerHTML = `
        <div class="viva-result-head">
          <span class="pill ${gradeCls}">${esc(VIVA_LABELS[graded.score])}</span>
          <span class="muted viva-note">${esc(note)}</span>
        </div>
        <p class="viva-feedback">${esc(graded.feedback)}</p>
        <div class="group-label">Key points</div>
        <ul class="viva-points">${checks}</ul>
        <div class="viva-model"><div class="group-label">Model answer</div><p>${esc(viva.item.model)}</p></div>
        <div class="muted" style="font-size:.76rem;margin-top:8px">Educational simulation only. This grade is practice feedback, not a real examination result.</div>`;
      btn.disabled = false;
      ta.disabled = false;
      btn.textContent = 'Grade again';
      vivaBusy = false;
    };
    btn.addEventListener('click', submitViva);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submitViva(); } });
  }

  // ---- Share result ----
  const shareBtn = container.querySelector('#shareBtn');
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const rows = (r.breakdown || []).slice();
      const sorted = rows.slice().sort((a, b) => (b.got / b.max) - (a.got / a.max));
      const strong = sorted[0];
      const weak = sorted[sorted.length - 1];
      const text = [
        'MedMove · ' + c.title + ' (' + c.patient.name + ')',
        'Score: ' + r.total + '/100 (' + r.grade + ')',
        r.diagnosisLabel ? 'Diagnosis: ' + r.diagnosisLabel : '',
        'Outcome: ' + r.outcome,
        strong ? 'Strongest: ' + strong.label + ' ' + strong.got + '/' + strong.max : '',
        weak ? 'Needs work: ' + weak.label + ' ' + weak.got + '/' + weak.max : '',
        location.origin + location.pathname,
        'Educational simulation only. Not medical advice.'
      ].filter(Boolean).join('\n');
      const status = container.querySelector('#shareStatus');
      let done = false;
      try {
        if (navigator.share) { await navigator.share({ title: 'MedMove result', text }); done = true; }
      } catch { /* user cancelled or unavailable */ }
      if (!done) {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); done = true; }
        } catch { /* fall through */ }
      }
      if (!done) {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          done = document.execCommand('copy');
          ta.remove();
        } catch { done = false; }
      }
      if (status) status.textContent = done ? 'Result summary shared or copied.' : 'Could not copy automatically. Select the text to copy.';
      toast(done ? 'good' : 'warn', done ? 'Result copied' : 'Copy failed', done ? 'Paste it into a chat or note to share with a teacher.' : 'Your browser blocked copying.', 3500);
    });
  }
}

function formatMinutes(m) {
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60);
  const min = Math.round(m % 60);
  return h + ' h' + (min ? ' ' + min + ' min' : '');
}

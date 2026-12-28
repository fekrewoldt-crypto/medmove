import { CASES } from '../data/cases.js';
import { HEART_CHALLENGES } from '../sim/heart.js';
import { isStandalone } from '../ui/pwa.js';
import { getData, setData, esc, icon, toast } from '../utils.js';
import { V2_KEY } from '../core/store.js';
import { crumbHtml, areaTabsHtml } from '../data/catalog.js';

export function renderProgress(container) {
  const data = getData();
  const cases = Object.values(CASES);
  const attempted = cases.filter((c) => data.cases[c.id]).length;
  const bests = cases.map((c) => (data.cases[c.id] ? data.cases[c.id].best : null)).filter((v) => v !== null);
  const avg = bests.length ? Math.round(bests.reduce((a, b) => a + b, 0) / bests.length) : 0;
  const quizzesTaken = Object.keys(data.quiz).length;
  const challengesDone = HEART_CHALLENGES.filter((c) => data.challenges[c.id]).length;
  const pred = data.predict || { right: 0, total: 0 };
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '');

  container.innerHTML = `
    <div class="progress-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Plan', href: '#/plan', back: true }])}
        <span class="pill">Your progress</span>
      </div>
      ${areaTabsHtml('progress')}
      <div class="eyebrow">Saved on this device, online or offline</div>
      <h1 style="font-size:clamp(1.7rem,3.6vw,2.3rem);margin:6px 0 6px">Progress</h1>
      <p class="muted">Everything here is stored on your phone. No account, no internet needed.</p>
      <div style="margin:12px 0 4px"><a class="btn btn-primary btn-sm" href="#/plan">Open Study Planner ${icon('arrow', 14)}</a></div>

      <div class="progress-grid">
        <div class="prog-card">
          <div class="prog-big">${attempted}/${cases.length}</div>
          <div class="prog-label">Patient cases attempted</div>
          <div class="prog-list">
            ${cases.map((c) => {
              const b = data.cases[c.id];
              return `<div class="prog-item"><span><a href="#/case/${c.id}" style="font-weight:650">${esc(c.title)}</a> <span class="muted">· ${esc(c.short)}</span></span><b>${b ? b.best + '/100 ' + esc(b.grade) : '—'}</b></div>`;
            }).join('')}
          </div>
        </div>

        <div class="prog-card">
          <div class="prog-big">${avg || '—'}</div>
          <div class="prog-label">Average best case score</div>
          <div class="prog-list">
            ${cases.map((c) => {
              const q = data.quiz[c.id];
              return `<div class="prog-item"><span>Quiz · ${esc(c.short)}</span><b>${q ? q.best + '/' + q.total : '—'}</b></div>`;
            }).join('')}
            <div class="prog-item"><span>Quizzes taken</span><b>${quizzesTaken}/${cases.length}</b></div>
          </div>
        </div>

        <div class="prog-card">
          <div class="prog-big">${challengesDone}/${HEART_CHALLENGES.length}</div>
          <div class="prog-label">Heart Lab challenges solved</div>
          <div class="prog-list">
            ${HEART_CHALLENGES.map((ch) => `<div class="prog-item"><span>${esc(ch.title)}</span><b>${data.challenges[ch.id] ? 'Solved' : '—'}</b></div>`).join('')}
          </div>
          <div style="margin-top:12px"><a class="btn btn-ghost btn-sm" href="#/heart">${icon('heart', 15)} Open Heart Lab</a></div>
        </div>

        <div class="prog-card">
          <div class="prog-big">${data.heartUses || 0}</div>
          <div class="prog-label">Heart Lab actions tried (drugs, events, slider changes)</div>
          <div class="prog-list">
            <div class="prog-item"><span>MAP predictions</span><b>${pred.total ? pred.right + ' of ' + pred.total + ' right' : '—'}</b></div>
            <div class="prog-item"><span>Language for AI answers</span><b>${data.language === 'am' ? 'አማርኛ' : 'English'}</b></div>
            <div class="prog-item"><span>This device</span><b id="offlineRow">Checking…</b></div>
            ${isIOS && !isStandalone() ? '<div class="prog-item"><span>Install on iPhone</span><b>Share → Add to Home Screen</b></div>' : ''}
          </div>
          <div style="margin-top:14px"><button class="btn btn-danger btn-sm" id="clearData">${icon('refresh', 14)} Clear saved progress</button></div>
        </div>
      </div>

      <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-primary" href="#/case/dka">Start a case ${icon('arrow', 16)}</a>
        <a class="btn btn-ghost" href="#/heart">${icon('heart', 16)} Heart Lab</a>
      </div>
      <p class="muted" style="font-size:.78rem;margin-top:14px">AI answers support English and Amharic (beta). Case text, labs and quizzes stay in English because exams are in English.</p>
    </div>`;

  const row = container.querySelector('#offlineRow');
  if (row) {
    const update = () => {
      if (navigator.onLine === false) { row.textContent = 'Offline — simulations work'; return; }
      if (!('caches' in window)) { row.textContent = 'Offline cache not supported'; return; }
      caches.keys().then((keys) => {
        if (!document.body.contains(row)) return;
        row.textContent = keys.some((k) => k.indexOf('medmove') === 0) ? 'Offline ready (cached)' : 'Not cached yet — load once online';
      }).catch(() => { if (document.body.contains(row)) row.textContent = 'Status unknown'; });
    };
    update();
    const ac = new AbortController();
    window.addEventListener('online', update, { signal: ac.signal });
    window.addEventListener('offline', update, { signal: ac.signal });
    container.addEventListener('medmove:leave', () => ac.abort(), { once: true });
  }

  const clearBtn = container.querySelector('#clearData');
  let armed = false;
  let armTimer = null;
  clearBtn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      clearBtn.textContent = 'Tap again to clear everything';
      armTimer = setTimeout(() => { armed = false; clearBtn.innerHTML = `${icon('refresh', 14)} Clear saved progress`; }, 4000);
      return;
    }
    if (armTimer) clearTimeout(armTimer);
    setData({ cases: {}, quiz: {}, challenges: {}, heartUses: 0, predict: { right: 0, total: 0 }, lastReport: {} });
    try { localStorage.removeItem(V2_KEY); } catch { /* private mode or blocked storage */ }
    try { sessionStorage.removeItem('medmove.last'); } catch { /* ignore */ }
    toast('info', 'Progress cleared', 'Your saved scores and learning history on this device were removed.');
    renderProgress(container);
  });
}

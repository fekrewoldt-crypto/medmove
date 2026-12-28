// Quick-jump palette (Cmd/Ctrl+K or the header Jump button): search every feature by name, tag or
// area and open it without hunting through the hubs. Lazy-loaded on first open; keyboard first.
import { AREAS, WORKS, areaById, searchWorks } from '../data/catalog.js';
import { esc, icon, trapFocus } from '../utils.js';

let releaseTrap = null;

function groupHtml(list) {
  if (!list.length) {
    return `<div class="jmp-empty">
      <p class="muted">No feature matches that search.</p>
      <div class="jmp-empty-links">
        <button class="btn btn-primary btn-sm" type="button" data-href="#/">Go to Home</button>
        <button class="btn btn-ghost btn-sm" type="button" data-href="#/practice">Open Practise</button>
      </div>
    </div>`;
  }
  const order = AREAS.map((a) => a.id);
  const groups = new Map();
  for (const w of list) {
    if (!groups.has(w.area)) groups.set(w.area, []);
    groups.get(w.area).push(w);
  }
  let idx = 0;
  return order.filter((id) => groups.has(id)).map((id) => {
    const items = groups.get(id).map((w) => {
      const i = idx++;
      return `<button class="jmp-item" id="jmp-opt-${i}" data-index="${i}" data-href="${esc(w.href)}" type="button" role="option" aria-selected="false" tabindex="-1">
        <span class="jmp-ic" aria-hidden="true">${icon(w.icon, 17)}</span>
        <span class="jmp-text"><b>${esc(w.title)}</b><span>${esc(w.tag)} · ${esc(w.blurb)}</span></span>
        <span class="jmp-go" aria-hidden="true">${icon('arrow', 15)}</span>
      </button>`;
    }).join('');
    return `<div class="jmp-group-wrap" role="presentation"><div class="jmp-group" aria-hidden="true">${esc(areaById(id).label)}</div>${items}</div>`;
  }).join('');
}

export function openJump() {
  const root = document.getElementById('modal-root');
  if (!root || document.getElementById('jmpPanel')) return;
  const prevFocus = document.activeElement;

  root.innerHTML = `<div class="jmp-overlay" id="jmpOverlay">
    <div class="jmp-panel" id="jmpPanel" role="dialog" aria-modal="true" aria-label="Jump to a feature">
      <div class="jmp-search">
        <span class="jmp-search-ic" aria-hidden="true">${icon('search', 18)}</span>
        <input class="jmp-input" id="jmpInput" type="text" role="combobox" aria-expanded="true" aria-controls="jmpList"
          aria-autocomplete="list" aria-label="Search features" placeholder="Jump to a feature, for example Night Shift or dose" autocomplete="off" spellcheck="false" />
        <kbd class="jmp-esc">Esc</kbd>
      </div>
      <div class="jmp-list" id="jmpList" role="listbox" aria-label="Features">${groupHtml(WORKS)}</div>
      <div class="jmp-foot" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>
    </div>
  </div>`;

  const panel = root.querySelector('#jmpPanel');
  const overlay = root.querySelector('#jmpOverlay');
  const input = root.querySelector('#jmpInput');
  const listEl = root.querySelector('#jmpList');
  let active = 0;

  const items = () => Array.from(listEl.querySelectorAll('.jmp-item'));

  function setActive(i) {
    const all = items();
    if (!all.length) { input.removeAttribute('aria-activedescendant'); return; }
    active = (i + all.length) % all.length;
    all.forEach((el, n) => {
      const on = n === active;
      el.classList.toggle('active', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    input.setAttribute('aria-activedescendant', all[active].id);
    const cur = all[active];
    if (cur && typeof cur.scrollIntoView === 'function') cur.scrollIntoView({ block: 'nearest' });
  }

  function close() {
    document.removeEventListener('keydown', onKeys, true);
    window.removeEventListener('hashchange', close);
    const trap = releaseTrap;
    releaseTrap = null;
    root.innerHTML = '';
    if (trap && typeof trap.release === 'function') trap.release();
    else if (prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) {
      try { prevFocus.focus(); } catch { /* ignore */ }
    }
  }

  function go(href) {
    const target = String(href || '#/');
    close();
    // A destination is being opened, not a dismissal: drop the focus restored to the Jump button so
    // the router can move focus to the new page heading instead.
    const a = document.activeElement;
    if (a && a !== document.body && typeof a.blur === 'function') a.blur();
    if (location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
    else location.hash = target;
  }

  function refresh() {
    const hits = searchWorks(input.value);
    listEl.innerHTML = groupHtml(hits);
    active = 0;
    setActive(0);
  }

  function onKeys(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Home' && !input.value) { e.preventDefault(); setActive(0); }
    else if (e.key === 'End' && !input.value) { e.preventDefault(); setActive(items().length - 1); }
    else if (e.key === 'Enter') {
      const all = items();
      const cur = all[active] || all[0];
      if (cur) { e.preventDefault(); go(cur.dataset.href); }
    }
  }

  input.addEventListener('input', refresh);
  listEl.addEventListener('click', (e) => {
    const item = e.target.closest('.jmp-item');
    if (item) go(item.dataset.href);
    const empty = e.target.closest('[data-href]');
    if (empty && !item) go(empty.dataset.href);
  });
  listEl.addEventListener('mousemove', (e) => {
    const item = e.target.closest('.jmp-item');
    if (!item) return;
    const all = items();
    const n = all.indexOf(item);
    if (n >= 0 && n !== active) setActive(n);
  });
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKeys, true);
  window.addEventListener('hashchange', close);

  releaseTrap = trapFocus(panel, close);
  setActive(0);
  input.focus();
}

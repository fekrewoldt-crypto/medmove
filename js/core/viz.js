// Shared canvas helpers for the physiology lab animations.
// Every drawing follows the theme: document.documentElement.dataset.theme ("light" = Day mode, default dark).
// Pure functions plus canvas calls only; nothing touches the DOM at import time, so Node tests can import the sims.

export function isLightTheme() {
  return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
}

export const FONT = '"Manrope", "Noto Sans Ethiopic", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
export const DISPLAY = '"Space Grotesk", "Manrope", -apple-system, sans-serif';

export function vizPalette() {
  if (isLightTheme()) {
    return {
      bg: '#f7faff', well: '#eaf0fa', grid: 'rgba(23, 43, 87, 0.10)', axis: 'rgba(23, 43, 87, 0.24)',
      text: '#0e1830', muted: '#4a5a80', faint: '#6b7a9c',
      mint: '#0a7d5b', mintSoft: 'rgba(10, 125, 91, 0.2)', blue: '#1d5fd0', blueSoft: 'rgba(29, 95, 208, 0.18)',
      amber: '#a35a05', amberSoft: 'rgba(163, 90, 5, 0.2)', coral: '#c21f3b', coralSoft: 'rgba(194, 31, 59, 0.18)',
      violet: '#6a3fd8', violetSoft: 'rgba(106, 63, 216, 0.2)', dead: '#7d8aa8', greyFill: 'rgba(125, 138, 168, 0.18)',
      oxygen: '#1d5fd0', co2: '#a35a05', bloodHi: '#c21f3b', bloodLo: '#5b5fc7', glass: 'rgba(23, 43, 87, 0.05)'
    };
  }
  return {
    bg: '#0a1328', well: '#081020', grid: 'rgba(148, 170, 220, 0.12)', axis: 'rgba(148, 170, 220, 0.28)',
    text: '#e9f0ff', muted: '#98a8c8', faint: '#7f90b5',
    mint: '#45e3a0', mintSoft: 'rgba(69, 227, 160, 0.22)', blue: '#6cabff', blueSoft: 'rgba(108, 171, 255, 0.22)',
    amber: '#ffbe5c', amberSoft: 'rgba(255, 190, 92, 0.22)', coral: '#ff6479', coralSoft: 'rgba(255, 100, 121, 0.22)',
    violet: '#b195ff', violetSoft: 'rgba(177, 149, 255, 0.22)', dead: '#8ea0c7', greyFill: 'rgba(142, 160, 199, 0.16)',
    oxygen: '#6cabff', co2: '#ffbe5c', bloodHi: '#ff6479', bloodLo: '#8078ff', glass: 'rgba(255, 255, 255, 0.05)'
  };
}

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const fract = (v) => v - Math.floor(v);
export const easeOut = (q) => 1 - (1 - q) * (1 - q);

// Deterministic pseudo-random in [0, 1) for particle indices (no Math.random, so frames are reproducible).
export function rand01(i, salt = 1) {
  const x = Math.sin((i + 1) * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

export function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const q = clamp01(t);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * q)}, ${Math.round(A[1] + (B[1] - A[1]) * q)}, ${Math.round(A[2] + (B[2] - A[2]) * q)})`;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

// Point at fraction u (0..1) along a polyline [[x, y], ...], measured by segment length.
export function buildPath(points) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    segs.push({ x1, y1, x2, y2, len, start: total });
    total += len;
  }
  return {
    total,
    at(u) {
      const d = clamp01(u) * total;
      let s = segs[segs.length - 1];
      for (const seg of segs) { if (d <= seg.start + seg.len) { s = seg; break; } }
      const q = s.len ? clamp01((d - s.start) / s.len) : 0;
      return { x: s.x1 + (s.x2 - s.x1) * q, y: s.y1 + (s.y2 - s.y1) * q };
    }
  };
}

// Dense samples along the same quadratic-through-midpoints curve that tracePolyline draws,
// so particles travelling on buildPath(sampleSmooth(points)) sit exactly inside the drawn tube.
export function sampleSmooth(points, per = 10) {
  if (points.length < 2) return points.slice();
  const out = [[points[0][0], points[0][1]]];
  let cur = points[0];
  const segs = [];
  for (let i = 1; i < points.length - 1; i++) {
    segs.push([points[i], [(points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2]]);
  }
  segs.push([points[points.length - 1], points[points.length - 1]]);
  for (const [c, end] of segs) {
    for (let k = 1; k <= per; k++) {
      const q = k / per;
      const x = (1 - q) * (1 - q) * cur[0] + 2 * (1 - q) * q * c[0] + q * q * end[0];
      const y = (1 - q) * (1 - q) * cur[1] + 2 * (1 - q) * q * c[1] + q * q * end[1];
      out.push([x, y]);
    }
    cur = end;
  }
  return out;
}

// Smooth u -> u curve for vector path drawing (quadratic through midpoints), used for tubules.
export function tracePolyline(ctx, points) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    ctx.quadraticCurveTo(points[i][0], points[i][1], mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last[0], last[1]);
}

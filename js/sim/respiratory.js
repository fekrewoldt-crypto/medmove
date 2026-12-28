// Respiratory Lab: a deterministic, simplified model of ventilation, gas exchange and oxygen transport.
// Units: volumes in mL or L/min, pressures in mmHg or cmH2O, compliance in mL/cmH2O, resistance as a multiple of normal.
// See LAB.assumptions for every simplification, and docs/PLAN.md for the lab contract.
import { clamp, round } from '../core/lab.js';
import { vizPalette, FONT, DISPLAY, fract, clamp01, rand01, mixHex, roundRect } from '../core/viz.js';

const PATM = 760;          // mmHg, sea level. Gondar (~2,200 m) has a lower barometric pressure.
const PH2O = 47;           // mmHg, water vapour pressure at 37 C
const RQ = 0.8;            // respiratory quotient
const HB_G_DL = 15;        // haemoglobin, g/dL
const O2_PER_G = 1.34;     // mL O2 bound per gram of haemoglobin
const DISSOLVED = 0.003;   // mL O2 per dL per mmHg
const SV_PAO2 = 40;        // mixed venous PO2, mmHg
const SV_SAT = 0.70;       // mixed venous saturation
const P50_BASE = 26.6;     // mmHg at pH 7.4
const HILL_N = 2.7;        // Hill coefficient of the oxygen dissociation curve
const RAW_NORMAL = 2.0;    // cmH2O/L/s
const INSP_FRACTION = 0.35; // inspiratory share of one breath cycle

export const P50_AT_7_4 = P50_BASE;

export function p50Of(ph) {
  return P50_BASE * Math.pow(10, 0.48 * (7.4 - ph));
}

// Hill equation: saturation fraction (0..1) for a given partial pressure.
export function satOf(po2, p50) {
  if (!(po2 > 0)) return 0;
  const x = Math.pow(po2 / p50, HILL_N);
  return x / (1 + x);
}

export function contentOf(po2, p50) {
  return O2_PER_G * HB_G_DL * satOf(po2, p50) + DISSOLVED * Math.max(0, po2);
}

// Finds the PaO2 whose blood oxygen content equals cao2 (content is monotonic in PO2). Bisection, deterministic.
export function solvePao2(cao2, p50) {
  let lo = 1, hi = 700;
  if (cao2 <= contentOf(lo, p50)) return lo;
  if (cao2 >= contentOf(hi, p50)) return hi;
  for (let i = 0; i < 44; i++) {
    const mid = (lo + hi) / 2;
    if (contentOf(mid, p50) < cao2) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export const INPUTS = [
  { key: 'rr', label: 'Respiratory rate', min: 4, max: 40, step: 1, unit: '/min', hint: 'Breaths per minute.' },
  { key: 'vt', label: 'Tidal volume', min: 150, max: 1000, step: 10, unit: 'mL', hint: 'Volume of one breath.' },
  { key: 'vd', label: 'Dead space', min: 50, max: 350, step: 10, unit: 'mL', hint: 'Volume of each breath that fills the conducting airways and never reaches an alveolus.' },
  { key: 'raw', label: 'Airway resistance', min: 0.5, max: 8, step: 0.1, unit: 'x normal', hint: 'Narrowed or obstructed airways raise the pressure needed to move air.' },
  { key: 'comp', label: 'Lung compliance', min: 20, max: 200, step: 5, unit: 'mL/cmH2O', hint: 'Change in lung volume per unit of pressure. Lower means stiffer lungs.' },
  { key: 'fio2', label: 'Inspired oxygen (FiO2)', min: 21, max: 100, step: 1, unit: '%', hint: 'Fraction of oxygen in inspired air. Room air is 21%.' },
  { key: 'vo2', label: 'Oxygen consumption (VO2)', min: 150, max: 800, step: 10, unit: 'mL/min', hint: 'How fast the body uses oxygen. CO2 production is 0.8 x VO2 at rest.' },
  { key: 'shunt', label: 'Right-to-left shunt', min: 0, max: 30, step: 1, unit: '%', hint: 'Share of blood that bypasses ventilated alveoli (pneumonia, oedema).' },
  { key: 'ph', label: 'Blood pH (curve shift only)', min: 7.0, max: 7.6, step: 0.02, unit: '', hint: 'Shifts the oxygen dissociation curve (Bohr effect). It is not calculated from CO2 in this model.' }
];

export function defaults() {
  return { rr: 14, vt: 500, vd: 150, raw: 1, comp: 100, fio2: 21, vo2: 250, shunt: 2, ph: 7.4 };
}

export function setInput(state, key, value) {
  const def = INPUTS.find((i) => i.key === key);
  const next = structuredClone(state);
  if (!def) return next;
  const v = Number(value);
  if (Number.isFinite(v)) next[key] = clamp(v, def.min, def.max);
  return next;
}

export function derived(s) {
  const fio2 = s.fio2 / 100;
  const ve = (s.vt * s.rr) / 1000;                              // L/min
  const va = Math.max(0, ((s.vt - s.vd) * s.rr) / 1000);        // L/min: only air reaching alveoli
  const vdvt = s.vt > 0 ? Math.min(100, (s.vd / s.vt) * 100) : 0;
  const vco2 = RQ * s.vo2;                                      // mL/min
  // Alveolar ventilation equation with the 0.863 constant (VE in L/min BTPS, VCO2 in mL/min STPD, P in mmHg).
  const paco2 = va < 0.05 ? 200 : clamp((vco2 * 0.863) / va, 8, 200);
  const piO2 = fio2 * (PATM - PH2O);
  // Alveolar gas equation: PAO2 = PiO2 - PaCO2 / RQ.
  const pao2Alv = Math.max(5, piO2 - paco2 / RQ);
  const p50 = p50Of(s.ph);
  const ccO2 = contentOf(pao2Alv, p50);                         // end-capillary blood
  const cvO2 = O2_PER_G * HB_G_DL * SV_SAT + DISSOLVED * SV_PAO2;
  const shunt = s.shunt / 100;
  const caO2 = (1 - shunt) * ccO2 + shunt * cvO2;              // shunt equation
  const pao2 = solvePao2(caO2, p50);
  const saO2 = satOf(pao2, p50);
  const aaGradient = Math.max(0, pao2Alv - pao2);
  // Estimate of peak pressure to breathe = elastic pressure + resistive pressure, with a fixed inspiratory time.
  const inspTime = INSP_FRACTION * (60 / s.rr);
  const flow = (s.vt / 1000) / inspTime;                        // L/s
  const elastic = s.vt / s.comp;                                // cmH2O
  const resistive = s.raw * RAW_NORMAL * flow;                  // cmH2O
  const pip = elastic + resistive;

  const x = {
    ve: round(ve, 2), va: round(va, 2), vdvt: Math.round(vdvt),
    paco2: round(paco2, 1), pao2Alv: round(pao2Alv, 1), pao2: round(pao2, 1),
    spo2: round(saO2 * 100, 1), aag: round(aaGradient, 1), cao2: round(caO2, 1),
    pip: round(pip, 1), p50: round(p50, 1), flow: round(flow, 2), elastic: round(elastic, 1), resistive: round(resistive, 1),
    shunt: s.shunt, fio2: s.fio2
  };

  const metrics = [
    { key: 'va', label: 'Alveolar ventilation', value: x.va, unit: 'L/min' },
    { key: 've', label: 'Minute ventilation', value: x.ve, unit: 'L/min' },
    { key: 'paco2', label: 'PaCO2', value: x.paco2, unit: 'mmHg' },
    { key: 'spo2', label: 'SpO2', value: x.spo2, unit: '%' },
    { key: 'pao2arterial', label: 'PaO2 (arterial)', value: x.pao2, unit: 'mmHg' },
    { key: 'pao2alv', label: 'PAO2 (alveolar)', value: x.pao2Alv, unit: 'mmHg' },
    { key: 'aag', label: 'A-a gradient', value: x.aag, unit: 'mmHg' },
    { key: 'cao2', label: 'Arterial O2 content', value: x.cao2, unit: 'mL/dL' },
    { key: 'vdvt', label: 'Dead space fraction', value: x.vdvt, unit: '%' },
    { key: 'pip', label: 'Pressure to breathe (est.)', value: x.pip, unit: 'cmH2O' }
  ];

  const flags = [];
  if (x.va < 2.5) flags.push({ tone: 'danger', text: `Alveolar ventilation is very low (${x.va} L/min): CO2 is building up.` });
  if (x.paco2 > 70) flags.push({ tone: 'danger', text: `Severe hypercapnia: PaCO2 ${x.paco2} mmHg.` });
  else if (x.paco2 > 50) flags.push({ tone: 'warn', text: `Hypercapnia: PaCO2 ${x.paco2} mmHg. The lungs are not clearing enough CO2.` });
  else if (x.paco2 < 32) flags.push({ tone: 'warn', text: `Hypocapnia: PaCO2 ${x.paco2} mmHg from more alveolar ventilation than the body needs.` });
  if (x.spo2 < 90) flags.push({ tone: 'danger', text: `Hypoxaemia: SpO2 ${x.spo2}%.` });
  else if (x.spo2 < 94) flags.push({ tone: 'warn', text: `Low oxygen saturation: SpO2 ${x.spo2}%.` });
  if (x.aag > 25) flags.push({ tone: 'warn', text: `Wide A-a gradient (${x.aag} mmHg): oxygen is not crossing into the blood well. Raising FiO2 helps less than expected.` });
  if (x.pip > 15) flags.push({ tone: 'warn', text: `High pressure to breathe (${x.pip} cmH2O): the elastic or resistive load is high.` });
  if (!flags.length) flags.push({ tone: 'good', text: 'Ventilation and gas exchange look normal for this model.' });

  return { metrics, flags, extra: x };
}

// Metric keys used for the before/after table in guided experiments and the key readout.
export const KEY_METRICS = ['va', 'paco2', 'spo2', 'pao2arterial', 'aag', 'pip'];

// One breath split into the part that stays in dead space and the part that reaches alveoli.
export function breathSplit(s) {
  const dead = Math.min(s.vd, s.vt);
  const alv = Math.max(0, s.vt - dead);
  return {
    parts: [
      { label: 'Dead space', ml: dead, tone: 'dead' },
      { label: 'Reaches alveoli', ml: alv, tone: 'alv' }
    ],
    caption: `Each ${s.vt} mL breath: ${dead} mL stays in dead space, ${alv} mL reaches alveoli.`
  };
}

// Animated breathing and gas exchange: airway airflow split into dead space and alveolar air, lungs that
// inflate at the set rate and depth, and a magnified alveolus exchanging O2 and CO2 with a capillary whose
// colour follows SpO2. A shunted vessel bypasses the alveolus in proportion to the shunt slider.
export function drawBreathing(ctx, w, h, s, d, t = 0) {
  const p = vizPalette();
  const x = d.extra;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, w, h);

  // Breath phase: inspiration takes INSP_FRACTION of the cycle, expiration the rest. e runs 0 -> 1 -> 0.
  const phase = fract((t * s.rr) / 60);
  const inhaling = phase < INSP_FRACTION;
  const e = inhaling
    ? 0.5 - 0.5 * Math.cos(Math.PI * (phase / INSP_FRACTION))
    : 0.5 + 0.5 * Math.cos(Math.PI * ((phase - INSP_FRACTION) / (1 - INSP_FRACTION)));
  const deadShare = x.vdvt / 100;
  const alvFrac = Math.max(0, Math.min(1, (s.vt - Math.min(s.vd, s.vt)) / Math.max(1, s.vt)));
  const lungTone = mixHex(p.mint, p.dead, deadShare);

  ctx.textBaseline = 'alphabetic';

  // ---- left: airway and lungs ----
  const tubeX = 142, tubeW = 20, tubeTop = 30, tubeBot = 104;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = p.axis;
  roundRect(ctx, tubeX, tubeTop, tubeW, tubeBot - tubeTop, 10);
  ctx.stroke();

  // air dots travel down the trachea while inhaling and back up while exhaling
  for (let i = 0; i < 12; i++) {
    const u = fract((i + 0.5) / 12 + e);
    const cx = tubeX + tubeW / 2 + (rand01(i, 3) - 0.5) * 8;
    const cy = tubeTop + 9 + u * (tubeBot - tubeTop - 18);
    ctx.globalAlpha = inhaling ? 0.95 : 0.6;
    ctx.fillStyle = (i + 0.5) / 12 < deadShare ? p.dead : p.mint;
    ctx.beginPath(); ctx.arc(cx, cy, 2.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // bronchi
  ctx.strokeStyle = lungTone;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(152, tubeBot - 4); ctx.lineTo(118, 132); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(152, tubeBot - 4); ctx.lineTo(186, 132); ctx.stroke();
  ctx.globalAlpha = 1;

  // lungs inflate with the breath; the amplitude shrinks when most of the breath is dead space
  const grow = 4 + 7 * e * alvFrac;
  const drawLung = (cx, cy) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52 + grow, 62 + grow * 1.1, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = lungTone;
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = lungTone;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    // small alveolar sacs inside the lobe
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.6;
      const sx = cx + Math.cos(a) * 18, sy = cy + Math.sin(a) * 22;
      ctx.beginPath();
      ctx.arc(sx, sy, 5 + 2.5 * e * alvFrac, 0, Math.PI * 2);
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = lungTone;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  drawLung(96, 182);
  drawLung(196, 182);

  // diaphragm drops on inspiration
  ctx.strokeStyle = p.amber;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(34, 258);
  ctx.quadraticCurveTo(146, 258 + 14 * e, 258, 258);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // labels and legend
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = p.muted;
  ctx.fillText(`RR ${s.rr}/min`, 132, 52);
  ctx.fillText(`VT ${s.vt} mL`, 132, 70);
  ctx.textAlign = 'left';
  ctx.fillStyle = p.dead;
  roundRect(ctx, 176, 44, 9, 9, 2); ctx.fill();
  ctx.fillStyle = p.muted;
  ctx.fillText('Dead space', 190, 53);
  ctx.fillStyle = p.mint;
  roundRect(ctx, 176, 66, 9, 9, 2); ctx.fill();
  ctx.fillStyle = p.muted;
  ctx.fillText('To alveoli', 190, 75);

  // ---- right: alveolus and capillary ----
  const ax = 392, ay = 142;
  const ar = 50 + 10 * e * alvFrac + 4 * alvFrac;
  const airTone = mixHex(p.mint, p.dead, deadShare);
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = airTone;
  ctx.fill();
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = airTone;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // O2 moves from the alveolus into the capillary; the amount follows FiO2, shunt and alveolar air
  const o2Transfer = clamp01((s.fio2 / 100) * (1 - s.shunt / 100) * (0.2 + 0.8 * alvFrac));
  ctx.fillStyle = p.oxygen;
  for (let i = 0; i < 12; i++) {
    if ((i + 0.5) / 12 > 0.06 + o2Transfer * 1.1) continue;
    const a = rand01(i, 5) * Math.PI * 2;
    const r0 = ar * 0.55 * (0.4 + 0.6 * rand01(i, 9));
    const sx = ax + Math.cos(a) * r0, sy = ay + Math.sin(a) * r0;
    const ex = 322 + i * 26, ey = 222 + rand01(i, 7) * 16;
    const q = fract(t * 0.42 + i / 12);
    const mx = (sx + ex) / 2 + 18, my = Math.min(sy, ey) - 6;
    const px = (1 - q) * (1 - q) * sx + 2 * (1 - q) * q * mx + q * q * ex;
    const py = (1 - q) * (1 - q) * sy + 2 * (1 - q) * q * my + q * q * ey;
    ctx.globalAlpha = Math.sin(Math.PI * q) * 0.95;
    ctx.beginPath(); ctx.arc(px, py, 2.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // capillary: venous colour on the left, arterial colour on the right, set by SpO2
  const capX = 296, capW = 332, capY = 214, capH = 36;
  const grad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
  grad.addColorStop(0, p.bloodLo);
  grad.addColorStop(1, mixHex(p.bloodLo, p.bloodHi, clamp01(x.spo2 / 100)));
  roundRect(ctx, capX, capY, capW, capH, 18);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = p.axis;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // CO2 diffuses the other way, more when PaCO2 is high and alveolar ventilation is present
  const co2Flow = clamp01((x.paco2 - 22) / 70) * (0.15 + 0.85 * alvFrac);
  ctx.fillStyle = p.co2;
  for (let i = 0; i < 8; i++) {
    if ((i + 0.5) / 8 > 0.05 + co2Flow) continue;
    const sx = 330 + i * 32, sy = 238 + rand01(i, 11) * 8;
    const a = rand01(i, 13) * Math.PI * 2;
    const ex = ax + Math.cos(a) * ar * 0.5, ey = ay + Math.sin(a) * ar * 0.5 + 6;
    const q = fract(t * 0.38 + i / 8 + 0.3);
    const mx = (sx + ex) / 2 - 14, my = Math.max(sy, ey) + 4;
    const px = (1 - q) * (1 - q) * sx + 2 * (1 - q) * q * mx + q * q * ex;
    const py = (1 - q) * (1 - q) * sy + 2 * (1 - q) * q * my + q * q * ey;
    ctx.globalAlpha = Math.sin(Math.PI * q) * 0.9;
    ctx.beginPath(); ctx.arc(px, py, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // shunt: blood that skips the alveolus, drawn below the capillary
  const sh = clamp01(s.shunt / 30);
  ctx.strokeStyle = p.coral;
  ctx.lineWidth = 2 + 3 * sh;
  ctx.globalAlpha = 0.25 + 0.65 * sh;
  ctx.setLineDash([7, 6]);
  ctx.lineDashOffset = -t * 26;
  ctx.beginPath();
  ctx.moveTo(capX + 6, capY + capH);
  ctx.bezierCurveTo(capX + 6, 282, capX + 186, 282, capX + 186, capY + capH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.globalAlpha = 1;
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = p.coral;
  ctx.fillText(`Shunt ${s.shunt}%`, capX + 196, 279);

  // readouts and legend
  ctx.textAlign = 'right';
  ctx.font = `700 15px ${DISPLAY}`;
  ctx.fillStyle = p.mint;
  ctx.fillText(`SpO2 ${x.spo2}%`, w - 14, 40);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = p.co2;
  ctx.fillText(`PaCO2 ${x.paco2} mmHg`, w - 14, 58);
  ctx.fillStyle = p.oxygen;
  ctx.fillText(`PAO2 ${x.pao2Alv} mmHg`, w - 14, 76);
  ctx.fillStyle = p.oxygen;
  ctx.fillText('● O2 into blood', w - 14, 102);
  ctx.fillStyle = p.co2;
  ctx.fillText('● CO2 into air', w - 14, 118);
  ctx.textAlign = 'center';
  ctx.fillStyle = p.muted;
  ctx.font = `600 10px ${FONT}`;
  ctx.fillText('ALVEOLUS', ax, ay + 4);
}

export function breathingCaption(s, d) {
  const x = d.extra;
  const va = x.va;
  return `Breathing ${s.rr}/min at ${s.vt} mL. ${x.vdvt}% of each breath stays in dead space, so ${va} L/min reaches the alveoli. Shunt ${s.shunt}% of blood skips the alveolus.`;
}

// Oxygen dissociation curve for the current pH, with the pH 7.4 reference and the current arterial point.
// The arterial dot pulses gently so the live point is easy to find.
export function drawOdc(ctx, w, h, s, d, t = 0) {
  const p = vizPalette();
  const L = 48, R = 14, T = 16, B = 34;
  const pw = w - L - R, ph = h - T - B;
  const X = (po2) => L + (Math.max(0, Math.min(100, po2)) / 100) * pw;
  const Y = (sat) => T + (1 - Math.max(0, Math.min(100, sat)) / 100) * ph;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.font = `12px ${FONT}`;
  ctx.lineWidth = 1;
  // grid and ticks
  ctx.strokeStyle = p.grid;
  ctx.fillStyle = p.muted;
  for (let v = 0; v <= 100; v += 20) {
    ctx.beginPath(); ctx.moveTo(X(v), T); ctx.lineTo(X(v), T + ph); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(L + pw, Y(v)); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillText(String(v), X(v), T + ph + 16);
    ctx.textAlign = 'right'; ctx.fillText(v + '%', L - 7, Y(v) + 4);
  }
  ctx.textAlign = 'center';
  ctx.fillText('PO2 (mmHg)', L + pw / 2, h - 6);
  ctx.save(); ctx.translate(13, T + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('SaO2', 0, 0); ctx.restore();

  const curve = (p50, color, width, dash) => {
    ctx.beginPath();
    for (let po2 = 0; po2 <= 100; po2 += 1) {
      const x = X(po2), y = Y(satOf(po2, p50) * 100);
      if (po2 === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
    ctx.stroke(); ctx.setLineDash([]);
  };
  if (Math.abs(s.ph - 7.4) > 0.005) curve(P50_BASE, p.dead, 1.5, [5, 5]);
  curve(p50Of(s.ph), p.blue, 3, []);

  // current arterial point with a soft pulse ring
  const px = X(d.extra.pao2), py = Y(d.extra.spo2);
  const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
  ctx.fillStyle = p.mint;
  ctx.globalAlpha = 0.28 * (1 - pulse);
  ctx.beginPath(); ctx.arc(px, py, 6 + 9 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = p.bg;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = p.text;
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = px > L + pw - 180 ? 'right' : 'left';
  const lx = px > L + pw - 180 ? px - 10 : px + 10;
  ctx.fillText(`PaO2 ${d.extra.pao2} · SpO2 ${d.extra.spo2}%`, lx, Math.max(T + 14, py - 10));
}

export function odcCaption(s, d) {
  const shift = s.ph < 7.39 ? 'to the right (acidosis), which unloads more oxygen at the same tissue PO2' : s.ph > 7.41 ? 'to the left (alkalosis), which holds oxygen more tightly' : 'neither way (normal pH)';
  const ref = Math.abs(s.ph - 7.4) > 0.005 ? ' Dashed line: pH 7.4 reference.' : '';
  return `P50 = ${d.extra.p50} mmHg at pH ${s.ph.toFixed(2)}. The curve shifts ${shift}.${ref} Green dot: the current arterial point.`;
}

export const GUIDED = [
  {
    id: 'deadspace', title: 'Breathing through a long tube', concepts: ['alveolar_ventilation'],
    question: 'Dead space rises from 150 to 300 mL while the rate and depth of breathing stay the same. What do you predict?',
    setup: { vd: 300 },
    predict: ['Alveolar ventilation falls and PaCO2 rises', 'Alveolar ventilation rises and PaCO2 falls', 'Nothing changes, because minute ventilation is the same'],
    correctPredict: 0,
    check: (d) => d.extra.va < 3.1 && d.extra.paco2 > 55,
    explain: 'Minute ventilation is unchanged (500 mL x 14 = 7.0 L/min), but half of every breath now fills dead space. Alveolar ventilation falls from 4.9 to 2.8 L/min, so the same CO2 production is spread over less fresh air and PaCO2 climbs above 60 mmHg.'
  },
  {
    id: 'tachypnea_shallow', title: 'Fast, shallow breathing', concepts: ['pulmonary_ventilation', 'alveolar_ventilation'],
    question: 'A person breathes 30 times a minute with a tidal volume of 220 mL. Minute ventilation is 6.6 L/min, near normal. What happens to alveolar ventilation?',
    setup: { rr: 30, vt: 220 },
    predict: ['It rises because the respiratory rate is high', 'It falls because most of each small breath stays in dead space', 'It stays normal because minute ventilation is near normal'],
    correctPredict: 1,
    check: (d) => d.extra.va < 2.5 && d.extra.paco2 > 70,
    explain: 'With a 220 mL breath and 150 mL of dead space, only 70 mL reaches the alveoli. Thirty of those small breaths give 2.1 L/min of alveolar ventilation, less than half of normal, and PaCO2 rises steeply. Minute ventilation alone can look reassuring while the alveoli are under-ventilated.'
  },
  {
    id: 'increased_resistance', title: 'Narrowed airways', concepts: ['airway_resistance'],
    question: 'Airway resistance rises to 8 times normal while the person keeps the same rate and depth of breathing (14/min, 500 mL). What changes?',
    setup: { raw: 8 },
    predict: ['More pressure is needed for each breath, while the gas values stay the same', 'PaCO2 falls because air moves faster', 'Haemoglobin rises to carry more oxygen'],
    correctPredict: 0,
    check: (d) => d.extra.pip >= 10 && Math.abs(d.extra.va - 4.9) < 0.05,
    explain: 'If the same tidal volume is moved in the same time, the resistive pressure (resistance x flow) rises from 0.7 to 5.3 cmH2O, so the estimated pressure to breathe climbs above 10 cmH2O. Alveolar ventilation and the blood gases are unchanged because the pattern is fixed. In real asthma or COPD the patient usually cannot keep the same tidal volume, and the breathing pattern then changes too.'
  },
  {
    id: 'reduced_compliance', title: 'Stiff lungs', concepts: ['lung_compliance'],
    question: 'Compliance falls to 40 mL/cmH2O (pulmonary fibrosis) while the person keeps breathing 14/min at 500 mL. What do you predict?',
    setup: { comp: 40 },
    predict: ['The pressure needed to inflate the lungs rises', 'Alveolar ventilation falls automatically', 'PaCO2 falls'],
    correctPredict: 0,
    check: (d) => d.extra.pip >= 13 && Math.abs(d.extra.va - 4.9) < 0.05,
    explain: 'Elastic pressure is tidal volume divided by compliance: 500/40 = 12.5 cmH2O, up from 5 cmH2O, so the estimated pressure to breathe rises to about 13 cmH2O. Gas exchange is unchanged here because the model holds the breathing pattern fixed. A real patient with stiff lungs tends to breathe fast and shallow, which lowers alveolar ventilation.'
  },
  {
    id: 'right_to_left_shunt', title: 'Blood that skips the alveoli', concepts: ['gas_exchange'],
    question: 'A 20% right-to-left shunt (for example, lobar pneumonia) opens. The person is breathing room air normally. What do you predict?',
    setup: { shunt: 20 },
    predict: ['PaO2 falls and the A-a gradient widens', 'PaCO2 rises sharply', 'Nothing changes because FiO2 is normal'],
    correctPredict: 0,
    check: (d) => d.extra.aag > 25 && d.extra.shunt >= 15,
    explain: 'One fifth of the blood reaches the artery without meeting ventilated alveoli, so it mixes low-oxygen venous blood into arterial blood. PaO2 falls and the A-a gradient widens past 25 mmHg, while PaCO2 stays near normal. Try raising FiO2 next and watch how far PaO2 recovers: a shunt responds partially, never fully, because the shunted blood never sees the extra oxygen.'
  },
  {
    id: 'oxygen_vs_ventilation', title: 'Oxygen for a ventilation problem', concepts: ['alveolar_ventilation', 'oxygen_transport', 'acid_base_balance'],
    question: 'A person hypoventilates because dead space is 300 mL. They are given 40% oxygen. What do you predict?',
    setup: { vd: 300, fio2: 40 },
    predict: ['PaO2 rises near normal but PaCO2 stays high', 'Both PaO2 and PaCO2 become normal', 'Neither value changes'],
    correctPredict: 0,
    check: (d) => d.extra.paco2 > 55 && d.extra.spo2 >= 98,
    explain: 'Extra oxygen raises alveolar PO2 and corrects the low PaO2, but it does not remove CO2. PaCO2 stays above 55 mmHg because alveolar ventilation is still only 2.8 L/min. This is the key difference: oxygen treats hypoxaemia, ventilation treats hypercapnia. The high CO2 also drives respiratory acidosis in real patients.'
  }
];

export const CHALLENGES = [
  {
    id: 'shunt_oxygen', title: 'The pneumonia shunt', concepts: ['gas_exchange', 'oxygen_transport'],
    brief: 'A patient with lobar pneumonia has a 22% right-to-left shunt. Bring SpO2 to 94% or more. You may change the breathing pattern and FiO2, but leave shunt and pH where they are.',
    setup: { rr: 14, vt: 500, vd: 150, raw: 1, comp: 100, fio2: 21, vo2: 250, shunt: 22, ph: 7.4 },
    check: (d, s) => d.extra.spo2 >= 94 && s.shunt === 22 && s.ph === 7.4,
    hints: [
      'More inspired oxygen raises alveolar PO2. For a shunt, that is the main lever.',
      'Breathing faster or deeper adds a little, but the shunted blood bypasses ventilated alveoli, so it never sees the extra oxygen.',
      'Try FiO2 around 40% and keep the breathing pattern near normal.'
    ],
    explain: 'At a 22% shunt, room air leaves SpO2 near 91%. Raising FiO2 to about 40% lifts alveolar PO2, which raises the oxygen content of the blood that does pass ventilated alveoli, and SpO2 returns above 94%. A shunt cannot be fully corrected with oxygen alone; treating the pneumonia is what closes the shunt.'
  },
  {
    id: 'fibrosis_bronchospasm', title: 'Stiff lungs, tight airways', concepts: ['lung_compliance', 'airway_resistance', 'alveolar_ventilation'],
    brief: 'A patient with pulmonary fibrosis (compliance 45 mL/cmH2O) and bronchospasm (resistance 4 times normal) is breathing 26 times a minute at 500 mL. Bring PaCO2 to 35-45 mmHg while keeping the estimated pressure to breathe at or below 15 cmH2O. Leave compliance, resistance and dead space unchanged.',
    setup: { rr: 26, vt: 500, vd: 150, raw: 4, comp: 45, fio2: 21, vo2: 250, shunt: 2, ph: 7.4 },
    check: (d, s) => d.extra.paco2 >= 35 && d.extra.paco2 <= 45 && d.extra.pip <= 15 && s.comp === 45 && s.raw === 4 && s.vd === 150,
    hints: [
      'PaCO2 depends on alveolar ventilation. Right now the patient is blowing off too much CO2, and at a high pressure.',
      'Slow the rate, and lower the tidal volume a little: deep breaths cost elastic pressure when lungs are stiff.',
      'Try about 16 breaths per minute with a tidal volume near 420 mL.'
    ],
    explain: 'At 26/min and 500 mL, alveolar ventilation is 9.1 L/min (PaCO2 about 19 mmHg), and pressure is above 16 cmH2O: 11.1 elastic + 5.0 resistive. Slowing to about 16/min with 420 mL gives VA = (420 - 150) x 16 = 4.3 L/min, PaCO2 about 40 mmHg, and pressure about 11.9 cmH2O (9.3 elastic + 2.6 resistive).'
  },
  {
    id: 'slow_deep', title: 'Same minute ventilation, different CO2', concepts: ['pulmonary_ventilation', 'alveolar_ventilation'],
    brief: 'Two classmates both breathe 6.4 L/min. One takes 16 breaths of 400 mL; the other 8 breaths of 800 mL. Set the controls so minute ventilation stays at 6.4 L/min and PaCO2 falls to 34 mmHg or less. Keep dead space at 150 mL.',
    setup: { rr: 16, vt: 400, vd: 150, raw: 1, comp: 100, fio2: 21, vo2: 250, shunt: 2, ph: 7.4 },
    check: (d, s) => Math.abs(d.extra.ve - 6.4) <= 0.05 && d.extra.paco2 <= 34 && s.vd === 150,
    hints: [
      'Minute ventilation is rate x tidal volume. Keep that product at 6.4 L/min.',
      'Every breath loses 150 mL of tidal volume to dead space before any gas exchange happens.',
      'Try 8 breaths per minute with 800 mL.'
    ],
    explain: 'At 16 x 400 mL, VA = 250 x 16 = 4.0 L/min and PaCO2 is about 43 mmHg. At 8 x 800 mL, VA = 650 x 8 = 5.2 L/min and PaCO2 falls to about 33 mmHg. Same minute ventilation, less dead-space waste per minute, more CO2 removed.'
  }
];

export const MASTERY = [
  { id: 'resp.m1', q: 'A patient breathes 12 times per minute with a tidal volume of 500 mL and dead space of 150 mL. What is the alveolar ventilation?', options: ['4.2 L/min', '6.0 L/min', '1.8 L/min', '3.5 L/min'], answer: 0, concepts: ['alveolar_ventilation'],
    explain: 'VA = (VT - VD) x RR = (500 - 150) x 12 = 4200 mL/min = 4.2 L/min. 6.0 L/min is minute ventilation, which ignores dead space.' },
  { id: 'resp.m2', q: 'Minute ventilation is held constant. Which change raises PaCO2 the most?', options: ['Increasing dead space', 'Increasing FiO2', 'Increasing lung compliance', 'Increasing blood pH'], answer: 0, concepts: ['alveolar_ventilation'],
    explain: 'More dead space means less of every breath reaches the alveoli, so alveolar ventilation falls and CO2 accumulates. FiO2, compliance and pH do not change alveolar ventilation in this model.' },
  { id: 'resp.m3', q: 'A patient on room air has PaO2 55 mmHg, PaCO2 30 mmHg and an A-a gradient of 45 mmHg. What is the main problem?', options: ['Oxygenation: shunt or V/Q mismatch', 'Hypoventilation', 'Too little inspired oxygen from breathing fast', 'Excess dead space'], answer: 0, concepts: ['gas_exchange'],
    explain: 'PaCO2 is low, not high, so hypoventilation is not the cause. A wide A-a gradient (normal under about 15 mmHg on room air) means oxygen is not crossing into the blood even though ventilation is adequate: a shunt or V/Q mismatch.' },
  { id: 'resp.m4', q: 'At a fixed tidal volume, stiff lungs (low compliance) mainly increase which of the following?', options: ['The pressure needed to inflate the lungs', 'The volume of dead space', 'Alveolar ventilation', 'Haemoglobin concentration'], answer: 0, concepts: ['lung_compliance'],
    explain: 'Elastic pressure = tidal volume / compliance. Lower compliance means more pressure for the same breath. Real patients often also reduce their tidal volume, which then lowers alveolar ventilation.' },
  { id: 'resp.m5', q: 'Which value directly measures the fresh air reaching gas-exchanging alveoli per minute?', options: ['Alveolar ventilation', 'Minute ventilation', 'Peak inspiratory pressure', 'Respiratory quotient'], answer: 0, concepts: ['pulmonary_ventilation', 'alveolar_ventilation'],
    explain: 'Minute ventilation counts air that stays in dead space too. Alveolar ventilation subtracts dead space first, so it is the number tied to CO2 removal.' },
  { id: 'resp.m6', q: 'A patient with hypoxaemia from a 25% right-to-left shunt is given 60% oxygen. What happens?', options: ['PaO2 rises somewhat but does not reach the level expected without a shunt', 'The hypoxaemia corrects completely', 'PaCO2 falls to normal', 'Nothing at all changes'], answer: 0, concepts: ['gas_exchange', 'oxygen_transport'],
    explain: 'Oxygen raises the content of blood that passes ventilated alveoli, so PaO2 rises. But the 25% shunted blood never sees the extra oxygen, so the response is blunted compared with a person without a shunt. It is not true that nothing changes.' }
];

export const ASSUMPTIONS = [
  'Barometric pressure is 760 mmHg (sea level) and water vapour pressure is 47 mmHg. At Gondar, about 2,200 m above sea level, barometric pressure is lower and inspired PO2 falls.',
  'Respiratory quotient is 0.8, so CO2 production is 0.8 x oxygen consumption. The alveolar ventilation equation uses the standard 0.863 constant.',
  'The breathing pattern is set by you: the model does not automatically change rate or tidal volume when compliance, resistance or dead space change.',
  'Haemoglobin is 15 g/dL, mixed venous saturation 70% and mixed venous PO2 40 mmHg. Oxygen content = 1.34 x Hb x saturation + 0.003 x PO2.',
  'The oxygen dissociation curve is a Hill curve with coefficient 2.7 and P50 26.6 mmHg at pH 7.4. The pH control only shifts P50 (right shift in acidosis); pH is not calculated from CO2 in this model.',
  'Shunt is a right-to-left fraction of blood that bypasses ventilated alveoli. Blood oxygen content mixes end-capillary and venous blood in that proportion, and arterial PO2 is solved from the resulting content.',
  'Pressure to breathe is an estimate: elastic pressure (tidal volume / compliance) plus resistive pressure (resistance x inspiratory flow), with inspiration taking 35% of the breath cycle. Normal airway resistance is taken as 2 cmH2O/L/s.',
  'Normal ranges used for the flags: alveolar ventilation about 4-6 L/min at rest, PaCO2 35-45 mmHg, SpO2 94-100% (95-100% on room air), A-a gradient under 15 mmHg on room air, pressure to breathe under 15 cmH2O.'
];

export const LAB = {
  id: 'resp', title: 'Respiratory Lab', system: 'resp', resourceId: 'lab:resp',
  inputs: INPUTS, defaults, setInput, derived,
  guided: GUIDED, challenges: CHALLENGES, mastery: MASTERY, assumptions: ASSUMPTIONS,
  keyMetrics: KEY_METRICS, breathSplit,
  // Animated visuals: breathing + gas exchange first (kept as #labCanvas), then the oxygen dissociation curve.
  canvases: [
    { id: 'labCanvas', title: 'Breathing and gas exchange', draw: drawBreathing, caption: breathingCaption, width: 640, height: 290, ariaLabel: 'Animated lungs, alveolus and capillary showing airflow, gas exchange and shunt' },
    { id: 'labCanvas2', title: 'Oxygen dissociation curve', draw: drawOdc, caption: odcCaption, width: 640, height: 260, ariaLabel: 'Oxygen dissociation curve with the current arterial point' }
  ],
  // Single-canvas contract kept for older callers.
  drawCanvas: drawOdc, canvasCaption: odcCaption, canvasTitle: 'Oxygen dissociation curve'
};

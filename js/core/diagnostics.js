// Diagnostic Interpretation Studio data and grading. Content comes from content/diagnostics/*.json
// (schema medmove.content/1, see docs/PACKAGE_SPEC.md). Grading is deterministic and unit tested.

export const MODALITIES = {
  abg: { id: 'abg', name: 'Arterial blood gas', short: 'ABG' },
  ecg: { id: 'ecg', name: 'ECG (described tracing)', short: 'ECG' },
  cbc: { id: 'cbc', name: 'Full blood count', short: 'CBC' },
  electrolytes: { id: 'electrolytes', name: 'Urea and electrolytes', short: 'U&E' },
  urinalysis: { id: 'urinalysis', name: 'Urinalysis', short: 'Urine' }
};

let cache = null;

export async function loadDiagnostics(force = false) {
  if (cache && !force) return cache;
  const mres = await fetch('content/manifest.json');
  if (!mres.ok) throw new Error('Could not load the content manifest (' + mres.status + ')');
  const manifest = await mres.json();
  const files = (((manifest.packages || {}).diagnostics || {}).files) || [];
  const lists = await Promise.all(files.map(async (f) => {
    const res = await fetch('content/' + f);
    if (!res.ok) throw new Error('Could not load ' + f + ' (' + res.status + ')');
    return res.json();
  }));
  const items = lists.flatMap((e) => (e.items || []).map((it) => ({ ...it, modality: it.modality || 'abg' })));
  cache = { manifest, items };
  return cache;
}

export function filterDiagnostics(items, { modality = 'all', q = '' } = {}) {
  const tokens = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return (items || []).filter((it) => {
    if (modality !== 'all' && it.modality !== modality) return false;
    if (!tokens.length) return true;
    const hay = [it.id, it.title, it.brief, (it.tags || []).join(' '), (MODALITIES[it.modality] || {}).name || ''].join(' ').toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

// Grades one step response. Response is an array of option ids (multi_select), an option id (single_select), or a number/string (numeric).
export function gradeStep(step, response) {
  if (!step) return { correct: false, detail: 'missing step' };
  if (step.kind === 'multi_select') {
    const want = (step.answer || []).slice().sort().join('|');
    const got = (Array.isArray(response) ? response.slice() : []).sort().join('|');
    return { correct: Boolean(want) && want === got, detail: got };
  }
  if (step.kind === 'single_select') {
    return { correct: response === step.answer, detail: String(response) };
  }
  if (step.kind === 'numeric') {
    const num = Number(response);
    const a = step.answer || {};
    const okNum = Number.isFinite(num) && Number.isFinite(a.value) && Math.abs(num - a.value) <= Math.abs(Number(a.tolerance) || 0) + 1e-9;
    return { correct: okNum, detail: String(response) };
  }
  return { correct: false, detail: 'unknown step kind' };
}

// Per-option feedback after a step is checked: state is correct | wrong (chosen and wrong) | missed (correct but not chosen) | neutral.
export function stepFeedback(step, response) {
  if (!step) return [];
  if (step.kind === 'numeric') {
    const a = step.answer || {};
    const g = gradeStep(step, response);
    return [{ kind: 'numeric', correct: g.correct, expected: a.value, unit: a.unit, tolerance: a.tolerance }];
  }
  const chosen = new Set(step.kind === 'multi_select' ? (Array.isArray(response) ? response : []) : [response]);
  const answers = new Set(step.kind === 'multi_select' ? (step.answer || []) : [step.answer]);
  return (step.options || []).map((o) => {
    let state = 'neutral';
    if (answers.has(o.id)) state = chosen.has(o.id) ? 'correct' : 'missed';
    else if (chosen.has(o.id)) state = 'wrong';
    return { id: o.id, text: o.text, explain: o.explain, state };
  });
}

const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

// Turns the modality-specific data object into labelled report rows for display. Unknown fields are ignored rather than guessed.
export function dataRows(modality, d = {}) {
  const rows = [];
  const add = (label, value, unit) => { if (value !== undefined && value !== null && value !== '') rows.push({ label, value: String(value), unit: unit || '' }); };
  if (modality === 'abg') {
    add('pH', n(d.ph));
    add('PaCO2', n(d.paCO2_mmHg), 'mmHg');
    add('HCO3', n(d.hco3_mmolL), 'mmol/L');
    add('PaO2', n(d.paO2_mmHg), 'mmHg');
    add('SaO2', n(d.saO2_percent), '%');
    if (d.fio2 !== undefined) add('Inspired oxygen (FiO2)', Math.round(d.fio2 * 100) + '%');
    add('Base excess', n(d.baseExcess_mmolL), 'mmol/L');
    add('Lactate', n(d.lactate_mmolL), 'mmol/L');
    add('Sodium', n(d.sodium_mmolL), 'mmol/L');
    add('Chloride', n(d.chloride_mmolL), 'mmol/L');
    add('Potassium', n(d.potassium_mmolL), 'mmol/L');
    add('Glucose', n(d.glucose_mg_dL), 'mg/dL');
    add('Haemoglobin', n(d.hemoglobin_gdL), 'g/dL');
    add('Albumin', n(d.albumin_gdL), 'g/dL');
  } else if (modality === 'ecg') {
    add('Rate', n(d.rate_bpm), 'bpm');
    add('Regularity', d.rhythm_regularity);
    add('P waves', d.p_waves);
    add('PR interval', n(d.pr_ms), d.pr_ms !== undefined && d.pr_ms !== null ? 'ms' : '');
    add('QRS duration', n(d.qrs_ms), 'ms');
    add('QT interval', n(d.qt_ms), 'ms');
    add('Axis', n(d.axis_deg), d.axis_deg !== undefined && d.axis_deg !== null ? 'degrees' : '');
    add('ST segments', d.st_segments);
    add('T waves', d.t_waves);
    add('Leads affected', Array.isArray(d.leads_affected) ? d.leads_affected.join(', ') : '');
  } else if (modality === 'cbc') {
    add('Haemoglobin', n(d.hemoglobin_gdL), 'g/dL');
    add('Haematocrit', n(d.hematocrit_percent), '%');
    add('Red cells', n(d.rbc_million_per_uL), 'x10^12/L');
    add('White cells', n(d.wbc_10e9_L), 'x10^9/L');
    add('Platelets', n(d.platelets_10e9_L), 'x10^9/L');
    add('MCV', n(d.mcv_fL), 'fL');
    add('MCH', n(d.mch_pg), 'pg');
    add('MCHC', n(d.mchc_gdL), 'g/dL');
    add('RDW', n(d.rdw_percent), '%');
    add('Reticulocytes', n(d.reticulocyte_percent), '%');
    if (d.differential_pct) for (const [k, v] of Object.entries(d.differential_pct)) add('Differential: ' + k, n(v), '%');
  } else if (modality === 'electrolytes') {
    add('Sodium', n(d.sodium_mmolL), 'mmol/L');
    add('Potassium', n(d.potassium_mmolL), 'mmol/L');
    add('Chloride', n(d.chloride_mmolL), 'mmol/L');
    add('Bicarbonate', n(d.bicarbonate_mmolL), 'mmol/L');
    add('Urea', n(d.urea_mmolL), 'mmol/L');
    add('Creatinine', n(d.creatinine_umolL), 'umol/L');
    add('Glucose', n(d.glucose_mg_dL), 'mg/dL');
    add('Calcium', n(d.calcium_mmolL), 'mmol/L');
    add('Anion gap', n(d.anionGap_mmolL), 'mmol/L');
    add('Osmolality', n(d.osmolality_mOsmKg), 'mOsm/kg');
  } else if (modality === 'urinalysis') {
    add('Appearance', d.appearance);
    add('Protein', d.protein);
    add('Glucose', d.glucose);
    add('Ketones', d.ketones);
    add('Blood', d.blood);
    add('Leukocyte esterase', d.leukocyte_esterase);
    add('Nitrites', d.nitrites);
    add('Specific gravity', n(d.specific_gravity));
    add('pH', n(d.ph));
    if (d.microscopy) {
      add('Red cells (/hpf)', n(d.microscopy.rbc_per_hpf));
      add('White cells (/hpf)', n(d.microscopy.wbc_per_hpf));
      add('Casts', Array.isArray(d.microscopy.casts) ? (d.microscopy.casts.join(', ') || 'none seen') : '');
      add('Crystals', Array.isArray(d.microscopy.crystals) ? (d.microscopy.crystals.join(', ') || 'none seen') : '');
      add('Bacteria', Array.isArray(d.microscopy.bacteria) ? (d.microscopy.bacteria.join(', ') || 'none seen') : d.microscopy.bacteria);
    }
  }
  return rows;
}

// Extra free-text lines that do not fit a label/value row (the ECG tracing description and any data.note).
export function dataNotes(modality, d = {}) {
  const notes = [];
  if (modality === 'ecg' && d.rhythm_description) notes.push({ label: 'Tracing description', text: d.rhythm_description });
  if (d.note) notes.push({ label: 'Note', text: d.note });
  return notes;
}

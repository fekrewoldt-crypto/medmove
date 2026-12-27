// Validates a MedMove content package (question bank, diagnostics, OSCE) against docs/PACKAGE_SPEC.md.
// Run: node scripts/content_check.mjs <contentDir>      (exits 1 on any error)
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SYSTEMS, SUBJECTS, CONCEPTS } from '../js/core/concepts.js';

const DIR = resolve(process.argv[2] || 'content');
const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

const CONCEPT_IDS = new Set(CONCEPTS.map((c) => c.id));
const DIAG_MODALITIES = ['abg', 'ecg', 'cbc', 'electrolytes', 'urinalysis'];
const ECG_KEYS = new Set(['rate_bpm', 'rhythm_description', 'pr_ms', 'qrs_ms', 'qt_ms', 'axis_deg', 'p_waves', 'rhythm_regularity', 'st_segments', 't_waves', 'leads_affected', 'note']);
const ABG_KEYS = new Set(['ph', 'paCO2_mmHg', 'hco3_mmolL', 'paO2_mmHg', 'saO2_percent', 'fio2', 'baseExcess_mmolL', 'lactate_mmolL', 'sodium_mmolL', 'chloride_mmolL', 'potassium_mmolL', 'glucose_mg_dL', 'albumin_gdL', 'hemoglobin_gdL', 'note']);
const CBC_KEYS = new Set(['hemoglobin_gdL', 'hematocrit_percent', 'rbc_million_per_uL', 'wbc_10e9_L', 'platelets_10e9_L', 'mcv_fL', 'mch_pg', 'mchc_gdL', 'rdw_percent', 'differential_pct', 'reticulocyte_percent', 'note']);
const ELEC_KEYS = new Set(['sodium_mmolL', 'potassium_mmolL', 'chloride_mmolL', 'bicarbonate_mmolL', 'urea_mmolL', 'creatinine_umolL', 'glucose_mg_dL', 'calcium_mmolL', 'anionGap_mmolL', 'osmolality_mOsmKg', 'note']);
const URINE_KEYS = new Set(['appearance', 'protein', 'glucose', 'ketones', 'blood', 'leukocyte_esterase', 'nitrites', 'specific_gravity', 'ph', 'microscopy', 'note']);
const DIPSTICK = new Set(['negative', 'trace', '1+', '2+', '3+', '4+']);
const STOP_TRIGGERS = new Set(['you', 'the', 'have', 'has', 'are', 'is', 'was', 'what', 'tell', 'does', 'did', 'can', 'any', 'your', 'and', 'for', 'with', 'how', 'when', 'why']);

function walkStrings(v, fn, path = '') {
  if (typeof v === 'string') fn(v, path);
  else if (Array.isArray(v)) v.forEach((x, i) => walkStrings(x, fn, `${path}[${i}]`));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walkStrings(x, fn, path ? `${path}.${k}` : k);
}

function checkText(where, item) {
  walkStrings(item, (s, p) => {
    if (s.trim() === '...' || s.includes('...')) err(where, `ellipsis placeholder in ${p}`);
    if (/\b(TODO|TBD|FIXME)\b/i.test(s)) err(where, `placeholder token in ${p}`);
    if (/lorem ipsum|example\.com|\[insert/i.test(s)) err(where, `placeholder text in ${p}`);
    if (/<\/?[a-z][a-z0-9]*[^>]*>/i.test(s)) err(where, `HTML tag in ${p}`);
    if (/\*\*|`|^#{1,6}\s/m.test(s)) err(where, `Markdown syntax in ${p}`);
  });
}

function checkCommon(where, it, idRe) {
  if (typeof it.id !== 'string' || !idRe.test(it.id)) err(where, `bad id ${JSON.stringify(it.id)}`);
  if (!SYSTEMS[it.system]) err(where, `unknown system ${JSON.stringify(it.system)}`);
  if (!SUBJECTS[it.subject]) err(where, `unknown subject ${JSON.stringify(it.subject)}`);
  if (!Array.isArray(it.concepts) || it.concepts.length < 1 || it.concepts.length > 4) err(where, 'concepts must have 1 to 4 ids');
  else for (const c of it.concepts) if (!CONCEPT_IDS.has(c)) err(where, `unknown concept ${c}`);
  if (![1, 2, 3].includes(it.difficulty)) err(where, `difficulty must be 1, 2 or 3 (got ${it.difficulty})`);
  if (!Array.isArray(it.refs) || it.refs.length < 1) err(where, 'refs must contain at least one reference');
  else it.refs.forEach((r, i) => {
    if (!r || typeof r.org !== 'string' || !r.org.trim()) err(where, `refs[${i}] missing org`);
    if (!r || typeof r.title !== 'string' || !r.title.trim()) err(where, `refs[${i}] missing title`);
    if (!r || !Number.isFinite(r.year) || r.year < 1900 || r.year > 2030) err(where, `refs[${i}] missing or implausible year`);
    if (r && r.url !== undefined && !/^https:\/\//.test(String(r.url))) err(where, `refs[${i}] url must be https`);
  });
  const rv = it.review;
  if (!rv || typeof rv !== 'object') err(where, 'missing review metadata');
  else {
    if (!['draft', 'awaiting_review', 'clinically_reviewed', 'needs_updating', 'retired'].includes(rv.status)) err(where, `bad review.status ${rv.status}`);
    if (rv.status === 'clinically_reviewed') {
      if (typeof rv.reviewer !== 'string' || !rv.reviewer.trim()) err(where, 'clinically_reviewed needs a named reviewer');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(rv.date || ''))) err(where, 'clinically_reviewed needs an ISO date');
    } else if (rv.reviewer !== null && rv.reviewer !== undefined) err(where, 'unreviewed item must have reviewer: null');
  }
  checkText(where, it);
}

function readEnvelope(rel, kind) {
  const file = join(DIR, rel);
  if (!existsSync(file)) { err(rel, 'file listed in manifest is missing'); return null; }
  let j;
  try { j = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { err(rel, 'invalid JSON: ' + e.message); return null; }
  if (j.schema !== 'medmove.content/1') err(rel, `schema must be medmove.content/1 (got ${j.schema})`);
  if (j.kind !== kind) err(rel, `kind must be ${kind} (got ${j.kind})`);
  if (typeof j.version !== 'string' || !j.version) err(rel, 'missing version');
  if (!Array.isArray(j.items)) { err(rel, 'items must be an array'); return null; }
  return j.items;
}

function checkOptions(where, options, answers, minOpts, maxOpts) {
  if (!Array.isArray(options) || options.length < minOpts || options.length > maxOpts) { err(where, `needs ${minOpts} to ${maxOpts} options (got ${Array.isArray(options) ? options.length : 'none'})`); return; }
  const ids = options.map((o) => o && o.id);
  if (new Set(ids).size !== ids.length) err(where, 'duplicate option ids');
  for (const o of options) {
    if (!o || typeof o.text !== 'string' || !o.text.trim()) err(where, 'option missing text');
    if (!o || typeof o.explain !== 'string' || o.explain.trim().length < 8) err(where, `option ${o && o.id} needs an explain text`);
  }
  for (const a of answers) if (!ids.includes(a)) err(where, `answer id ${a} is not an option`);
}

// ---------- questions ----------
function checkQuestions(items, rel) {
  const seen = new Set();
  let lastAnswer = null, sameRun = 0;
  items.forEach((it, idx) => {
    const where = `${rel}[${idx}] ${it && it.id}`;
    checkCommon(where, it, /^q\.[a-z0-9-]+\.[0-9]{3}$/);
    if (seen.has(it.id)) err(where, 'duplicate id');
    seen.add(it.id);
    if (typeof it.question !== 'string' || it.question.trim().length < 10) err(where, 'question text missing');
    if (it.vignette !== undefined && (typeof it.vignette !== 'string' || it.vignette.trim().length < 10)) err(where, 'vignette must be a non-empty string');
    if (!it.explanation || typeof it.explanation.correct !== 'string' || it.explanation.correct.trim().length < 20) err(where, 'explanation.correct missing');
    if (!it.explanation || typeof it.explanation.concept !== 'string' || it.explanation.concept.trim().length < 10) err(where, 'explanation.concept missing');
    if (!it.explanation || typeof it.explanation.misconception !== 'string' || it.explanation.misconception.trim().length < 10) err(where, 'explanation.misconception missing');
    if (it.hints !== undefined && (!Array.isArray(it.hints) || it.hints.length > 2)) err(where, 'hints may have at most 2 entries');
    if (it.estimatedSeconds !== undefined && (!Number.isFinite(it.estimatedSeconds) || it.estimatedSeconds < 10 || it.estimatedSeconds > 600)) err(where, 'estimatedSeconds implausible');
    if (it.related !== undefined) {
      const r = it.related;
      if (!r || typeof r !== 'object') err(where, 'related must be an object');
      else for (const [k, list] of Object.entries(r)) {
        if (!['lessons', 'labs', 'cases', 'diagnostics'].includes(k)) err(where, `related.${k} is not an allowed key`);
        if (!Array.isArray(list)) err(where, `related.${k} must be an array`);
      }
    }
    const t = it.type;
    if (t === 'single_best_answer') {
      checkOptions(where, it.options, [it.answer], 4, 5);
      const ids = (it.options || []).map((o) => o.id);
      if (!ids.every((id) => /^[a-f]$/.test(id))) err(where, 'option ids must be a to f');
      const pos = ids.indexOf(it.answer);
      if (pos === lastAnswer) sameRun += 1; else { sameRun = 1; lastAnswer = pos; }
      if (sameRun >= 4) warn(where, `correct answer stays in position ${it.answer} ${sameRun} times in a row`);
    } else if (t === 'multiple_select') {
      if (!Array.isArray(it.answer) || it.answer.length < 2) err(where, 'multiple_select needs at least 2 answer ids');
      checkOptions(where, it.options, Array.isArray(it.answer) ? it.answer : [], 4, 6);
    } else if (t === 'calculation') {
      const a = it.answer;
      if (!a || !Number.isFinite(a.value) || typeof a.unit !== 'string' || !a.unit.trim() || !Number.isFinite(a.tolerance) || a.tolerance <= 0) err(where, 'calculation answer needs numeric value, unit and positive tolerance');
    } else if (t === 'short_answer') {
      const a = it.answer;
      if (!a || !Array.isArray(a.accepted) || a.accepted.length < 1 || a.accepted.length > 6 || a.accepted.some((x) => typeof x !== 'string' || !x.trim() || x !== x.toLowerCase())) err(where, 'short_answer needs 1 to 6 lowercase accepted strings');
    } else err(where, `unknown question type ${t}`);
  });
  return seen;
}

// ---------- diagnostics ----------
function checkData(where, modality, d) {
  if (!d || typeof d !== 'object') { err(where, 'data must be an object'); return; }
  const allowed = { abg: ABG_KEYS, ecg: ECG_KEYS, cbc: CBC_KEYS, electrolytes: ELEC_KEYS, urinalysis: URINE_KEYS }[modality];
  for (const k of Object.keys(d)) if (!allowed.has(k)) err(where, `data.${k} is not an allowed ${modality} field`);
  const num = (k, lo, hi) => {
    if (d[k] === undefined) return;
    if (!Number.isFinite(d[k]) || d[k] < lo || d[k] > hi) err(where, `data.${k}=${d[k]} outside ${lo}..${hi}`);
  };
  if (modality === 'abg') {
    num('ph', 6.5, 7.8); num('paCO2_mmHg', 5, 150); num('hco3_mmolL', 1, 45); num('paO2_mmHg', 10, 700); num('saO2_percent', 20, 100); num('fio2', 0.21, 1.0);
    if (Number.isFinite(d.ph) && Number.isFinite(d.paCO2_mmHg) && Number.isFinite(d.hco3_mmolL)) {
      const hh = 6.1 + Math.log10(d.hco3_mmolL / (0.03 * d.paCO2_mmHg));
      if (Math.abs(hh - d.ph) > 0.05) err(where, `ABG inconsistent with Henderson-Hasselbalch: pH ${d.ph} vs ${hh.toFixed(3)}`);
    }
  } else if (modality === 'ecg') {
    if (d.rhythm_description && /sinus rhythm|atrial fibrillation|svt|ventricular tachycardia|heart block|flutter|fibrillation/i.test(d.rhythm_description)) warn(where, 'rhythm_description may name the diagnosis; describe what is seen');
    if (!Array.isArray(d.leads_affected)) err(where, 'data.leads_affected must be an array');
  } else if (modality === 'cbc') {
    num('hemoglobin_gdL', 1, 25); num('hematocrit_percent', 5, 70); num('rbc_million_per_uL', 0.5, 9); num('wbc_10e9_L', 0.1, 200); num('platelets_10e9_L', 1, 2000);
    num('mcv_fL', 30, 160); num('mch_pg', 5, 50); num('mchc_gdL', 15, 45); num('rdw_percent', 5, 40);
    if (d.differential_pct) {
      const keys = ['neutrophils', 'lymphocytes', 'monocytes', 'eosinophils', 'basophils'];
      for (const k of Object.keys(d.differential_pct)) if (!keys.includes(k)) err(where, `differential_pct.${k} unknown`);
      const sum = keys.reduce((a, k) => a + (Number(d.differential_pct[k]) || 0), 0);
      if (Math.abs(sum - 100) > 0.5) err(where, `differential percentages sum to ${sum}, not 100`);
    } else err(where, 'data.differential_pct missing');
    const pairs = [['mcv_fL', d.hematocrit_percent * 10 / d.rbc_million_per_uL, 1], ['mch_pg', d.hemoglobin_gdL * 10 / d.rbc_million_per_uL, 0.5], ['mchc_gdL', d.hemoglobin_gdL * 100 / d.hematocrit_percent, 0.5]];
    for (const [k, expect, tol] of pairs) if (Number.isFinite(d[k]) && Number.isFinite(expect) && Math.abs(d[k] - expect) > tol) err(where, `${k}=${d[k]} inconsistent with formula (${expect.toFixed(1)})`);
  } else if (modality === 'electrolytes') {
    num('sodium_mmolL', 100, 180); num('potassium_mmolL', 1, 10); num('chloride_mmolL', 60, 140); num('bicarbonate_mmolL', 2, 45); num('urea_mmolL', 0.5, 100); num('creatinine_umolL', 10, 2000);
    if (d.anionGap_mmolL !== undefined && Number.isFinite(d.sodium_mmolL)) {
      const ag = d.sodium_mmolL + (d.potassium_mmolL || 0) - d.chloride_mmolL - d.bicarbonate_mmolL;
      if (Math.abs(ag - d.anionGap_mmolL) > 2) err(where, `anionGap_mmolL ${d.anionGap_mmolL} inconsistent (${ag.toFixed(1)})`);
    }
  } else if (modality === 'urinalysis') {
    for (const k of ['protein', 'glucose', 'ketones', 'blood']) if (d[k] !== undefined && !DIPSTICK.has(d[k])) err(where, `${k} must be one of ${[...DIPSTICK].join(', ')}`);
    for (const k of ['leukocyte_esterase', 'nitrites']) if (d[k] !== undefined && !['negative', 'positive'].includes(d[k])) err(where, `${k} must be negative or positive`);
    if (d.specific_gravity !== undefined && !(d.specific_gravity >= 1.000 && d.specific_gravity <= 1.040)) err(where, 'specific_gravity outside 1.000..1.040');
    if (d.ph !== undefined && !(d.ph >= 4 && d.ph <= 9)) err(where, 'urine ph outside 4..9');
    if (!d.microscopy || typeof d.microscopy !== 'object') err(where, 'data.microscopy missing');
    else for (const k of ['casts', 'crystals']) if (d.microscopy[k] !== undefined && !Array.isArray(d.microscopy[k])) err(where, `microscopy.${k} must be an array`);
  }
}

function checkDiagnostics(items, rel) {
  const seen = new Set();
  items.forEach((it, idx) => {
    const where = `${rel}[${idx}] ${it && it.id}`;
    checkCommon(where, it, /^dx\.[a-z0-9-]+\.[0-9]{3}$/);
    if (seen.has(it.id)) err(where, 'duplicate id');
    seen.add(it.id);
    if (!DIAG_MODALITIES.includes(it.modality)) { err(where, `unknown modality ${it.modality}`); return; }
    if (typeof it.title !== 'string' || !it.title.trim()) err(where, 'title missing');
    if (typeof it.brief !== 'string' || it.brief.trim().length < 20) err(where, 'brief missing');
    checkData(where, it.modality, it.data);
    if (!Array.isArray(it.steps) || it.steps.length < 3 || it.steps.length > 5) { err(where, 'steps must have 3 to 5 entries'); }
    else {
      const sids = new Set();
      it.steps.forEach((st, si) => {
        const w = `${where} step ${st && st.id}`;
        if (!st || typeof st.id !== 'string' || !st.id || sids.has(st.id)) err(w, 'step id missing or duplicate');
        sids.add(st && st.id);
        if (!st || typeof st.prompt !== 'string' || !st.prompt.trim()) err(w, 'prompt missing');
        if (!st || !['multi_select', 'single_select', 'numeric'].includes(st.kind)) { err(w, `bad step kind ${st && st.kind}`); return; }
        if (st.kind === 'multi_select') { if (!Array.isArray(st.answer) || st.answer.length < 2) err(w, 'multi_select needs at least 2 answer ids'); checkOptions(w, st.options, Array.isArray(st.answer) ? st.answer : [], 3, 7); }
        else if (st.kind === 'single_select') { checkOptions(w, st.options, [st.answer], 2, 6); }
        else { const a = st.answer; if (!a || !Number.isFinite(a.value) || typeof a.unit !== 'string' || !a.unit.trim() || !Number.isFinite(a.tolerance) || a.tolerance <= 0) err(w, 'numeric answer needs value, unit and positive tolerance'); }
      });
    }
    const ip = it.interpretation;
    if (!ip || typeof ip.summary !== 'string' || !ip.summary.trim() || typeof ip.pattern !== 'string' || !ip.pattern.trim() || typeof ip.nextStep !== 'string' || !ip.nextStep.trim()) err(where, 'interpretation needs summary, pattern and nextStep');
  });
  return seen;
}

// ---------- osce ----------
function checkOsce(items, rel) {
  const seen = new Set();
  items.forEach((it, idx) => {
    const where = `${rel}[${idx}] ${it && it.id}`;
    checkCommon(where, it, /^osce\.[a-z0-9-]+\.[0-9]{3}$/);
    if (seen.has(it.id)) err(where, 'duplicate id');
    seen.add(it.id);
    if (!['history_taking', 'examination', 'communication'].includes(it.type)) err(where, `unknown station type ${it.type}`);
    if (it.subject !== 'skills') err(where, 'OSCE subject must be skills');
    if (!Number.isInteger(it.minutes) || it.minutes < 5 || it.minutes > 10) err(where, 'minutes must be an integer 5 to 10');
    for (const k of ['instructions', 'patientContext', 'title']) if (typeof it[k] !== 'string' || it[k].trim().length < 10) err(where, `${k} missing`);
    if (!Array.isArray(it.learningObjectives) || it.learningObjectives.length < 3) err(where, 'needs at least 3 learningObjectives');
    const facts = Array.isArray(it.patientFacts) ? it.patientFacts : [];
    if (facts.length < 5 || facts.length > 14) err(where, `patientFacts must have 5 to 14 entries (got ${facts.length})`);
    const fids = new Set();
    const allTriggers = [];
    facts.forEach((f) => {
      if (!f || typeof f.id !== 'string' || fids.has(f.id)) err(where, `bad or duplicate fact id ${f && f.id}`);
      fids.add(f && f.id);
      if (!f || typeof f.fact !== 'string' || f.fact.trim().length < 8) err(where, `fact ${f && f.id} text missing`);
      if (!Array.isArray(f.triggers) || f.triggers.length < 2 || f.triggers.length > 8) err(where, `fact ${f && f.id} needs 2 to 8 triggers`);
      else for (const t of f.triggers) {
        if (typeof t !== 'string' || !t || t !== t.toLowerCase()) err(where, `fact ${f.id}: trigger ${JSON.stringify(t)} must be lowercase`);
        if (STOP_TRIGGERS.has(t)) err(where, `fact ${f.id}: trigger "${t}" is too generic`);
        if (typeof f.fact === 'string' && f.fact.toLowerCase().includes('diabetes') && /diabetes ketoacidosis|ketoacidosis/.test(String(f.fact).toLowerCase())) warn(where, `fact ${f.id} may reveal the diagnosis`);
        allTriggers.push([t, f.id]);
      }
      if (typeof f.critical !== 'boolean') err(where, `fact ${f.id}: critical must be boolean`);
    });
    for (let i = 0; i < allTriggers.length; i++) for (let j = 0; j < allTriggers.length; j++) {
      if (i === j) continue;
      const [a, fa] = allTriggers[i], [b, fb] = allTriggers[j];
      if (fa !== fb && (a === b || a.includes(b) || b.includes(a))) err(where, `trigger "${a}" (${fa}) collides with "${b}" (${fb})`);
    }
    const tasks = Array.isArray(it.requiredTasks) ? it.requiredTasks : [];
    if (tasks.length < 2 || tasks.length > 5) err(where, 'requiredTasks must have 2 to 5 entries');
    tasks.forEach((t, i) => { if (!t || !Number.isInteger(t.weight) || t.weight < 1 || t.weight >3 || typeof t.text !== 'string' || !t.text.trim()) err(where, `requiredTasks[${i}] needs text and weight 1..3`); });
    const cl = Array.isArray(it.checklist) ? it.checklist : [];
    if (cl.length < 8 || cl.length > 16) err(where, `checklist must have 8 to 16 items (got ${cl.length})`);
    const cids = new Set();
    const domains = ['history', 'examination', 'comm', 'organisation', 'safety', 'explanation'];
    cl.forEach((c) => {
      if (!c || typeof c.id !== 'string' || cids.has(c.id)) err(where, `bad or duplicate checklist id ${c && c.id}`);
      cids.add(c && c.id);
      if (!c || !domains.includes(c.domain)) err(where, `checklist ${c && c.id}: bad domain ${c && c.domain}`);
      if (!c || typeof c.item !== 'string' || c.item.trim().length < 8) err(where, `checklist ${c && c.id}: item text missing`);
      if (!c || !Number.isInteger(c.weight) || c.weight < 1 || c.weight > 3) err(where, `checklist ${c && c.id}: weight must be 1..3`);
      if (!c || typeof c.critical !== 'boolean') err(where, `checklist ${c && c.id}: critical must be boolean`);
      if (!c || !['fact', 'manual'].includes(c.auto)) err(where, `checklist ${c && c.id}: auto must be fact or manual`);
      if (c && c.auto === 'fact') {
        if (!Array.isArray(c.factIds) || !c.factIds.length) err(where, `checklist ${c.id}: auto fact needs factIds`);
        else for (const fid of c.factIds) if (!fids.has(fid)) err(where, `checklist ${c.id}: unknown fact ${fid}`);
      }
    });
    const errs = Array.isArray(it.criticalErrors) ? it.criticalErrors : [];
    if (errs.length > 3) err(where, 'at most 3 criticalErrors');
    errs.forEach((e, i) => { if (!e || typeof e.text !== 'string' || !e.text.trim() || !Number.isInteger(e.penalty) || e.penalty < 1 || e.penalty > 3) err(where, `criticalErrors[${i}] needs text and penalty 1..3`); });
    const gr = it.rubric && Array.isArray(it.rubric.globalRating) ? it.rubric.globalRating : [];
    if (gr.length !== 4 || gr.map((g) => g.score).join() !== '1,2,3,4' || gr.some((g) => !g.label || !g.descriptor)) err(where, 'rubric.globalRating must have four levels scored 1,2,3,4 with label and descriptor');
    if (!it.rubric || !Number.isInteger(it.rubric.passPercent) || it.rubric.passPercent < 60 || it.rubric.passPercent > 80) err(where, 'rubric.passPercent must be an integer 60..80');
    if (!Array.isArray(it.modelApproach) || it.modelApproach.length < 5 || it.modelApproach.length > 8) err(where, 'modelApproach must have 5 to 8 steps');
    if (!it.feedback || typeof it.feedback.byDomain !== 'object' || !it.feedback.byDomain || !Object.keys(it.feedback.byDomain).length) err(where, 'feedback.byDomain missing');
  });
  return seen;
}

// ---------- run ----------
const manifestPath = join(DIR, 'manifest.json');
if (!existsSync(manifestPath)) { console.error('content_check FAILED: manifest.json not found in ' + DIR); process.exit(1); }
let manifest;
try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch (e) { console.error('content_check FAILED: manifest.json invalid: ' + e.message); process.exit(1); }
if (manifest.schema !== 'medmove.content/1') err('manifest', 'schema must be medmove.content/1');
if (!manifest.version) err('manifest', 'missing version');
const totals = {};
const MIN = { questions: 40, diagnostics: 15, osce: 6 };
for (const kind of ['questions', 'diagnostics', 'osce']) {
  const pkg = manifest.packages && manifest.packages[kind];
  if (!pkg) continue;
  let count = 0;
  const ids = new Set();
  for (const rel of pkg.files || []) {
    const items = readEnvelope(rel, kind);
    if (!items) continue;
    count += items.length;
    const seen = kind === 'questions' ? checkQuestions(items, rel) : kind === 'diagnostics' ? checkDiagnostics(items, rel) : checkOsce(items, rel);
    for (const id of seen) { if (ids.has(id)) err(rel, `id ${id} repeats across files`); ids.add(id); }
  }
  if (pkg.items !== count) err('manifest', `${kind}: manifest says ${pkg.items} items, files hold ${count}`);
  if (count < MIN[kind]) err('manifest', `${kind}: at least ${MIN[kind]} items required, found ${count}`);
  totals[kind] = count;
}

for (const w of warnings) console.log('warn  ' + w);
if (errors.length) {
  console.error(`content_check FAILED: ${errors.length} error(s), ${warnings.length} warning(s)`);
  for (const e of errors.slice(0, 80)) console.error(' - ' + e);
  if (errors.length > 80) console.error(` ... and ${errors.length - 80} more`);
  process.exit(1);
}
console.log(`content_check OK: ${Object.entries(totals).map(([k, v]) => `${v} ${k}`).join(', ')}; ${warnings.length} warning(s)`);

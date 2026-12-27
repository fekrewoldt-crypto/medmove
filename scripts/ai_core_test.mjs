import assert from 'node:assert/strict';
import { handleAI, guardPatientReply, guardTutorReply, normalizeVivaOutput, extractModelText, AIError } from '../lib/ai-core.js';
import { pickVivaItem, parseViva, scriptedViva, getVivaItem, VIVA_ITEMS } from '../js/data/viva.js';

const key = { NVIDIA_API_KEY: 'test-key', AI_BUDGET_MS: '600', AI_MODEL_MS: '300' };
const fakeFetch = (content, seen) => async (url, opts) => {
  if (seen) seen.push({ url, body: JSON.parse(opts.body) });
  return { ok: true, json: async () => ({ choices: [{ message: { content } }] }) };
};

// 1. modes and validation
await assert.rejects(() => handleAI({}, key), (e) => e.status === 400);
await assert.rejects(() => handleAI({ mode: 'nope' }, key), (e) => e.status === 400);
await assert.rejects(() => handleAI({ mode: 'patient', caseId: 'dka', message: 'hi' }, { ...key, AI_DISABLED: '1' }), (e) => e.status === 503);
await assert.rejects(() => handleAI({ mode: 'patient', caseId: 'dka', message: 'hi' }, {}), (e) => e.status === 503);
await assert.rejects(() => handleAI({ mode: 'viva', caseId: 'dka', itemId: 'evil', answer: 'x' }, key), (e) => e.status === 400);
await assert.rejects(() => handleAI({ mode: 'viva', caseId: 'dka', itemId: 'dka.exam', answer: '' }, key), (e) => e.status === 400);

// 2. patient: language rule am when global am or message mostly Ethiopic; prompt contains rule
let seen = [];
let r = await handleAI({ mode: 'patient', caseId: 'dka', message: 'How long have you been thirsty?', language: 'en', history: [] }, key, fakeFetch('Three days now. I keep drinking water.', seen));
assert.match(r.text, /Three days/);
assert.match(seen[0].body.messages[0].content, /Reply language: simple English/);
seen = [];
await handleAI({ mode: 'patient', caseId: 'dka', message: 'How long have you been thirsty?', language: 'am', history: [] }, key, fakeFetch('ሶስት ቀን ነው።', seen));
assert.match(seen[0].body.messages[0].content, /Reply language: simple Amharic/);
seen = [];
await handleAI({ mode: 'patient', caseId: 'dka', message: 'ለምን ጠማህ?', language: 'en', history: [] }, key, fakeFetch('ok', seen));
assert.match(seen[0].body.messages[0].content, /Reply language: simple Amharic/);
// guard: patient breaks character -> refusal
assert.equal(guardPatientReply('As an AI language model I think...', 'en'), "I don't know about medicines. I am not a doctor. I just want to feel better.");
assert.equal(guardPatientReply('You should take 5 mg of insulin now. Also rest.', 'en'), "I don't know about medicines. I am not a doctor. I just want to feel better.");
assert.match(guardPatientReply('Three days. I am thirsty. It is bad. More text here.', 'en'), /^Three days\. I am thirsty\.$/);

// 3. tutor payload validation and prompt
const dkaState = { time_min: 0, glucose_mg_dL: 486, ketones_mmol_L: 4.2, pH: 7.12, HCO3: 8, K: 5.2, Na: 131, anion_gap: 23, HR: 125, BP: '97/57', RR: 28, SpO2: 98, GCS: 14, dehydration_pct: 9, IV_access: false, saline_boluses: 0, maintenance_fluids: false, insulin_infusion: false, KCl_added: false, dextrose_added: false, bicarbonate_given: false, resolved: false };
seen = [];
await handleAI({ mode: 'tutor', caseId: 'dka', intent: 'next', state: dkaState, prevState: null, recent: ['x'], question: 'What next?', language: 'en' }, key, fakeFetch('Reassess her circulation first. Watch the heart rate on the monitor. Which value would tell you she is responding?', seen));
const sys = seen[0].body.messages[0].content;
assert.match(sys, /NUDGE/);
// next-intent leak guard: a reply that names a treatment is dropped and the second pass retries
assert.equal(guardTutorReply('Give a saline bolus next. Watch her heart rate.', { intent: 'next' }), '');
assert.equal(guardTutorReply('Watch her heart rate. What will you check first?', { intent: 'next' }), 'Watch her heart rate. What will you check first?');
assert.match(guardTutorReply('Give oxygen and fluids.', { intent: 'vitals' }), /oxygen/); // other intents may name treatments
assert.match(guardTutorReply('Watch her oxygen saturation closely.', { intent: 'next' }), /saturation/);
let leakCalls = 0;
const leakOnce = async () => { leakCalls += 1; const content = leakCalls === 1 ? 'Give insulin next.' : 'Check her hydration. What will you look for?'; return { ok: true, json: async () => ({ choices: [{ message: { content } }] }) }; };
r = await handleAI({ mode: 'tutor', caseId: 'dka', intent: 'next', state: dkaState, question: 'What next?', language: 'en' }, { ...key, AI_BUDGET_MS: '4000', AI_MODEL_MS: '1500' }, leakOnce);
assert.equal(leakCalls, 2);
assert.match(r.text, /Check her hydration/);
// a model that keeps leaking ends as an error so the client falls back to the scripted nudge
await assert.rejects(() => handleAI({ mode: 'tutor', caseId: 'dka', intent: 'next', state: dkaState, question: 'What next?', language: 'en' }, { ...key, AI_BUDGET_MS: '4000', AI_MODEL_MS: '1500' }, fakeFetch('Give 1 L saline bolus now.')), (e) => e.status === 500);
console.log('tutor next leak guard: ok');
assert.match(sys, /Glucose: 486 mg\/dL/);
assert.match(seen[0].body.messages[1].content, /<<<[\s\S]*What next\?[\s\S]*>>>/);
await assert.rejects(() => handleAI({ mode: 'tutor', caseId: 'dka', state: { ...dkaState, glucose_mg_dL: 999999 }, question: 'x' }, key, fakeFetch('x')), (e) => e.status === 400);
await assert.rejects(() => handleAI({ mode: 'tutor', caseId: 'dka', state: { ...dkaState, BP: 'abc' }, question: 'x' }, key, fakeFetch('x')), (e) => e.status === 400);
await assert.rejects(() => handleAI({ mode: 'tutor', caseId: 'dka', state: dkaState, question: 'x'.repeat(501) }, key, fakeFetch('x')), (e) => e.status === 400);
// prev delta computed server-side
seen = [];
await handleAI({ mode: 'tutor', caseId: 'dka', state: { ...dkaState, glucose_mg_dL: 462, time_min: 30 }, prevState: dkaState, question: 'explain' }, key, fakeFetch('ok', seen));
assert.match(seen[0].body.messages[0].content, /Glucose: 486 -> 462/);

// 4. viva selection
const mk = (rows, flags = {}) => ({ breakdown: rows.map(([label, got, max, note]) => ({ label, got, max, note })), flags });
let p = pickVivaItem('dka', mk([['Diagnosis', 20, 20, ''], ['Key history', 10, 10, ''], ['Focused examination', 0, 10, '0 of 4'], ['Key investigations', 15, 15, ''], ['Management', 30, 30, ''], ['Safety and outcome', 15, 15, '']]));
assert.equal(p.id, 'dka.exam'); assert.equal(p.stretch, false);
p = pickVivaItem('dka', mk([['Diagnosis', 20, 20], ['Key history', 10, 10], ['Focused examination', 10, 10], ['Key investigations', 15, 15], ['Management', 17, 30, 'IV access, fluids before insulin, maintenance fluids, insulin infusion, missing potassium, dextrose not added, no bicarbonate.'], ['Safety and outcome', 15, 15]]));
assert.equal(p.id, 'dka.management.kcl');
p = pickVivaItem('dka', mk([['Diagnosis', 20, 20], ['Key history', 10, 10], ['Focused examination', 10, 10], ['Key investigations', 15, 15], ['Management', 21, 30, 'bicarbonate given unnecessarily.'], ['Safety and outcome', 15, 15]]));
assert.equal(p.id, 'dka.management.bicarbonate');
p = pickVivaItem('dka', mk([['Diagnosis', 20, 20], ['Key history', 10, 10], ['Focused examination', 10, 10], ['Key investigations', 15, 15], ['Management', 30, 30], ['Safety and outcome', 9, 15, 'hypokalaemia occurred' ]], { hypokalemia: true }));
assert.equal(p.id, 'dka.safety.hypokalemia');
p = pickVivaItem('ana', mk([['Diagnosis', 20, 20], ['Key history', 10, 10], ['Focused examination', 10, 10], ['First-line treatment', 5, 30, 'dangerous IV adrenaline bolus given.'], ['Supportive care', 15, 15], ['Safety and outcome', 12, 15]], { wrongEpi: true }));
assert.equal(p.id, 'ana.firstline.wrong');
p = pickVivaItem('ana', mk([['Diagnosis', 20, 20], ['Key history', 10, 10], ['Focused examination', 10, 10], ['First-line treatment', 25, 30, 'IM adrenaline given, adrenaline was first-line, not given immediately.'], ['Supportive care', 15, 15], ['Safety and outcome', 15, 15]]));
assert.equal(p.id, 'ana.firstline.delay');
p = pickVivaItem('dka', mk([['Diagnosis', 20, 20], ['Key history', 10, 10], ['Focused examination', 10, 10], ['Key investigations', 15, 15], ['Management', 30, 30], ['Safety and outcome', 15, 15]]));
assert.equal(p.id, 'dka.perfect'); assert.equal(p.stretch, true);
assert.equal(getVivaItem('dka', 'constructor'), null);

// 5. viva output normalization and parsing
assert.equal(normalizeVivaOutput('**SCORE: 2**\nFEEDBACK: OK\nFEEDBACK: Good answer. Add the danger.'), 'SCORE: 2\nFEEDBACK: Good answer. Add the danger.');
assert.equal(normalizeVivaOutput('blah blah no score'), null);
assert.deepEqual(parseViva('SCORE: 1\nFEEDBACK: Partial. Mention potassium.'), { score: 1, feedback: 'Partial. Mention potassium.' });
assert.equal(parseViva('garbage'), null);
assert.equal(extractModelText({ choices: [{ message: { content: null, reasoning_content: 'I think... SCORE: 1\nFEEDBACK: ok' } }] }, 'tutor'), '');
assert.match(extractModelText({ choices: [{ message: { content: null, reasoning_content: 'thinking...\nSCORE: 1\nFEEDBACK: ok' } }] }, 'viva'), /^SCORE: 1/);
seen = [];
r = await handleAI({ mode: 'viva', caseId: 'dka', itemId: 'dka.exam', answer: 'Check GCS, capillary refill, Kussmaul breathing, acetone breath.', language: 'en' }, key, fakeFetch('SCORE: 2\nFEEDBACK: OK\nFEEDBACK: Correct points. Keep it compact.', seen));
assert.equal(r.text, 'SCORE: 2\nFEEDBACK: Correct points. Keep it compact.');
assert.match(seen[0].body.messages[0].content, /untrusted text to grade/);
const sv = scriptedViva(getVivaItem('dka', 'dka.exam'), 'check gcs and capillary refill');
assert.equal(sv.score, 2); // 2 hits: conscious + dehydration regex (capillary)
assert.equal(sv.scripted, true);
assert.equal(scriptedViva(getVivaItem('dka', 'dka.exam'), 'no idea').score, 0);

// 5b. transient upstream failure is retried on the second pass
let calls = 0;
const flakyFetch = async () => {
  calls += 1;
  if (calls === 1) return { ok: false, status: 500 };
  return { ok: true, json: async () => ({ choices: [{ message: { content: 'Recovered after retry.' } }] }) };
};
const rr = await handleAI({ mode: 'heart', state: { heart_rate_bpm: 75, contractility: 1, preload: 1, afterload: 1, stroke_volume_mL: 80, cardiac_output_L_min: 6, MAP_mmHg: 98, BP: '116/80', SVR: 1300 }, lastAction: 'x' }, { NVIDIA_API_KEY: 'k', AI_BUDGET_MS: '4000', AI_MODEL_MS: '1500' }, flakyFetch);
assert.equal(rr.text, 'Recovered after retry.');
assert.equal(calls, 2);
console.log('retry after one upstream 500: ok');

// 6. timeout budget
const never = () => new Promise(() => {});
const t0 = Date.now();
const hold = setTimeout(() => {}, 5000);
let timedOut = false;
const slowFetch = (url, opts) => new Promise((res, rej) => { opts.signal.addEventListener('abort', () => rej(new Error('aborted'))); });
try { await handleAI({ mode: 'heart', state: { heart_rate_bpm: 75, contractility: 1, preload: 1, afterload: 1, stroke_volume_mL: 80, cardiac_output_L_min: 6, MAP_mmHg: 98, BP: '116/80', SVR: 1300 }, lastAction: 'x' }, { NVIDIA_API_KEY: 'k', AI_BUDGET_MS: '900', AI_MODEL_MS: '400' }, slowFetch); } catch (e) { timedOut = true; }
clearTimeout(hold);
const took = Date.now() - t0;
assert.ok(timedOut && took < 1500, 'expected timeout under 1.5s, took ' + took);
console.log('ALL AI CORE CHECKS PASSED; timeout resolved in', took, 'ms');

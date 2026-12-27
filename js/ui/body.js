// Inside-the-body SVG and organ status reports for both cases.

export const ORGAN_NAMES = {
  brain: 'Brain', airway: 'Airway', lungs: 'Lungs', heart: 'Heart', liver: 'Liver',
  stomach: 'Stomach', pancreas: 'Pancreas', kidneys: 'Kidneys', blood: 'Blood', skin: 'Skin'
};

export const ORGAN_ORDER = ['brain', 'airway', 'lungs', 'heart', 'blood', 'kidneys', 'liver', 'pancreas', 'stomach', 'skin'];

export function bodySVG() {
  return `<svg class="body-svg" viewBox="0 0 320 480" role="img" aria-label="Inside the patient's body">
  <defs>
    <linearGradient id="heartGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7f90"/><stop offset="1" stop-color="#e23e58"/></linearGradient>
    <linearGradient id="lungGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6db4ff"/><stop offset="1" stop-color="#3d7fd6"/></linearGradient>
    <linearGradient id="brainGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b0ff"/><stop offset="1" stop-color="#8b6cf2"/></linearGradient>
  </defs>
  <g class="silhouette" fill="#13203c" stroke="#2c3f68" stroke-width="1.5">
    <rect x="127" y="282" width="27" height="158" rx="13"/>
    <rect x="166" y="282" width="27" height="158" rx="13"/>
    <path d="M112 130 Q160 110 208 130 L203 246 Q198 292 160 298 Q122 292 117 246 Z"/>
    <path d="M112 136 Q84 184 86 258 Q90 278 106 272 L121 206 Z"/>
    <path d="M208 136 Q236 184 234 258 Q230 278 214 272 L199 206 Z"/>
    <rect x="146" y="92" width="28" height="28" rx="8"/>
    <circle cx="160" cy="62" r="38"/>
  </g>

  <g class="organ" data-organ="blood">
    <path class="organ-shape" d="M160 176 L160 118 M160 150 L116 190 L98 250 M160 150 L204 190 L222 250 M160 220 L140 282 L140 404 M160 220 L180 282 L180 404" fill="none" stroke="#ff7a8a" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
    <path class="organ-shape" d="M168 176 L168 122 M168 158 L207 198 L226 252 M168 228 L186 286 L186 398" fill="none" stroke="#5aa7ff" stroke-width="4" stroke-linecap="round" opacity="0.5"/>
    <circle class="hit" cx="160" cy="286" r="22"/>
    <text class="organ-label" x="160" y="318">Blood</text>
  </g>

  <g class="organ" data-organ="liver">
    <path class="organ-shape" d="M118 214 Q132 204 154 210 L154 236 Q134 242 118 235 Z" fill="#c78a5e"/>
    <circle class="hit" cx="134" cy="224" r="16"/>
    <text class="organ-label" x="134" y="203">Liver</text>
  </g>

  <g class="organ" data-organ="stomach">
    <path class="organ-shape" d="M168 212 Q190 206 193 222 Q190 238 170 236 Q161 227 168 212 Z" fill="#ffb547"/>
    <circle class="hit" cx="182" cy="224" r="14"/>
    <text class="organ-label" x="188" y="203">Stomach</text>
  </g>

  <g class="organ" data-organ="pancreas">
    <path class="organ-shape" d="M146 240 Q162 235 178 243 Q168 249 150 246 Z" fill="#ffe08a"/>
    <circle class="hit" cx="162" cy="241" r="9"/>
    <text class="organ-label" x="162" y="258">Pancreas</text>
  </g>

  <g class="organ" data-organ="kidneys">
    <ellipse class="organ-shape" cx="131" cy="264" rx="8" ry="12" fill="#b784ff"/>
    <ellipse class="organ-shape" cx="189" cy="264" rx="8" ry="12" fill="#b784ff"/>
    <circle class="hit" cx="131" cy="264" r="11"/>
    <circle class="hit" cx="189" cy="264" r="11"/>
    <text class="organ-label" x="160" y="286">Kidneys</text>
  </g>

  <g class="organ" data-organ="lungs">
    <path class="organ-shape" d="M150 138 Q132 144 126 172 Q121 200 138 214 Q150 210 151 184 L151 146 Z" fill="url(#lungGrad)"/>
    <path class="organ-shape" d="M170 138 Q188 144 194 172 Q199 200 182 214 Q170 210 169 184 L169 146 Z" fill="url(#lungGrad)"/>
    <path d="M160 134 L160 152 M160 148 L142 166 M160 148 L178 166" stroke="#d7e6ff" stroke-width="1.4" fill="none" opacity="0.5"/>
    <circle class="hit" cx="130" cy="172" r="17"/>
    <circle class="hit" cx="190" cy="172" r="17"/>
    <text class="organ-label" x="160" y="132">Lungs</text>
  </g>

  <g class="organ" data-organ="heart" transform="translate(160 172) scale(0.86)">
    <path class="organ-shape" d="M0 8 C-10 -6 -30 -2 -30 15 C-30 32 -11 45 0 56 C11 45 30 32 30 15 C30 -2 10 -6 0 8 Z" fill="url(#heartGrad)"/>
    <path d="M4 10 Q4 -2 12 -4" stroke="#ff9aa8" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle class="hit" cx="0" cy="22" r="22"/>
    <text class="organ-label" x="0" y="-14" style="font-size:11px">Heart</text>
  </g>

  <g class="organ" data-organ="brain">
    <ellipse class="organ-shape" cx="160" cy="58" rx="24" ry="17" fill="url(#brainGrad)"/>
    <path d="M150 52 q6 -6 12 0 t12 0 M148 62 q6 -5 12 0 t14 0" stroke="#3c2d7a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <circle class="hit" cx="160" cy="58" r="28"/>
    <text class="organ-label" x="160" y="30">Brain</text>
  </g>

  <g class="organ" data-organ="airway">
    <circle class="organ-shape" cx="160" cy="78" r="5.5" fill="#8fb6e8"/>
    <rect class="organ-shape" x="156" y="82" width="8" height="54" rx="4" fill="#8fb6e8"/>
    <rect class="hit" x="144" y="70" width="32" height="70" rx="12"/>
    <text class="organ-label" x="160" y="150">Airway</text>
  </g>

  <g class="organ" data-organ="skin">
    <circle class="organ-shape" cx="100" cy="170" r="5" fill="#ff9aa8"/>
    <circle class="organ-shape" cx="94" cy="196" r="4" fill="#ff9aa8"/>
    <circle class="organ-shape" cx="222" cy="178" r="5" fill="#ff9aa8"/>
    <circle class="organ-shape" cx="228" cy="204" r="4" fill="#ff9aa8"/>
    <circle class="hit" cx="96" cy="184" r="22"/>
    <text class="organ-label" x="74" y="152">Skin</text>
  </g>
</svg>`;
}

export function setBodyState(container, states, selected) {
  const svg = container.querySelector('svg.body-svg');
  if (!svg) return;
  svg.classList.toggle('has-focus', Boolean(selected));
  svg.querySelectorAll('.organ').forEach((g) => {
    const key = g.dataset.organ;
    g.classList.remove('st-ok', 'st-warn', 'st-danger', 'active');
    const st = states[key];
    if (st) g.classList.add('st-' + st);
    if (selected && key === selected) g.classList.add('active');
  });
}

export function organReport(caseId, s, d) {
  const r = {};
  const set = (key, state, headline, line1, line2) => { r[key] = { state, headline, line1, line2 }; };
  const statusWord = { ok: 'Stable', warn: 'Watch closely', danger: 'Danger' };

  if (caseId === 'dka') {
    set('pancreas', s.insulin ? 'ok' : 'warn',
      s.insulin ? 'Insulin is arriving' : 'Not making insulin',
      'The beta cells of the pancreas are destroyed in type 1 diabetes, so no insulin is released.',
      s.insulin ? 'The infusion replaces what the pancreas cannot make. Insulin now unlocks glucose entry, stops ketone production, and drives potassium into cells.' : 'Without insulin, glucose cannot enter cells and the liver keeps producing ketones.');
    set('blood', s.ketones > 2.5 ? 'danger' : s.ketones > 0.8 ? 'warn' : 'ok',
      s.ketones > 2.5 ? 'Acidic, sugar-loaded blood' : s.ketones > 0.8 ? 'Clearing acidosis' : 'Acid-base balance restored',
      'Glucose ' + Math.round(s.glucose) + ' mg/dL · ketones ' + s.ketones.toFixed(1) + ' mmol/L · pH ' + d.ph + ' · HCO3- ' + d.hco3 + ' mmol/L · anion gap ' + d.ag,
      'Ketones consume the bicarbonate buffer, so pH falls. Acidosis and dehydration together make the circulation unstable.');
    set('liver', s.ketones > 1.5 ? 'warn' : 'ok',
      s.ketones > 1.5 ? 'Burning fat into ketones' : 'Ketone production switched off',
      'With insulin absent the liver turns fat into ketone bodies. Insulin shuts this pathway down.',
      s.ketones > 1.5 ? 'Ketones are acids. More ketones means deeper acidosis.' : 'Insulin has stopped the liver from making more ketones.');
    set('lungs', s.ketones > 1.5 ? 'warn' : 'ok',
      s.ketones > 1.5 ? 'Kussmaul breathing' : 'Breathing settled',
      'Respiratory rate ' + d.rr + '/min. ' + (s.ketones > 1.5 ? 'Deep, laboured breathing with a fruity acetone smell.' : 'Normal depth and rate.'),
      'The brain drives deep, fast breathing to blow off carbon dioxide and buffer the acid. As ketones clear, the drive fades.');
    set('kidneys', s.dehydration > 5 ? 'warn' : 'ok',
      s.dehydration > 5 ? 'Losing water and sugar' : 'Rehydrating',
      'Dehydration about ' + s.dehydration.toFixed(1) + '%. Glucose in the urine pulls water with it (osmotic diuresis).',
      s.dehydration > 5 ? 'Polyuria and polydipsia drain the circulation, lowering blood pressure and raising the heart rate.' : 'IV fluids are refilling the circulation and the kidneys no longer waste water.');
    const kBad = s.k < 3.0 || s.k > 6.5 || s.arrhythmia;
    const kWatch = s.k < 3.5 || d.hr > 110;
    set('heart', kBad ? 'danger' : kWatch ? 'warn' : 'ok',
      kBad ? 'Potassium emergency' : s.k < 3.5 ? 'Potassium falling' : 'Racing to compensate',
      'HR ' + d.hr + ' bpm · BP ' + d.sbp + '/' + d.dbp + ' mmHg · K+ ' + s.k.toFixed(1) + ' mmol/L',
      kBad ? 'Dangerous potassium shift causes arrhythmia. Replace potassium early and watch the ECG.' : s.k < 3.5 ? 'Insulin drives K+ into cells. Without KCl replacement, serum K+ falls and the heart is at risk.' : 'A fast heart rate compensates for low circulating volume. Serum K+ looks normal because acidosis pushed it out of cells, but total body potassium is low.');
    set('brain', s.cerebralEdema ? 'danger' : s.gcs < 15 ? 'warn' : 'ok',
      s.cerebralEdema ? 'Cerebral oedema' : s.gcs < 15 ? 'Drowsy' : 'Alert',
      'GCS ' + d.gcs + '. ' + (s.cerebralEdema ? 'Severe headache, drowsiness, bradycardia and rising blood pressure.' : ''),
      s.cerebralEdema ? 'Fluid shifts into brain cells during DKA treatment. Stop rapid fluids, call the senior, and treat with mannitol or hypertonic saline.' : 'Acidosis and dehydration depress the brain. As glucose, pH and volume recover, consciousness returns.');
    set('airway', 'ok', 'Open airway', 'No stridor, no swelling. Voice is clear.', 'Breathing is deep and fast from metabolic acidosis, not from airway obstruction.');
    set('stomach', s.dehydration > 7 ? 'warn' : 'ok', 'Vomiting', 'Two days of vomiting worsened the dehydration.', 'Abdominal pain in DKA can mimic a surgical abdomen. It usually settles with treatment.');
    set('skin', s.dehydration > 5 ? 'warn' : 'ok', 'Dry skin and mucous membranes', 'Dry lips, sunken eyes, reduced skin turgor, delayed capillary refill.', 'Classic signs of dehydration. Reassess after each fluid step.');
  } else {
    const e = s.edema;
    set('airway', e >= 50 ? 'danger' : e >= 22 ? 'warn' : 'ok',
      e >= 50 ? 'Airway closing' : e >= 22 ? 'Tongue and lip swelling' : 'Swelling coming down',
      'Tongue and laryngeal swelling ' + Math.round(e) + '/100. ' + d.airway + '.',
      'The tongue and larynx swell fast. Stridor and a muffled voice mean the airway is at risk. Adrenaline is the only treatment that reverses this.');
    set('lungs', (e >= 55 || d.spo2 < 90) ? 'danger' : e >= 22 ? 'warn' : 'ok',
      e >= 55 ? 'Severe bronchospasm' : e >= 22 ? 'Bronchospasm' : 'Airways open',
      'SpO2 ' + d.spo2 + '% · RR ' + d.rr + '/min · ' + d.wheeze + '.',
      'Histamine and leukotrienes squeeze the smooth muscle of the bronchi. Beta-2 stimulation relaxes it and stops mast cells releasing more mediators.');
    set('blood', d.sbp < 70 ? 'danger' : d.sbp < 95 ? 'warn' : 'ok',
      d.sbp < 70 ? 'Circulatory collapse' : d.sbp < 95 ? 'Leaking vessels' : 'Pressure holding',
      'BP ' + d.sbp + '/' + d.dbp + ' mmHg · MAP ' + d.map + ' mmHg · HR ' + d.hr + ' bpm.',
      'Histamine dilates blood vessels and makes them leak. Plasma escapes into tissues, so blood pressure falls. Adrenaline (alpha-1) constricts vessels and fluids refill the tank.');
    set('heart', s.arrested || d.sbp < 60 ? 'danger' : d.hr > 110 || d.sbp < 95 ? 'warn' : 'ok',
      s.arrested ? 'Cardiac arrest' : d.hr > 110 ? 'Tachycardia' : 'Heart stable',
      'HR ' + d.hr + ' bpm · BP ' + d.sbp + '/' + d.dbp + ' mmHg.',
      'The heart races to keep blood pressure up. Adrenaline supports contraction through beta-1 receptors.');
    set('brain', d.sbp < 90 ? 'warn' : 'ok', d.sbp < 90 ? 'Dizzy and faint' : 'Thinking clearly', 'GCS ' + d.gcs + '. Light-headedness from low blood pressure.', 'Low blood pressure reduces brain perfusion. Lying flat with legs raised helps.');
    set('skin', e >= 50 ? 'danger' : (s.epiDoses.length === 0 || e >= 22) ? 'warn' : 'ok',
      'Hives and flushing', 'Urticarial rash over the trunk and arms with flushing.',
      s.epiIM ? 'Adrenaline constricts leaky vessels and reduces swelling, so the hives fade.' : 'Mast cell histamine makes vessels leak: hives, flushing and swelling.');
    set('stomach', 'ok', 'Spared', 'No abdominal swelling or pain.', 'Nausea and cramping can happen in anaphylaxis.');
    set('liver', 'ok', 'Normal', 'Not involved.', '');
    set('pancreas', 'ok', 'Normal', 'Not involved.', '');
    set('kidneys', d.sbp < 80 ? 'warn' : 'ok', d.sbp < 80 ? 'Low blood flow' : 'Perfused', 'Kidneys feel the low blood pressure.', 'Restoring blood pressure protects the kidneys.');
  }
  for (const k of Object.keys(r)) r[k].statusWord = statusWord[r[k].state];
  return r;
}

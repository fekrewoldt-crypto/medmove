# Engine field map

Field names in the five supplied physiology engines were checked against the previously built MedMove simulation package. Experiment `setup` blocks use the inspected exported function names for non-Heart modules.

- Respiratory: `createRespiratoryState`, `calculateRespiratory`, `runRespiratoryExperiment`; fields include `respiratoryRateBpm`, `tidalVolumeMl`, `deadSpaceMl`, `co2ProductionMlMin`, `fio2`, `barometricPressureMmHg`, `waterVaporPressureMmHg`, `respiratoryQuotient`, `aaGradientMmHg`. Outputs include `minuteVentilationLMin`, `alveolarVentilationLMin`, `paCO2MmHg`, `inspiredO2PressureMmHg`, `alveolarO2PressureMmHg`, `estimatedPaO2MmHg`, `estimatedO2SaturationPercent`.
- Renal: `createRenalState`, `calculateRenal`, `runRenalExperiment`; fields include `gfrMlMin`, `plasmaSodiumMmolL`, `plasmaPotassiumMmolL`, `sodiumReabsorptionFraction`, `potassiumReabsorptionFraction`, `aldosteroneActivity`, `adhActivity`, `osmoleExcretionMosmDay`, `plasmaGlucoseMgDl`, `bunMgDl`.
- Endocrine: `createEndocrineState`, `calculateEndocrineRates`, `stepEndocrine`, `simulateEndocrine`; `timeMinutes` is part of state. Inputs include `glucoseMgDl`, `insulinMUL`, `glucagonIndex`, `insulinSensitivity`, `insulinSecretionCapacity`, `glucagonResponsiveness`, `exogenousInsulinMUL`, `mealAppearanceMgDlMin`, `exerciseIntensity`.
- Neurological: `runHodgkinHuxley`, `calculateSynapticResponse`; canonical squid giant-axon parameters are used. Single-compartment model; no spatial axon propagation, myelin or reflex circuit state.
- Hematology: `createHematologyState`, `calculateHematology`, `interpretRbcIndices`; differential percentages must sum to 100 (±0.5). Inputs include RBC/Hb/Hct, WBC and differential, RDW, oxygen saturation, PaO2 and cardiac output.
- Heart: no source module was present in the supplied lab simulation ZIP; only README-described controls/outputs are used in the content. Map to the true Heart Lab API only after inspecting the actual project.

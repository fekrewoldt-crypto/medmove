# Engineer handoff — Lab Content & Visual Assets

## Package contents
- Six lab data files and one catalog.
- 30 guided experiment definitions (five per system).
- 23 original static SVG diagrams with PNG previews.
- 9 animated SVG assets using SMIL, plus two AI-generated respiratory GIF storyboards.
- Asset manifest, reference guide and this handoff.

## Integration rules
1. Read `content/labs/catalog.json`, then the matching per-lab JSON file.
2. Resolve subfeature `visuals` IDs against `assets/asset-manifest.json`.
3. Connect experiment definitions to real engine functions only after mapping the actual API. The non-Heart Lab variable names were compared with the supplied simulation source modules. The Heart Lab source was not in that ZIP; its mapping is based only on README-described controls and outputs.
4. Do not expose sliders for conceptual-only mechanisms as if they alter calculations. Keep `engineSupport` visible to developers and label conceptual learning interactions.
5. Animated SVGs use SMIL. Test on target browsers. For reduced-motion settings, use each animation's `staticFallback` diagram. GIF references need static posters or should be hidden when reduced motion is requested.
6. Add assets to the service-worker cache only after checking deployment paths and total cache size.
7. Preserve current Heart Lab, DKA and anaphylaxis behaviour. Run existing regression tests after integration.

## Model boundaries
- Respiratory: calculates minute/alveolar ventilation, steady-state PaCO2 estimate, simplified alveolar gas equation and fixed Hill saturation. It does not resolve regional V/Q or model airway resistance/compliance.
- Renal: aggregate GFR/filtered load, fractional sodium/potassium handling and simplified ADH urine-concentration mapping. It is not whole-body fluid balance and must not be used to predict serum sodium.
- Endocrine: simplified glucose/insulin/glucagon rate and time-course model; not a diabetes treatment model or dose calculator.
- Neurological: canonical Hodgkin–Huxley squid giant-axon parameterization, single compartment; not a calibrated human neuron or spatial propagation simulator. Synapse helper returns normalized indices.
- Hematology: CBC-derived indices, differential and oxygen content/delivery; no haematopoiesis or coagulation kinetics.
- Heart: inspect actual repository source before mapping phase states or actions.

## Review
All materials are draft educational content and must be checked by a physiology educator/clinician before publication. Generated image/GIF references are decorative only and may contain errors; do not teach from them without frame-by-frame review. Not for clinical decision-making.

Also included: 6 additional anatomical SVG illustrations with PNG previews (heart, lungs, kidney/nephron, pancreas/islets, neuron and blood components).

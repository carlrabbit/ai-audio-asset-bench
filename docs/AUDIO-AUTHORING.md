# Audio authoring guidance

Practical guidance derived from M0001; specifications and engineering rules define binding constraints. Use game-context plausibility rather than literal physical simulation. Layer recognizable impacts, friction, resonance, texture and motion; acoustic substitution is legitimate. Preserve editable sources and reproducible final seeds.

## Sound effects
The accepted wooden footsteps used separate heel/forefoot impacts, short irregular modal resonances with frequency-dependent decay, friction roll, optional subtle creaking and seeded variation. Avoid a dominant fixed ringing mode and excessively long bass decay that turn impacts into percussion. Compare isolated steps and walking sequences; regular rhythm itself can suggest music. Preserve useful hard/soft voicings rather than optimizing them to one score. The flying drone used detuned propeller harmonics, motor whine and chopped airflow rather than musical sustained tones. Refrigerator remains difficult and context-dependent; do not claim a solved recipe. Extract reusable components when actual reuse warrants it.

A water drip corrected in M0002 reads as water mainly through a short rising-pitch bubble resonance and surrounding reflections; a plain decaying sine reads as a mallet instrument. Strong early reflections replayed the onset over the decaying direct sound and hid the pitch rise: check intended motion in the delivered sound, not only in the dry layer.

## Acoustic investigation
Ask contextual questions about source, material, impact, resonance, texture, timing and tonal associations; include plausible confusions and competing descriptions. Compare the same phrase across candidates and use controls and wording changes. Raw cosine scores are not probabilities; differences across unrelated prompts are not calibrated. Short events may benefit from sequences. Corroborate with DSP and specialist knowledge; normalized isolated layer probes do not establish audibility in a mix. Avoid optimizing scores or imposing iteration counts. Human listening is authoritative but optional for production.

## Technical diagnostics
Inspect channels independently where relevant; mono reduction can hide cancellation and clipping. Tail energy and seam discontinuity measures are useful diagnostics, not universal rejection rules. Intended transients can trigger click detectors. Preserve relative gain across variants and tracks. For loops, examine repeated playback and acoustic tails; for synchronized music, verify shared frame counts, mix balance and transition behavior. Tail wrapping can create a fictitious preceding iteration at first entry. Hard switching can click; authored transition positions and consumer gain ramps are distinct responsibilities.

## Music
Keep symbolic composition, instrumentation and production separate. Render stems from a common timeline, align exported frame counts and preserve mix balance. Use absolute timeline positions for beat/bar markers, including tempo or meter changes. Optional entry/ending must be acoustically compatible with repeating sections. Do not require a fixed symbolic library.

## Evidence
[M0001 findings](research/2026-12-25-m0001-findings.md), [perception investigation](research/2026-12-28-m0001-perception.md), [CLAP-assisted authoring](research/2026-12-28-m0001-clap-authoring.md), [accepted examples](../listening/m0001-a4/ACCEPTANCE.md). Research code is illustrative, not production authority.

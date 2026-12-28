# Milestone — Audio authoring feasibility and technology selection

**ID:** M0001
**State:** complete
**Type:** investigation

## Implementation responsibility

Own delivery as a whole; independently design sounds and music, investigate and adapt within the selected comparative toolchain. Explain consequential choices and discoveries. Continue independent work through difficulties; escalate only genuine authorization or product decisions.

## Goal and constraints

Establish whether structured audio authoring is viable for agents with offline production, technical feedback and human final quality review. No permanent architecture, custom DSL, synthesizer, GUI, engine integration or generative audio model. Python is experimental orchestration only.

## Completed bootstrap

Install the complete unchanged guide via `git subtree add --prefix=.guide/system https://github.com/carlrabbit/agentic-project-guides.git v1.3.0 --squash` (or exact tracked tree copy). Verify peeled commit `4691fc41bf21188587d89ae802cb5a13b063cdf0` and subtree tree `460b46e24efa50a7e0b1f82a3671cfde0099e298` against upstream. Create schema-2 `.guide-profile.json` using pinned template: base repository scope, capability-provider, exploration, AI-executed, local Windows, no extensions; do not claim tested platforms before testing. Read applicable bootstrap/planning rules to reconcile setup only. Bootstrap and preflight accepted by planner at revision 71a63cf295e0e3b35e32b0e22a7875c65c909490. Do not silently substitute tools.

## Experiments

1. Wooden door opening/closing: Csound composite friction, impact and latch.
2. Footsteps: Csound and sample composition, four distinct surfaces, at least three seeded variants each.
3. Breaking glass jar: Csound and SuperCollider, equivalent brief.
4. Refrigerator: Csound seamless mechanical loop.
5. Rain and wind: Csound and SuperCollider, equivalent ambience brief.
6. Futuristic drone: Csound synthetic sound.
7. Calm instrumental composition: music21 symbolic source, MIDI and FluidSynth with licensed SoundFont.
8. Tension music: music21, FluidSynth and Csound; at least four synchronized stems and mix.

Use librosa and FFmpeg for technical analysis; Python for orchestration. Select exact compatible versions during provisioning and document them. All assets require editable source, render instructions, WAV, machine-readable metrics and waveform/spectrogram previews. Music also requires symbolic source, stems where applicable and mix. Use licensed or self-authored samples. Local file rendering is required; internet access is permitted. No mandatory cloud rendering.

## Acceptance and material obligations
- **AC-01:** Windows provisioning, version/license inventory and non-real-time file rendering without an audio device.
- **AC-02:** Eight rendered experiments with editable sources.
- **AC-03:** Comparable Csound/SuperCollider glass and weather experiments.
- **AC-04:** Reusable footstep components and seeded variations.
- **AC-05:** Symbolic music rendered reproducibly.
- **AC-06:** Aligned adaptive stems and loop boundaries.
- **AC-07:** Technical defect detection with injected controls.
- **AC-08:** Documented feedback-driven corrections.
- **AC-09:** Dependency and source provenance and redistribution review, including actual license texts for SoundFont and samples, commercial game use, rendered audio and isolated stems, attribution, and separate tool redistribution obligations.
- **AC-10:** Evidence-backed research recommendations.
- **AC-11:** Human listening package and acceptance record.

- **AC-12:** Comparative Bun/TypeScript integration prototype and evidence-backed language recommendation.

## TypeScript research

Prefer Bun as candidate orchestration runtime. Investigate documented APIs: Bun.spawn for native CLI execution; @tonejs/midi for MIDI authoring; wavefile or equivalent for PCM WAV; fft.js or equivalent for FFT; tonal for music theory if useful. Upstream documentation establishes CLI orchestration, MIDI read/write, PCM WAV and FFT APIs; MIT licenses documented for the four candidate libraries. @tonejs/midi 2.0.28 has an old publication date; assess maintenance risk. Bun compatibility is untested. Prefer FFmpeg astats/ebur128 for established metrics rather than duplicating DSP; tonal is optional and its AGPL site code is excluded. Csound/SC/FluidSynth are retained because local rendering is observed; Faust and SDT deferred due to extra integration scope. Use the provisioned MuseScore General v0.2 for research with full acknowledgements/license accompanying derived packages; commercial release rights remain subject to AC-09. These are recommendations, not mandatory library dependencies. Compare a representative existing synthesis and MIDI render through Bun against Python on the same fixtures, pinned tools and settings. Exercise paths with spaces, nonzero exits, stderr and output integrity. Compare MIDI timing, tempo, channels and notes; compare per-channel peak/RMS, sample counts and spectral peak against Python and known synthetic signals. Record runtime and dependency complexity under comparable conditions; distinguish library functionality from native runtime compatibility. Evaluate whether Python remains useful for musicology or analysis. No production framework or full duplicate pipeline. Bun availability is a routine initial preflight; authorized portable user-local provisioning is fallback. If unavailable, continue independent audio experiments and report AC-12 blocked.

## Execution obligation ledger

`.execution/M0001.md`.

## Validation

On local Windows, record actual tool versions and CLI invocations; demonstrate non-interactive file rendering with no audio device or playback clock required; network access is irrelevant. Remove the preflight network-denial hook. Measure peak, RMS and clipping on original channels; use a stereo opposite-polarity fixture and single-channel clipping to expose mono cancellation. Distinguish score duration, acoustic tails and exported sample counts; handle loop boundaries without blindly truncating decay. Compare repeated seeded renders by PCM hash or documented numerical tolerance. Analyze peak, RMS, integrated loudness where meaningful, clipping, silence, spectra and loop discontinuity; compare known clean fixtures with injected clipping, silence, discontinuity and stem timing offset. Verify stem sample counts and alignment against score timing; compare synthesis tools under equivalent briefs and output conditions. Preserve before/after evidence for at least two feedback-driven corrections. Report negative findings honestly; a failed selected tool is a finding but unmet obligations remain blocked pending planner amendment. Prepare all final outputs for human listening; owner records acceptance or correction requests before milestone closure; automated metrics do not establish realism or musical quality. No release checks.

## Execution feasibility

Intended locus: owner's Windows 11 local executor. GitHub access verified by planner; installed tools and non-admin provisioning checked in the preflight. Bootstrap transfer delegated by owner. Provisioning must use non-admin isolated installs or explicit owner authorization. No CI substitution. Preflight all seven tools, licensed SoundFont and offline rendering before planner marks ready.

**Preflight 2026-12-25 (checked, local Windows 11):** [preflight report](../research/2026-12-25-m0001-preflight.md). All seven tools and the SoundFont provision without admin rights and complete local renders. Planner accepts Csound 6.18.1 and documented SuperCollider local configuration side effects. Network isolation is not required. Baseline: autonomous AI executor on the local Windows host, with human listening review. Bun is an authorized routine provisioning preflight; no permanent stack selected.

## Documentation

Record durable evidence and limitations in a dated research report under docs/research, link from milestone, and recommend next architecture without implementing it. Update project authority only for accepted decisions during planner review.

## Planner research reconciliation (A2)

Documentation evidence reviewed 2026-12-25; durable provenance in docs/research/2026-12-25-audio-technology.md. Remaining uncertainty is executable compatibility, comparative authoring quality and exact asset provenance, not missing product intent. No permanent stack decision. Local preflight and authorized portable Bun fallback establish credible execution route. Human acceptance is owner-only; implementer returns listening evidence for review, with AC-11 pending until owner disposition. No network isolation.

## Amendment A3 — Disposable CPU audio-perception preflight (2026-12-28)

Owner retains exploration: M0001 demonstrated rendering, not reliable semantic sound authoring. Technology selections remain accepted. Investigate whether existing perception models offer useful feedback to the existing text-based implementer without dedicated AI hardware or server. This is a bounded practical preflight, not a new architecture, formal benchmark, asset correction exercise or model training task.

- **AC-13:** Attempt CPU-only inference of LAION CLAP (initial candidate `laion/clap-htsat-unfused`) and LAION sound-effect captioning Whisper (`laion/sound-effect-captioning-whisper`) on the existing local Windows executor. Verify exact model revisions, licenses, runtime compatibility and download sizes before use; use trusted upstream packages and weights, no arbitrary remote model code. Record actual CPU/RAM, package versions, cold load and warm end-to-end per-file latency, approximate peak process memory, and actual outputs on a small representative selection of existing M0001 sounds (wood footstep, refrigerator, drone, rain; add useful contrasts if readily available). For CLAP use plausible competing labels and/or reference comparisons; retain raw scores, not calibrated probabilities. For captioning retain actual generated text. Assess actionable information and obvious errors against existing owner feedback; no claim of human-equivalent perception. Few seconds per typical clip is the owner's practical target, not a statistical acceptance threshold. Negative findings or documented inability to run are valid investigation outcomes after reasonable attempts. If slow but useful, consider at most one readily available compatible CPU-optimized runtime; no custom optimization.
- **AC-14:** Disposable provisioning and verified cleanup. Reuse existing uv; isolate CPU PyTorch, Transformers and required audio dependencies in `.tools/audio-perception/`, with separate compatible Python if needed. Redirect uv/Python downloads, Hugging Face, Torch and temporary caches there using process-local environment variables. No admin, CUDA, system PATH changes, existing M0001 environment changes or server. Estimate 5–8 GB temporary storage; check actual available space and download requirements before provisioning. Load one model at a time. Preserve small scripts, dependency lock, model provenance, timings, outputs and dated findings outside disposable directory; never commit weights or installed packages. After evidence collection stop experiment processes and remove only the dedicated directory, verify it is absent and report any residual external files or cleanup failures. Preserve existing tools and assets.

Planner rationale: CLAP fixed-size embeddings avoid autoregressive decoding; a third-party CPU benchmark reports subsecond warm inference (https://localai.tools/models/zero-shot-audio-classification/clap), hardware comparability unverified. Whisper Small CPU transcription benchmarks (https://github.com/SYSTRAN/faster-whisper#benchmark) suggest feasibility but do not establish latency for the fine-tuned captioner. Model cards: https://huggingface.co/laion/clap-htsat-unfused and https://huggingface.co/laion/sound-effect-captioning-whisper. Actual checkpoint performance, licensing and usefulness remain unchecked. Existing Windows provisioning is observed; new dependencies are authorized isolated preflight. Do not adopt either model as a permanent dependency; return recommendation and evidence to planner. No new audio production required. Prior AC-01–12 remain intact; owner listening review already recorded. Closeout corrections remain separate.

## Amendment A4 — CLAP-assisted procedural sound authoring (2026-12-28)

Planner accepts A3 evidence and cleanup. Owner rejects exact source classification as the primary evaluation objective: plausible acoustic associations (rain/stream, wind/ocean) can be useful or entirely acceptable. The LLM interprets CLAP evidence in context; perceptual plausibility and economical authoring matter more than physical correctness. CLAP is promising, not yet adopted. Captioner discontinued. Reference library deferred as future optimization. A3 observed CLAP median 0.35 s on local CPU, with reproducible provisioning and raw cosine scores; see [A3 findings](../research/2026-12-28-m0001-perception.md). A3 labels were mostly source descriptions, not perceptual vocabulary. A3 classification results do not establish failure of contextual feedback.

- **AC-15 — Investigative capability:** Reuse the pinned A3 CLAP CPU checkpoint and isolated toolchain. Establish practical LLM-directed iterative inquiries into source associations, material, impact, resonance, texture, temporal and tonal characteristics as relevant to the assets. Investigate compound descriptions, competing descriptions, wording sensitivity and reuse of audio embeddings for follow-up text queries; record actual outputs and representative latency including cached queries. Treat raw cosine scores as relative evidence, not calibrated probabilities, independent acoustic measurements or optimization targets. Use DSP and synthesis knowledge to corroborate or challenge interpretations. Investigate established procedural sound-design techniques as needed (e.g. Farnell's Designing Sound and Marching Onwards procedural footsteps); record sources and applicable insights, not an exhaustive taxonomy. No fixed experiment matrix, arbitrary query count or automated quality gate.
- **AC-16 — Wooden footstep production (owner acceptance required):** Produce convincing game-ready footsteps of a person walking on a wooden floor using procedural Csound synthesis. Start from the rejected M0001 wood assets as baseline; preserve them unchanged. Independently choose or redesign synthesis based on specialist knowledge, CLAP inquiries and DSP. Do not substitute downloaded recordings or recorded sample layers for procedural authoring; self-synthesized components allowed. Deliver at least three natural seeded variants, editable sources, reproducible WAV masters, technical checks and a listening package with individual steps and a walking sequence at plausible cadence. Prioritize recognizable footfall and wooden-floor character, natural variation and economical authoring; no requirement for literal physical simulation. Preserve representative before/after evidence and explain consequential iterations, including rejected hypotheses. Owner listening acceptance is mandatory; improved CLAP scores alone cannot satisfy AC-16. Return for review; if rejected, keep AC-16 open for correction. Do not claim to hear the sound.
- **AC-17 — Transfer and reusable findings:** Apply the inquiry/authoring approach to the rejected refrigerator loop and flying drone sound (explicitly a flying machine with motor/propeller character, not a musical drone). Attempt meaningful corrections, preserve baseline, editable sources and listening outputs; refrigerator remains seamless. These are secondary feasibility probes, not independent mandatory artistic acceptance gates. Record what worked, failed, was ambiguous or uneconomical, and reusable guidance for future implementers, with actual query/score/interpretation/action evidence. Do not claim improvements solely from similarity. Provide recommendations without adopting permanent dependencies.
- **AC-18 — Reproducible isolated execution and cleanup:** Reuse A3 provisioning, pinned dependencies and checkpoint; omit captioner downloads/installations where practical without changing prior evidence. CPU only, no server or system changes. Preserve small scripts, evidence and source assets; no weights or packages committed. Repeat A3 cleanup and verify dedicated directory absent and external state unchanged within documented verification limits; disclose residual files. Provide listening outputs in the existing review format, with original and revised sounds clearly identified.

Execution responsibility: implementer owns specialist preparation, inquiry design, synthesis and iterative correction. No new agents, reference library, permanent taxonomy, model training, custom inference optimization or production framework. Use a local process/session to avoid repeated model initialization if practical; no service infrastructure. Prior A3 cleanup was successful, so reprovisioning is authorized. Existing Csound and CLAP execution routes demonstrated on the actual Windows executor. No independent rerun by planner. Return for planner and owner review, not milestone closure. Prior obligations remain intact; A4 extends production acceptance beyond earlier AC-11 listening disposition.

## Completion note

Completed 2026-12-28. Planner accepts AC-01–18; owner accepted both wooden footstep voicings, optional creaking step and flying drone. Refrigerator needs work but is a secondary probe, not a blocker. Owner agreed feasibility is complete and authorized closure. See [A4 acceptance](../../listening/m0001-a4/ACCEPTANCE.md), [A4 findings](../research/2026-12-28-m0001-clap-authoring.md) and execution ledger. Accepted direction promoted into SPECS and ENGINEERING. No production architecture selected. Historical research harness limitations remain documented; no independent planner Windows rerun.

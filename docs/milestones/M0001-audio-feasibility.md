# Milestone — Audio authoring feasibility and technology selection

**ID:** M0001
**State:** implementing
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

## Completion note

Not complete. 2026-12-25: implementation delivered for planner and human review. AC-01–AC-10 and AC-12 have evidence; AC-11 awaits the owner's listening verdicts in [ACCEPTANCE.md](../../listening/m0001/ACCEPTANCE.md). Report: [M0001 findings](../research/2026-12-25-m0001-findings.md).

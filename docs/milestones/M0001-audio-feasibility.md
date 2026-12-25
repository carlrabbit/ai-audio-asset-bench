# Milestone — Audio authoring feasibility and technology selection

**ID:** M0001
**State:** draft
**Type:** investigation

## Implementation responsibility

Own delivery as a whole; independently design sounds and music, investigate and adapt within the selected comparative toolchain. Explain consequential choices and discoveries. Continue independent work through difficulties; escalate only genuine authorization or product decisions.

## Goal and constraints

Establish whether structured audio authoring is viable for agents with offline production, technical feedback and human final quality review. No permanent architecture, custom DSL, synthesizer, GUI, engine integration or generative audio model. Python is experimental orchestration only.

## Bootstrap prerequisite

Install the complete unchanged guide via `git subtree add --prefix=.guide/system https://github.com/carlrabbit/agentic-project-guides.git v1.3.0 --squash` (or exact tracked tree copy). Verify peeled commit `4691fc41bf21188587d89ae802cb5a13b063cdf0` and subtree tree `460b46e24efa50a7e0b1f82a3671cfde0099e298` against upstream. Create schema-2 `.guide-profile.json` using pinned template: base repository scope, capability-provider, exploration, AI-executed, local Windows, no extensions; do not claim tested platforms before testing. Read applicable bootstrap/planning rules to reconcile setup only. Report preflight and return to planner for readiness review before substantive experiments. Do not silently substitute tools.

## Experiments

1. Wooden door opening/closing: Csound composite friction, impact and latch.
2. Footsteps: Csound and sample composition, four distinct surfaces, at least three seeded variants each.
3. Breaking glass jar: Csound and SuperCollider, equivalent brief.
4. Refrigerator: Csound seamless mechanical loop.
5. Rain and wind: Csound and SuperCollider, equivalent ambience brief.
6. Futuristic drone: Csound synthetic sound.
7. Calm instrumental composition: music21 symbolic source, MIDI and FluidSynth with licensed SoundFont.
8. Tension music: music21, FluidSynth and Csound; at least four synchronized stems and mix.

Use librosa and FFmpeg for technical analysis; Python for orchestration. Select exact compatible versions during provisioning and document them. All assets require editable source, render instructions, WAV, machine-readable metrics and waveform/spectrogram previews. Music also requires symbolic source, stems where applicable and mix. Use licensed or self-authored samples. No cloud dependencies after provisioning.

## Acceptance and material obligations
- **AC-01:** Offline Windows provisioning and version/license inventory.
- **AC-02:** Eight rendered experiments with editable sources.
- **AC-03:** Comparable Csound/SuperCollider glass and weather experiments.
- **AC-04:** Reusable footstep components and seeded variations.
- **AC-05:** Symbolic music rendered reproducibly.
- **AC-06:** Aligned adaptive stems and loop boundaries.
- **AC-07:** Technical defect detection with injected controls.
- **AC-08:** Documented feedback-driven corrections.
- **AC-09:** Dependency and source provenance and redistribution review.
- **AC-10:** Evidence-backed research recommendations.
- **AC-11:** Human listening package and acceptance record.

## Execution obligation ledger

`.execution/M0001.md`.

## Validation

On local Windows, record actual tool versions and CLI invocations; demonstrate offline rerender with network disabled or equivalent verified isolation. Compare repeated seeded renders by PCM hash or documented numerical tolerance. Analyze peak, RMS, integrated loudness where meaningful, clipping, silence, spectra and loop discontinuity; compare known clean fixtures with injected clipping, silence, discontinuity and stem timing offset. Verify stem sample counts and alignment against score timing; compare synthesis tools under equivalent briefs and output conditions. Preserve before/after evidence for at least two feedback-driven corrections. Report negative findings honestly; a failed selected tool is a finding but unmet obligations remain blocked pending planner amendment. Human listens to all final outputs and records acceptance or correction requests; automated metrics do not establish realism or musical quality. No release checks.

## Execution feasibility

Intended locus: owner's Windows 11 local executor. GitHub access verified by planner; installed tools and installation permissions not verified. Bootstrap transfer delegated by owner. Provisioning must use non-admin isolated installs or explicit owner authorization. No CI substitution. Preflight all seven tools, licensed SoundFont and offline rendering before planner marks ready.

**Preflight 2026-12-25 (checked, local Windows 11):** [preflight report](../research/2026-12-25-m0001-preflight.md). All seven tools and the SoundFont provision without admin rights and complete local renders. Open for planner readiness review: Csound 6.18.1 selected because the 7.0.0 x64 release is installer-only; network-disabled isolation not yet demonstrated; baseline implementation model unselected.

## Documentation

Record durable evidence and limitations in a dated research report under docs/research, link from milestone, and recommend next architecture without implementing it. Update project authority only for accepted decisions during planner review.

## Completion note

Pending.

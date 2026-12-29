# Milestone — Operational Audio Asset Bench

**ID:** M0002
**State:** ready
**Type:** feature

## Implementation responsibility

You own delivery of this milestone as a whole. It contains the condensed results of earlier planning: product intent, project knowledge, design rationale, findings, assumptions and expected outcomes. Use that context to think independently, investigate, experiment and adapt. Planning is informed guidance, not an infallible implementation script. Choose the technical approach that best achieves the intended outcomes within actual project constraints; explain consequential choices and discoveries for review and future planning. Continue useful work through difficulties and checkpoints; seek owner clarification only when progress genuinely needs information, authorization or a product decision you cannot reasonably establish. You do not need a live planner session.

## Goal and target capability

Deliver an operational agent-first bench from editable sources to ordinary game-ready files and metadata. Demonstrate complete capabilities with representative sound effects, ambience and music rather than isolated infrastructure. M0001 proved technology and selected acoustic techniques; it did not establish production code.

## Architecture and invariants

Read docs/SPECS.md, ENGINEERING.md, TERMINOLOGY.md and AUDIO-AUTHORING.md. These are project authority. Use M0001 experimental sources as technical examples, not mandatory migration targets. Preserve historical research/evidence and accepted reference audio. New production sources may reuse or adapt successful techniques; do not silently transfer acceptance to changed authoring revisions.

Use Bun/TypeScript orchestration, native Csound, FluidSynth, FFmpeg and isolated CPU CLAP. Symbolic music implementation is open; Python specialist tools are permitted. Separate authored acoustic parameters from export profiles. A stable asset ID is not a source path or variation index. Recommend explicit source dependency declarations or a reliable dependency discovery mechanism; include shared instruments, sample content and effective acoustic parameters in review identity. Avoid invalidating review solely because an export codec changes.

Production is deterministic file rendering, not real-time synthesis. Consumer metadata describes decoded frames, half-open intervals and relative track balance. Derive markers from absolute timeline at export rate. For optional entry/ending, demonstrate a compatible authored transition rather than assuming wrapped tails are valid at first entry. Consumer owns runtime gain ramps and scheduling. WAV/Ogg encoding must be validated by decoding actual outputs. No SDL integration required.

For targeted export, recommend staging selected outputs and validating before replacing their manifest entries; preserve unselected entries/files, remove obsolete variants of the selected asset without deleting shared/unrelated data. Define failure behavior so a failed render does not publish a misleading successful manifest. No custom incremental build system.

CLAP is standard authoring capability, not a workflow gate. Keep installed model reusable; session-scoped CPU worker with explicit shutdown, content/model-sensitive cache, raw scores and contextual interpretation. Use DSP independently. No arbitrary similarity thresholds or required rounds. Optional acceptance is small metadata, not a system.

## Scope and exclusions

In scope: all capabilities in the agreed specifications, representative production assets, durable checks and operational guidance. Not in scope: game-engine integration, runtime synthesis, custom DSL, backend plugin architecture, permanent inference service, database, dedicated GUI, mandatory approvals, full game asset catalogue, reference-library calibration, solving refrigerator artistic quality, commercial release qualification.

## Acceptance and material obligations

- **AC-01:** Repository-local Bun CLI with discoverable commands, machine-readable results, meaningful failures and targeted/full operation.
- **AC-02:** Capability-group provisioning, pinned integrity and provenance, reuse, diagnostics and explicit cleanup without permanent host changes.
- **AC-03:** Typed editable asset definitions with stable identities, reusable source dependencies, explicit voicings, seeded variations and independent production profiles.
- **AC-04:** Real Csound rendering and reusable acoustic components demonstrated by accepted A4 wooden footsteps (both voicings and creak) and flying drone, preserving reference acoustic intent.
- **AC-05:** Real symbolic music and FluidSynth rendering, including mixed procedural/sampled instrumentation and reproducible editable composition.
- **AC-06:** One-shot, loop and synchronized composition production, including shared timeline, optional entry/ending and transition markers; demonstrate both music and nonmusical synchronized layers.
- **AC-07:** Versioned engine-independent manifest and WAV/Ogg exports with actual decoded format, frame counts, relative references, provenance and notices; no authoring runtime required by consumer.
- **AC-08:** Targeted and complete production with consistent inventories, no unrelated artifact loss, reproducible seeds and traceable effective inputs.
- **AC-09:** Technical validation and DSP inspection distinguish contract failures from advisory observations; real subprocess and decoding failures cannot masquerade as success.
- **AC-10:** Local CPU CLAP session lifecycle, text/audio and audio/audio inquiry, contextual sequence composition, content/model-keyed cache and lightweight inquiry evidence; explicit termination and cleanup.
- **AC-11:** Generated browser listening packages with variations, contextual sequences, loops, synchronized mixing and before/after comparison.
- **AC-12:** Optional revision-associated acceptance metadata, including source dependencies; missing or stale acceptance and absent CLAP never prevent otherwise valid production.
- **AC-13:** Representative end-to-end authored assets and review package demonstrate normal CLAP-assisted correction as well as direct unreviewed integration export; no mandatory artistic approval.
- **AC-14:** Durable integration checks and concise operational/authoring documentation covering actual CLI, provisioning, profiles, manifest and known limitations.

## Execution obligation ledger

Ledger: .execution/M0002.md. Preserve every effective obligation.

## Validation

Use real local tools and independently decode outputs. Focus on discriminating integration checks:
- Produce accepted-reference footstep families, drone loop, symbolic music with sampled/procedural stems and a nonmusical layered loop. Include an entry/loop/ending example with authored boundaries and inspect transition listening clips. Verify actual frame counts, marker positions and track balance at two export rates (choose practical rates with noninteger beat duration at one rate); check decoded WAV and Ogg. Do not equate equal lengths with audible continuity.
- Render identical pinned inputs twice; compare independently enumerated inventories and decoded PCM, not zipped prefixes. Change seed and confirm distinct reproducible variants. Change profile without changing authored identity; change shared source and confirm acceptance no longer applies. No acceptance or CLAP installed/running must still allow valid export.
- Produce multiple assets, then target one with changed variation count; verify unrelated manifest entries and file hashes survive, obsolete selected variants are not referenced, and injected renderer failure cannot publish success or corrupt previously valid unrelated output. Check nonzero exits even if output file exists. Reject broken references, duplicate IDs, malformed boundaries and mismatched synchronized tracks; report contextual seam/tail/transient observations without blanket rejection.
- Exercise actual CLAP CPU worker on reference and candidate audio, repeated questions, changed audio at same path and explicit shutdown. Verify cache behavior and evidence, not similarity quality thresholds. Demonstrate contextual reasoning with DSP and a correction; no new owner listening gate. Verify tool cleanup on disposable installation and reuse without unnecessary downloads.
- Open generated listening package locally, exercise individual and contextual playback, loop and stem controls and before/after comparisons. Report browser limitations honestly. Verify consumer artifacts can be read independently without authoring environment.

Execution feasibility: configured autonomous AI executor on local Windows 11 with repository/shell access. M0001 checked Csound 6.18.1, FluidSynth 2.6.4, FFmpeg, Bun 1.4.5, Python/uv and pinned CPU CLAP on Windows; prior provisioning and cleanup succeeded. See experiments/README.md, experiments/a4/README.md, experiments/perception/ and evidence/m0001/a4/ for actual invocations and locks. Csound ANSI path limitation is known: preflight path compatibility and use an authorized compatible local staging path or report actionable failure. Owner's established authorization covers repository-local provisioning, model downloads, rendering and local verification; reconfirmed in planning on 2026-12-29. Current tool availability and disk capacity are routine initial preflight checks: inspect available space and pinned tools, reuse or provision missing capability groups using the established local route; if a group cannot be provisioned, continue independent work and report the concrete blocker. Local tool downloads only, no admin/system changes or external publishing. No independent planner rerun.

Deferred to release: actual SDL3 consumer synchronization/seeking/loop qualification, commercial SoundFont provenance resolution or replacement, broader platform qualification. Do not claim these verified.

## Planner readiness review

2026-12-29: reviewed against the pinned guide, existing M0001 ledger, experimental reproduction instructions and consolidated authority. The scope is one coherent operational capability; all 14 obligations have matching pending ledger rows. Real renderer/decoder checks, targeted replacement failure, dependency-sensitive acceptance, CLAP cache invalidation and production without approval cover consequential failure modes. Prior Windows execution establishes the provisioning route; current availability is a routine preflight, not a new authorization gate. Exact CLI/schema/layout remain reversible implementation choices. Actual consumer playback and commercial provenance qualification are deferred, not claimed verified. No mandatory owner listening gate. Ready.

## Completion note

Pending.

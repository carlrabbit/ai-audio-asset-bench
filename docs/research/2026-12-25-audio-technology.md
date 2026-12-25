# Research — Audio production and TypeScript integration

Status: current (bounded documentation investigation)
Last verified: 2026-12-25
Related authority: docs/milestones/M0001-audio-feasibility.md; docs/SPECS.md; docs/ENGINEERING.md

## Question and context
Which textual, non-real-time rendering and analysis technologies justify actual production experiments for an AI-first game audio bench? Can Bun replace Python orchestration without recreating specialist DSP?

## Scope and evidence
Documentation inspection, not executable compatibility testing. Observed upstream documentation:
- https://csound.com/docs/manual/Using.html — CSD or separate orchestra/score; file output via -o, distinct from -odac. Pinned 6.18.1 observed working in local preflight.
- https://doc.sccode.org/Guides/Non-Realtime-Synthesis.html — 3.14.1 NRT server consumes prebuilt OSC score with -N, no hardware clock. Local preflight confirms.
- https://www.fluidsynth.org/wiki/UserManual/ — SoundFont2 MIDI synthesis; local preflight demonstrates fast file rendering with -F.
- https://faustdoc.grame.fr/manual/architectures/ and https://github.com/grame-cncm/faust/blob/master-dev/tools/faust2appls/faust2sndfile — DSP separated from host architecture; file processor build script uses bash, C++ and libsndfile. More build integration than already working renderers.
- https://github.com/SkAT-VG/SDT and https://skat-vg.github.io/SDT/ — C core, physically informed solid/liquid/gas/machine models, Max/Pd externals, current documentation GPLv3 or later (older documentation GPLv2 or later). Candidate for future physical modelling; exact release license and standalone Windows render route unverified.
- https://bun.com/docs/runtime/child-process — argument arrays, cwd/env, separate streams, exit status, timeout and Windows options. No audio device API needed.
- https://github.com/Tonejs/Midi and https://www.npmjs.com/package/%40tonejs/midi?activeTab=code — MIDI read/write, note timing, channels, controllers, instruments, TS types; MIT; npm reports 2.0.28 and last publication roughly five years ago. Repository master package version differs from published version; use published package pin.
- https://github.com/rochars/wavefile/blob/master/package.json and https://github.com/rochars/wavefile — 11.0.0 source manifest, MIT, Node >=8, TS declarations, zero dependencies, 24-bit PCM and cue metadata. Actual npm version and Bun behavior not checked.
- https://github.com/indutny/fft.js/ — MIT, real and complex radix FFT and inverse. Power-of-two window candidate; verify scaling/window normalization with known signals.
- https://github.com/tonaljs/tonal/blob/main/README.md — TS music theory, pure functions, no audio rendering; MIT library, AGPL site code excluded.
- https://ffmpeg.org/ffmpeg-filters.html — astats per-channel statistics, ebur128 loudness, spectrum visualization. Reuse rather than duplicate established DSP.
- https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General_License.md — v0.2 dated 2020-05-13, MIT with explicit acknowledgements/copyright requirement for derivative works; source lineage FluidR3/FluidR3Mono and named contributors. No explicit commercial-use prohibition. Exact applicability to rendered performances vs isolated samples not settled. Preserve full notices conservatively. Source inventory CSV referenced by license not inspected.
- Local observed evidence: docs/research/2026-12-25-m0001-preflight.md; exact tool versions, repeat PCM and fresh clone reproduction.

## Findings and implications
Inferred: Csound and SC are reasonable complementary candidates for score-driven procedural sound, FluidSynth for sampled instruments. Faust and SDT are credible alternatives but not necessary for first comparison. Bun is a plausible orchestration candidate without native audio bindings. Prefer FFmpeg for established metrics and compare small WAV/FFT/MIDI operations against observed Python baseline; tonal optional. No need for duplicate full pipeline. Python musicology/analysis remains available. Separate tool licenses from rights in sample-derived audio; avoid bundling tools. License text supports research use with notices; commercial release clearance remains conditional on actual asset provenance and interpretation.

## Uncertainty
No actual Bun execution, package maintenance audit beyond available publication metadata, transitive license audit, or comparative artistic results. Documentation does not establish runtime compatibility. GPL FAQ retrieval failed; external-process licensing assessment is provisional, not legal clearance. Source-level license review for exact native distributions remains AC-09. No broad survey of generative models; excluded by scope.

## Revalidation and authority promotion
Revalidate on dependency/runtime upgrades, source/license changes, contradictory experiments or reopening backend selection. M0001 carries the operative candidate and validation decisions; no permanent stack selected. Retain because external interfaces, version-specific license evidence and rejected alternatives inform later architecture.

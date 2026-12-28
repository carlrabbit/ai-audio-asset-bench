# M0001 A4 findings — CLAP-assisted procedural sound authoring

**Date:** 2026-12-28. **Host:** the M0001 Windows 11 machine, CPU only. **Status:** delivered for planner and owner review. **AC-16 is open until the owner accepts a footstep voicing.** The implementer has not listened to anything.

- Listen and record: [listening/m0001-a4/](../../listening/m0001-a4/index.html), [ACCEPTANCE.md](../../listening/m0001-a4/ACCEPTANCE.md).
- Sources and reproduction: [experiments/a4/](../../experiments/a4/README.md). Evidence: [evidence/m0001/a4/](../../evidence/m0001/a4/).
- M0001 sources, masters and listening copies are unchanged.

## 1. Outcome

| Sound | Delivered | What changed, in measurable terms | Confidence before listening |
|---|---|---|---|
| Wood footsteps | two voicings, 5 seeded steps each, 10-step walk each, one optional creaking step | pitched ringing partials replaced by dense damped resonances; heel, roll and ball phases | open |
| Refrigerator | 8 s seamless loop | rough pulse through cabinet resonances plus gurgles; energy below 150 Hz 69 % → about 30 % | secondary probe |
| Flying drone | 16 s seamless loop | four detuned propellers with blade harmonics, whine and chopped air | secondary probe |

Voicing **A (knock)** is the recommended one to judge first: it follows the sound-design reasoning and keeps more mid-range. Voicing **B (soft)** is duller and is the one CLAP scored higher. The disagreement is deliberate: your verdict also tests whether CLAP's preference was right.

All 16 masters render identically twice, with no clipping. Both loops pass the loop-point checks (step ratio below 0.3, no seam click).

## 2. Specialist knowledge used

| Source | Insight applied |
|---|---|
| A. Farnell, "Procedural synthetic footsteps for video games and animation", Pd Convention 2007 ([copy read](https://www.yumpu.com/en/document/view/36216466/procedural-synthetic-footsteps-for-video-games-and-obiwannabe)) | step = heel strike, roll, push-off from a ground-force curve; sharp impacts plus friction; a few resonances per surface; higher frequencies decay faster. It gives no wood parameters. |
| Nordahl, Serafin et al., IEEE TVCG 17(9), 2011 ([paper](https://vbn.aau.dk/ws/files/58485705/NORDAHL_IEEE_TVCG_VOL_17_NO._9_SEPTEMBER_2011.pdf)) | solid floors as impact and friction into modal filters; in their tests plain wood was mostly misidentified, creaking wood recognised well, and reverb pushed wood towards concrete. |

Not obtained: Turchet 2016 (connection reset) and the DAFx 2010 paper (refused). Frequencies, decay times and levels are the implementer's own engineering choices.

## 3. Diagnosis of the rejected footsteps

About 75 % of the energy was below 150 Hz, the spectrum was strongly tonal (flatness 0.02), and the spectrogram showed a few fixed partials, one near 110 Hz ringing through the whole clip. CLAP read the walk as "a percussion loop" (0.46), "a drum machine beat" (0.33) and "an artificial electronic sound" (0.29), against about zero for footsteps. DSP, CLAP and the owner's rejection agree. See [footstep_before_after.png](../../evidence/m0001/a4/footstep_before_after.png).

## 4. Inquiry → interpretation → action

Cosines are from walking sequences unless noted. Every question, score and latency is in [inquiries.jsonl](../../evidence/m0001/a4/inquiries.jsonl); every candidate is in [candidates.py](../../experiments/a4/candidates.py).

| Asked | Observed | Interpretation | Action |
|---|---|---|---|
| Control signals (click, noise thud, damped tone) | noise thud: "hammering on wood" 0.40; old baseline 0.10 | filtered noise is a better starting material than tones | noise-excited, damped floor |
| Longer hollow floor, hard sole, dry floor, creak | dry: floorboards 0.18 (old 0.02); hollow moved toward drums | ring reads as percussion | keep dry; **rejected** "hollow" |
| One change at a time around dry | shorter decay and sole friction helped; more room or click did not | friction separates a foot from a drum | **rejected** room and brightness |
| Material: wood, concrete, tile | 0.167, 0.167, 0.168; "carpet" 0.251 | CLAP cannot tell hard floors apart here; its favourite is probably muffled | stop optimizing on material; keep a brighter second voicing |
| Much stronger click | footstep reading collapsed | too clicky | **rejected** |
| Damp the mid resonances harder | floorboards 0.12 → 0.20, percussion 0.18 → 0.10, mid energy kept | ringing mids were the woodblock quality | voicing A |
| Finalists against control signals | "crisp, clear footsteps" 0.45 against 0.09–0.16 | the result is more than "any short noise at walking pace"; bare "wooden floor" barely separates (0.15 against 0.13) | accept as evidence of footfall, not of wood |
| Creak, three versions | "frog croaking" 0.21–0.45 throughout | pulse trains through resonances read as vocal | optional single step only |
| Fridge, buzz, air and gurgle | "compressor of a fridge" 0.40 → 0.48, "a synthesizer" 0.44 → 0.31 | cue toward an appliance | combined, less 100 Hz |
| Drone, propellers | "quadcopter hovering" 0.01 → 0.19, "electronic music" 0.56 → 0.19; "a synthesizer" stays near 0.48 | no longer musical; may still sound synthetic | keep; unresolved |

**Final files** (walks: original / A / B): "footsteps of a person walking" 0.03 / 0.18 / 0.26; "walking across wooden floorboards" 0.05 / 0.19 / 0.29; "a synthesizer" 0.30 / 0.01 / −0.04. These show movement away from the rejected reading, not acceptance. The creaking step is subtle (about 29 dB under the step) and CLAP does not register it as a creak ("creaking wooden floorboard" −0.05).

## 5. Reusable guidance

**Worked**
- Ask about the rejected sound first. A reading that matches the complaint gives a target to move away from.
- Include control signals. Some phrases score high for anything.
- Compare differences within one phrase across candidates; never compare absolute values between phrases.
- Ask the same thing several ways, and watch words with two meanings ("synthesizer drone").
- Ask about the *confusion* (percussion, carpet, frog), not only the target. This produced most corrections.
- Pair each reading with a spectrogram or band measurement before acting.

**Failed or ambiguous**
- Single steps of about 0.17 s score near zero; use a walking sequence.
- Regular rhythm itself reads as percussion.
- Hard-floor materials were not separable.
- Isolated-layer probes are level-normalized, so they say nothing about audibility in the mix. The creak was 47 dB down and inaudible while its probe looked informative; measure layer level.
- Highest score and best sound can differ: the top-scoring footstep was also the most "carpet".

**Economy.** One worker process loads once (about 16 s). A new sound costs about 0.26 s to embed (0.22–0.54 s); follow-up questions on cached sounds take 0.13–0.33 s. Peak working set 0.88 GB. Inference was never the bottleneck; designing questions and candidates was. No iteration budget was set; footsteps took five rounds (about 25 parameter sets), creak three versions, loops two rounds. **A budget of about three rounds per sound before owner listening is advisable.**

## 6. Recommendation

Do not adopt CLAP permanently yet: decide after the verdicts. If voicing A or B is accepted, and especially if CLAP's direction matches your preference, CLAP is worth keeping as an optional disposable investigation tool for diagnosing "why does this sound wrong". It should not be a quality gate.

## 7. Limits and deviations

- The only listener is the owner. CLAP's readings come from one checkpoint and prompts written by the implementer, who knew the intent.
- The walking cadence, take selection and level smoothing (5 of 12 seeds nearest the median brightness, level within ±1.5 dB) are design choices made after measurement.
- Candidates were not always one change apart, and the synthesis source was edited between rounds (softer ball strike after round one; creak rewritten twice), so earlier rounds cannot be re-rendered exactly from the final source.
- Steps are short (about 0.17 s) and dry; a game would add its own room acoustics.
- `experiments/perception/fetch_models.py` and `provision.ps1` gained options to fetch CLAP alone; defaults are unchanged.

## 8. Provenance and cleanup

All new audio is synthesized from repository sources (Csound 6.18.1); no recordings or samples. CLAP `laion/clap-htsat-unfused` at the A3 revision, Apache-2.0, same locked packages ([models.json](../../evidence/m0001/a4/models.json)). 

The reprovisioned `.tools/audio-perception/` directory (CLAP only) was removed with `cleanup.ps1` and verified absent. Twelve external locations compare unchanged from Git Bash and PowerShell views ([cleanup_verification.json](../../evidence/m0001/a4/cleanup_verification.json); size and file counts, not content hashes). The worker was stopped before removal. Residue outside the repository: the agent session's scratch and task-output files, including two downloaded papers; Windows-level traces were not examined.

## Owner and planner disposition (2026-12-28)

Owner accepted both wooden footstep voicings, optional creaking step and flying drone as convincing. Refrigerator needs work; owner notes appliance sounds vary with installation, including wooden enclosures. No separate walk/single-step preference supplied. AC-16 accepted. CLAP selected as optional contextual investigation capability, not a quality gate or mandatory dependency. No fixed three-round limit adopted. Reference library deferred. Feasibility complete; generalization and production economics remain unverified. Planner did not independently listen or rerun Windows experiments.

## Subsequent owner decision (2026-12-28)

CLAP is standard in normal sound-effect authoring and correction until experience justifies a narrower workflow. It remains unnecessary for rendering existing accepted sources and is not an artistic acceptance gate. Supported isolated local provisioning replaces the disposable-only research approach. This supersedes the optional-use recommendation above; SPECS and ENGINEERING are authoritative.

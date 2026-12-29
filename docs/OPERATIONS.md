# Operating the bench

Windows 11 x64. Host prerequisites on `PATH`: [Bun](https://bun.sh) 1.4.5 and, for the two Python-based
capabilities, [uv](https://docs.astral.sh/uv/). No administrator rights, no PATH or registry changes.

```powershell
bun install --frozen-lockfile
```

```powershell
bun run bench tools provision
```

```powershell
bun run bench produce
```

The package appears in `dist/default/`. `bun run bench help` lists every command. Each prints one JSON
document on stdout and progress on stderr.

| Exit | Meaning |
|---|---|
| 0 | success |
| 1 | technical contract failure (validation, clipping, incompatible package) |
| 2 | usage or definition error |
| 3 | missing capability or unusable environment |
| 4 | a renderer or tool failed |

## Capability groups

| Group | Contents | Needed for |
|---|---|---|
| `csound` | Csound 6.18.1 | procedural sources |
| `fluidsynth` | FluidSynth 2.6.4, MuseScore General SoundFont 0.2.0 (about 216 MB) | sampled instruments |
| `ffmpeg` | FFmpeg 8.1 (LGPL build) | Ogg encoding, loudness in `inspect` |
| `decode` | Python 3.13, libsndfile | verifying exports, `inspect` |
| `clap` | Python 3.13, CPU PyTorch, CLAP model (about 0.6 GB of weights) | `clap`, `ask`, `similar` only |

`tools provision` installs the first four; add `clap` by name, or use `--all`. Downloads are pinned and
SHA-256 checked (`provisioning/groups.json`, hash-locked `*.lock` files); installed groups are reused
without downloading. `tools status` reports versions, licenses, sources and readiness. `tools clean <group>`
removes that group's installation and downloads and refuses while its processes run.

| Variable | Purpose |
|---|---|
| `BENCH_TOOLS_DIR` | install and look up tools elsewhere (default `.tools/`) |
| `BENCH_TOOL_CSOUND`, `_FLUIDSYNTH`, `_FFMPEG`, `_SOUNDFONT` | use another installation of one tool |
| `BENCH_WORK_DIR` | intermediates (default `build/`); must be ASCII-only, because Csound 6.18 cannot write to other paths |
| `BENCH_ROOT` | authored content root (default: the repository) |

## Authoring

| Path | Content |
|---|---|
| `assets/**/*.asset.ts` | asset definitions, typed by `src/types.ts` |
| `library/` | shared Csound orchestras and score helpers |
| `profiles/*.json` | export settings |
| `review/comparisons.ts` | before/after entries for the listening package |
| `acceptance/` | optional acceptance records |

An asset file default-exports one asset or an array. Kinds:

- `one-shot`: orchestra files, macro parameters, a score, curated `seeds`, a family `gainDb` and optional
  per-seed `trimDb`. Variations beyond the listed seeds use `max(seeds) + 101 * n`.
- `loop`: additionally `seconds` and a `crossfade`. The score must render at least length plus crossfade.
- `composition`: a shared timeline and tracks: `midi` (FluidSynth), `csound-notes` (Csound from the same
  kind of note data) or `csound-texture`. See below for the forms.

Ids are stable and independent of file names. Orchestra files must be listed in `source.orchestra`
(`#include` is rejected) so that review identity sees them. Levels are authored; production never
normalizes. To give a one-shot a different voicing, define another asset.

Composition forms. The timeline's unit and its form are independent:

| Form | `beats` timeline | `seconds` timeline | Note tracks' `notes` |
|---|---|---|---|
| repeating | `loopBars`, optional `entryBars`, `endingBars` | `loopSeconds`, optional `entrySeconds`, `endingSeconds` | `{ entry?, loop, ending? }` |
| linear (plays once) | `bars` | `seconds` | a list |

A repeating composition needs `seamSeconds` (no longer than the loop, or than a given entry or ending); a
linear one must not have it. `tailSeconds` of decay follows the last section, except in a pure loop. Note
tracks need a beat timeline. A texture's `score(seconds, layout)` receives where file time zero and the
sections fall in render time, to author an entry or exit (`assets/fan/vent-fan.asset.ts`). Where a texture
track has an ending, its first `seamSeconds` are blended from the loop's own start, so author changes of
state after that.

Entry and ending: note tracks are rendered as entry, loop, loop, ending. The package holds entry, the
first loop pass and the ending that follows the second pass, so each carries true preceding sound. That
alone does not make a transition musical: write the entry's last bar to lead into the loop the same way
the loop's own last bar does. Listen to the three transition buttons.

Loop seams are blended with the audio that preceded the loop start (`seamSeconds`). This makes the sample
step continuous; it cannot make a mismatched phrase or texture sound continuous.

## Working loop

```powershell
bun run bench render sfx.water.drip
```

```powershell
bun run bench inspect sfx.water.drip
```

```powershell
bun run bench sequence sfx.water.drip --steps 6 --interval 0.9
```

```powershell
bun run bench clap start
```

```powershell
bun run bench ask --why "does it read as water" --prompts "a drop of water falling into water;an electronic beep" build/masters/sfx.water.drip/v01.wav
```

```powershell
bun run bench clap stop
```

`inspect` reports measurements and observations; they are advisory. CLAP returns raw cosine similarities:
compare candidates under the same prompts, include plausible confusions, try other wording, and check
against DSP. They are not probabilities or quality scores, and a higher number is not a goal. Questions,
audio digests, model identity and scores are appended to `build/inquiries.jsonl` (or `--log`); write your
reading of them with `--note` or next to the asset. Audio embeddings are cached by file content and model
in `.tools/audio-perception/embeddings`. The worker exits after 30 idle minutes if not stopped.

See [audio authoring guidance](AUDIO-AUTHORING.md).

## Production and profiles

```powershell
bun run bench produce sfx.footstep.wood.knock --variations 3
```

```powershell
bun run bench produce --profile compact
```

```powershell
bun run bench validate dist/compact
```

Without asset ids, production is complete: the manifest lists exactly the defined assets. With ids, only
those entries and their files are replaced. Everything is rendered and decoded in a staging directory
first; files are then placed in content-named directories and the manifest is swapped last, so a failed
run leaves the published package unchanged. A targeted run into a package made with a different profile
is refused.

What publication may remove: an output directory that a valid previous manifest referenced, that the new
one does not, and whose name is still the digest of exactly the files in it. Removal is file by file, never
recursive. A directory with an added, changed or linked entry is kept and listed in `retainedDirectories`.
If the previous manifest fails validation, a complete production replaces it and removes nothing
(`ignoredPreviousManifest`), and a targeted one is refused. A `manifest.json` this bench did not write is
never overwritten, and junctions or symlinks below the destination stop publication.

Levels are checked twice: the rendered signal before encoding, and the decoded file afterwards. A lossy
codec can overshoot a signal that was in range; any decoded sample above 0 dBFS fails production, with the
reduction needed. Nothing is normalized for you. Integer WAV with samples at full scale is rejected as
clipped. A peak above -0.1 dBFS is only an observation.

| Profile | Rate | One-shot | Loop and composition |
|---|---|---|---|
| `default` | 48 kHz | PCM16 WAV stereo | Ogg Vorbis q6 stereo |
| `compact` | 44.1 kHz, -1 dB | PCM16 WAV mono | Ogg Vorbis q4 stereo |
| `lossless` | 44.1 kHz | PCM24 WAV stereo | PCM24 WAV stereo |

A profile sets `sampleRate`, `levelDb`, a format per playback type and optional `variations` per asset id.
Masters are always 48 kHz; exports are resampled from them.

## Review

```powershell
bun run bench listen
```

Open `build/listening/default/index.html`. It embeds the audio and needs no server.

```powershell
bun run bench accept sfx.water.drip --note "good in the cave scene"
```

Acceptance records a revision: the definition, generated scores and MIDI, orchestra files, SoundFont,
processing code and seed offset. A change to any of them shows as `stale` in `list`. Profiles and variation
counts do not. Production never reads it.

## Manifest 1.0

`manifest.json` plus `audio/` and `notices/` is the whole consumer package. Types: `src/manifest.ts`; the
rules `validate` enforces on the serialized file: `src/contract.ts`.

- Positions are decoded sample frames; intervals are half-open `[start, end)`.
- `playback.type`: `one-shot`, `loop` or `composition`. A composition has `playback.form`: `linear`
  (play once; no `loop`) or `repeating` (has `loop`). Compositions' tracks share length and channel count.
- One-shots and loops list `variations` (alternatives); compositions list `tracks` (played together).
  Track balance is in the samples, `gainDb` is 0; summing all tracks at unity needs no extra gain unless
  `validate` reports `mix-over`.
- Loops and repeating compositions: play from 0 and repeat `playback.loop`. With `sections`: `entry` comes
  first (it may be empty) and, to leave, playback runs past `loop.end` into `ending` (it may be empty).
  `timeline` (tempo, bar length) is present only for musical compositions.
- `markers` carry bar, beat and transition frames, each derived from the absolute timeline at the export
  rate. Gain ramps and the moment of switching are the consumer's job.
- `file.frames` is authoritative. It equals the Ogg stream's final granule position, as libvorbisfile and
  libsndfile decode it. FFmpeg-based decoders (including browsers) may return up to one block of extra
  trailing samples: truncate to `frames`.
- `provenance` holds revision, parameters, seeds, source and sample digests, and tool versions.

## Checks

```powershell
bun run typecheck
```

```powershell
bun run test
```

The tests use the real tools and take several minutes. `tests/clap.test.ts` is skipped when the `clap`
group is not installed.

## Known limitations

- Pinned and verified on Windows x64 only. Output is reproducible with the pinned toolchain on one
  machine; bit identity across platforms or CPUs is not claimed.
- Consumer playback (SDL3 synchronization, compressed seeking, loop playback) is not verified.
- The SoundFont's individual sample provenance is unresolved; resolve or replace it before commercial release.
- Lantern Water is a pure loop: its first pass already contains the previous pass's tail. Fade it in, or
  author an entry.
- `decode` is required to publish, because FFmpeg cannot report exact Vorbis lengths.
- One production at a time per output directory, and one run per work directory for `render`.
- The refrigerator probe from M0001 is not part of the bench; its artistic target remains open.

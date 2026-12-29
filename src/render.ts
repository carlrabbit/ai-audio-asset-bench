// Native renderers and the authored processing that turns their output into 48 kHz masters.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Audio, concat, dbToGain, fadeOut, frames, gain, readWav, slice, trimTail } from "./audio.ts";
import { BenchError, RATE, ROOT, workDir } from "./env.ts";
import { run } from "./proc.ts";
import { noteScore, textureScore, timelineOf, trackMidi, type Timeline } from "./timeline.ts";
import { toolPath } from "./tools.ts";
import type { Asset, CompositionAsset, CsoundSource, LoopAsset, OneShotAsset, Track } from "./types.ts";

export async function renderCsound(source: CsoundSource, score: string, seed: number, out: string): Promise<Audio> {
  const csound = toolPath("csound");
  const orchestra = source.orchestra.map((f) => readFileSync(join(ROOT, f), "utf8")).join("\n");
  const csd = out.replace(/\.wav$/, ".csd");
  writeFileSync(
    csd,
    `<CsoundSynthesizer>\n<CsInstruments>\n${orchestra}\n</CsInstruments>\n<CsScore>\n${score}\n</CsScore>\n</CsoundSynthesizer>\n`,
  );
  const macros = Object.entries({ ...source.params, SEED: seed }).flatMap(([k, v]) => [`--omacro:${k}=${v}`, `--smacro:${k}=${v}`]);
  const { stdout, stderr } = await run(
    [csound, "-d", "-m0", "-W", "-f", "-+rtaudio=null", "-+rtmidi=null", "--sample-accurate", "-o", out, ...macros, csd],
    { env: { OPCODE6DIR64: join(csound, "..") }, cwd: join(out, "..") },
  );
  const text = stdout + stderr;
  const errors = /(\d+) errors in performance/.exec(text)?.[1];
  if (errors !== "0" || text.includes("INIT ERROR") || text.includes("PERF ERROR") || !existsSync(out)) {
    throw new BenchError("csound reported errors", 4, { output: text.slice(-2500), csd });
  }
  return finite(readWav(out), out);
}

export async function renderFluidsynth(midi: Uint8Array, out: string): Promise<Audio> {
  const file = out.replace(/\.wav$/, ".mid");
  writeFileSync(file, midi);
  const { stderr } = await run([
    toolPath("fluidsynth"), "-ni", "-q", "-f", "NUL", "-r", String(RATE), "-g", "0.5", "-C", "0",
    "-o", "synth.cpu-cores=1", "-o", "synth.reverb.room-size=0.55", "-o", "synth.reverb.level=0.6",
    "-T", "wav", "-O", "float", "-F", out, toolPath("soundfont"), file,
  ]);
  if (!existsSync(out) || /fluidsynth: error/i.test(stderr)) {
    throw new BenchError("fluidsynth reported errors", 4, { output: stderr.slice(-2500) });
  }
  return finite(readWav(out), out);
}

function finite(a: Audio, path: string): Audio {
  if (a.rate !== RATE || a.channels.length !== 2) throw new BenchError(`unexpected render format: ${path}`, 4);
  if (a.channels.some((ch) => ch.some((x) => !Number.isFinite(x)))) throw new BenchError(`non-finite samples: ${path}`, 1);
  return a;
}

export function effectiveSeeds(seeds: number[], count: number, offset: number): number[] {
  const last = Math.max(...seeds);
  return Array.from({ length: count }, (_, i) => (i < seeds.length ? seeds[i]! : last + 101 * (i - seeds.length + 1)) + offset);
}

export const defaultCount = (a: OneShotAsset | LoopAsset) => a.defaultVariations ?? a.seeds.length;

export type Variation = { id: string; seed: number; audio: Audio };
export type CompositionMaster = {
  timeline: Timeline;
  /** Each track starts `seamSeconds` before file time zero; that pre-roll feeds the loop seam. */
  tracks: { id: string; type: Track["type"]; seed?: number; audio: Audio }[];
};
export type Master = { kind: "one-shot" | "loop"; variations: Variation[] } | ({ kind: "composition" } & CompositionMaster);

export async function renderAsset(asset: Asset, options: { count?: number; seedOffset?: number; tag?: string } = {}): Promise<Master> {
  const dir = workDir("render", options.tag ?? "masters", asset.id);
  const offset = options.seedOffset ?? 0;
  if (asset.kind === "composition") return { kind: "composition", ...(await renderComposition(asset, dir, offset)) };
  const seeds = effectiveSeeds(asset.seeds, options.count ?? defaultCount(asset), offset);
  const variations: Variation[] = [];
  for (const [index, seed] of seeds.entries()) {
    const id = `v${String(index + 1).padStart(2, "0")}`;
    const raw = await renderCsound(asset.source, asset.score, seed, join(dir, `${id}.wav`));
    const audio = asset.kind === "one-shot" ? shapeOneShot(asset, raw, seed - offset) : shapeLoop(asset, raw);
    variations.push({ id, seed, audio });
  }
  return { kind: asset.kind, variations };
}

function shapeOneShot(asset: OneShotAsset, raw: Audio, authoredSeed: number): Audio {
  const trimmed = trimTail(raw, asset.trim.floorDb, asset.trim.fadeSeconds);
  return gain(trimmed, dbToGain(asset.gainDb + (asset.trimDb?.[authoredSeed] ?? 0)));
}

/** Blend the material that follows the loop end into its head. */
function shapeLoop(asset: LoopAsset, raw: Audio): Audio {
  const length = Math.round(asset.seconds * RATE);
  const fade = Math.round(asset.crossfade.seconds * RATE);
  if (frames(raw) < length + fade) {
    throw new BenchError(`${asset.id}: score renders ${frames(raw)} frames, a loop needs ${length + fade}`, 2);
  }
  const out = slice(raw, 0, length);
  out.channels.forEach((ch, c) => {
    const source = raw.channels[c]!;
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      const up = asset.crossfade.law === "power" ? Math.sin((t * Math.PI) / 2) : t;
      const down = asset.crossfade.law === "power" ? Math.cos((t * Math.PI) / 2) : 1 - t;
      ch[i] = source[i]! * up + source[length + i]! * down;
    }
  });
  return gain(out, dbToGain(asset.gainDb));
}

async function renderComposition(asset: CompositionAsset, dir: string, offset: number): Promise<CompositionMaster> {
  const timeline = timelineOf(asset);
  const at = (seconds: number) => Math.round(seconds * RATE);
  const linear = timeline.form === "linear";
  const pre = at(asset.seamSeconds ?? 0);
  const E = timeline.entrySeconds;
  const L = timeline.loopSeconds;
  const tracks: CompositionMaster["tracks"] = [];
  for (const track of asset.tracks) {
    const out = join(dir, `${track.id}.wav`);
    let audio: Audio;
    let seed: number | undefined;
    if (track.type === "csound-texture") {
      seed = track.seed + offset;
      const { score } = textureScore(asset, track);
      audio = slice(await renderCsound(track.source, score, seed, out), 0, pre + at(timeline.totalSeconds));
    } else {
      let full: Audio;
      if (track.type === "midi") full = await renderFluidsynth(trackMidi(asset, track), out);
      else {
        seed = track.seed + offset;
        full = await renderCsound(track.source, noteScore(asset, track), seed, out);
      }
      if (linear) audio = slice(full, 0, at(timeline.totalSeconds));
      else {
        // entry + first pass (or, with no entry, the second pass plus its predecessor's end) ...
        const head = E > 0 ? concat([slice(full, -pre, 0), slice(full, 0, at(E + L))]) : slice(full, at(L) - pre, at(2 * L));
        // ... then whatever follows the second pass
        const rest = timeline.endingSeconds > 0 ? [slice(full, at(E + 2 * L), at(E + 2 * L) + at(timeline.endingSeconds))] : [];
        audio = concat([head, ...rest]);
      }
    }
    audio = gain(audio, dbToGain(track.gainDb + asset.gainDb));
    if (linear || timeline.endingSeconds > 0) fadeOut(audio, at(0.05));
    tracks.push({ id: track.id, type: track.type, seed, audio });
  }
  return { timeline, tracks };
}

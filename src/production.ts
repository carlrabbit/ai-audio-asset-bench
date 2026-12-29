// Stage, verify, then publish. The manifest is replaced last and atomically, so a failure at any
// point leaves the previously published package as it was.
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { type Loaded, loadAssets, loadProfile, parametersOf, revisionOf, samplesUsed, select, sourceDependencies } from "./assets.ts";
import { type Audio, blendLead, blendSeam, dbToGain, frames, gain, peak, resample, slice, toChannels, writeWav } from "./audio.ts";
import { BenchError, CODE_ROOT, log, ROOT, workDir } from "./env.ts";
import { checkManifest, isBenchManifest } from "./contract.ts";
import { directoryDigest, removeOwned } from "./ownership.ts";
import { linkOnPath } from "./paths.ts";
import type { Manifest, ManifestAsset, ManifestFile, Playback } from "./manifest.ts";
import { run } from "./proc.ts";
import { type Master, renderAsset } from "./render.ts";
import { removeTree, sha256File, toolPath, toolVersions } from "./tools.ts";
import type { Asset, ExportFormat, Profile } from "./types.ts";
import { validatePackage } from "./validate.ts";

export type ProduceOptions = {
  ids: string[];
  profile: string;
  out: string;
  variations?: number;
  seedOffset?: number;
};

async function encode(audio: Audio, format: ExportFormat, stage: string, path: string): Promise<ManifestFile> {
  if (peak(audio) >= 32767 / 32768) {
    throw new BenchError(`${path}: would clip at ${(20 * Math.log10(peak(audio))).toFixed(2)} dBFS; lower gainDb or the profile levelDb`, 1);
  }
  const full = join(stage, path);
  mkdirSync(dirname(full), { recursive: true });
  let encoding: ManifestFile["encoding"];
  if (format.format === "wav") {
    encoding = format.bitDepth === 24 ? "pcm24" : "pcm16";
    writeWav(full, audio, encoding);
  } else {
    encoding = "vorbis";
    const source = full + ".source.wav";
    writeWav(source, audio, "float32");
    await run([
      toolPath("ffmpeg"), "-hide_banner", "-loglevel", "error", "-y", "-i", source, "-map_metadata", "-1",
      "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libvorbis", "-q:a", String(format.quality ?? 6), full,
    ]);
    unlinkSync(source);
    if (!existsSync(full)) throw new BenchError(`ffmpeg produced no file for ${path}`, 4);
  }
  return {
    path,
    format: format.format,
    encoding,
    sampleRate: audio.rate,
    channels: audio.channels.length,
    frames: frames(audio),
    bytes: statSync(full).size,
    sha256: sha256File(full),
  };
}

/** Export one rendered asset at the profile's rate into the stage directory. */
async function exportAsset(asset: Asset, master: Master, profile: Profile, stage: string): Promise<Pick<ManifestAsset, "playback" | "variations" | "tracks">> {
  const rate = profile.sampleRate;
  const format = profile[asset.kind === "one-shot" ? "oneShot" : asset.kind];
  const level = dbToGain(profile.levelDb);
  const finish = (a: Audio) => gain(toChannels(a, format.channels), level);
  const extension = format.format;

  if (master.kind !== "composition") {
    const variations: NonNullable<ManifestAsset["variations"]> = [];
    let loopFrames: number | undefined;
    for (const v of master.variations) {
      let audio: Audio;
      if (asset.kind === "loop") {
        loopFrames = Math.round(asset.seconds * rate);
        audio = resample(v.audio, rate, loopFrames, true);
      } else audio = resample(v.audio, rate, Math.round((frames(v.audio) * rate) / v.audio.rate));
      const file = await encode(finish(audio), format, stage, `audio/${asset.id}/${v.id}.${extension}`);
      variations.push({ id: v.id, seed: v.seed, file });
    }
    const playback: Playback = asset.kind === "loop" ? { type: "loop", loop: { start: 0, end: loopFrames! } } : { type: "one-shot" };
    return { playback, variations };
  }

  if (asset.kind !== "composition") throw new BenchError("internal: master does not match asset", 1);
  const { timeline } = master;
  const at = (seconds: number) => Math.round(seconds * rate);
  const linear = timeline.form === "linear";
  const pre = at(asset.seamSeconds ?? 0);
  const total = at(timeline.totalSeconds);
  const loop = { start: at(timeline.entrySeconds), end: at(timeline.entrySeconds + timeline.loopSeconds) };
  const tracks: NonNullable<ManifestAsset["tracks"]> = [];
  for (const t of master.tracks) {
    const whole = resample(t.audio, rate, pre + total);
    if (!linear) {
      const source = asset.tracks.find((x) => x.id === t.id)!;
      const law = source.type === "csound-texture" ? source.law : "linear";
      const lead = slice(whole, loop.start, loop.start + pre); // the audio just before the loop start
      // A texture is one continuous render, so its ending must also pick up from the loop start:
      // the blended loop end then leads equally well into a repeat or into the ending.
      if (source.type === "csound-texture" && total > loop.end) {
        blendLead(whole, pre + loop.end, slice(whole, pre + loop.start, pre + loop.start + pre), law);
      }
      blendSeam(whole, pre + loop.end, lead, law);
    }
    const file = await encode(finish(slice(whole, pre, pre + total)), format, stage, `audio/${asset.id}/${t.id}.${extension}`);
    tracks.push({ id: t.id, gainDb: 0, file });
  }
  const playback: Playback = {
    type: "composition",
    form: timeline.form,
    ...(linear ? {} : { loop }),
    ...(!linear && (loop.start > 0 || loop.end < total)
      ? { sections: { entry: { start: 0, end: loop.start }, loop, ending: { start: loop.end, end: total } } }
      : {}),
    ...(asset.timeline.type === "beats" ? { timeline: { bpm: asset.timeline.bpm, beatsPerBar: asset.timeline.beatsPerBar } } : {}),
    markers: timeline.markers
      .map((m) => ({ frame: at(m.seconds), type: m.type, name: m.name }))
      .filter((m) => m.frame < total),
    ...(asset.intensityLevels ? { intensityLevels: asset.intensityLevels } : {}),
  };
  return { playback, tracks };
}

const NOTICE_IDS = ["bench", "musescore-general"];

function writeNotices(dir: string, needed: Set<string>): Manifest["notices"] {
  const sources: Record<string, () => string> = {
    bench: () => readFileSync(join(CODE_ROOT, "LICENSE"), "utf8"),
    "musescore-general": () =>
      readFileSync(toolPath("soundfont-license"), "utf8") +
      "\n\nBench note: the provenance of individual samples in this SoundFont has not been independently " +
      "resolved. Resolve or replace it before commercial release.\n",
  };
  mkdirSync(join(dir, "notices"), { recursive: true });
  return [...needed].sort().map((id) => {
    const read = sources[id];
    if (!read) throw new BenchError(`no notice text for "${id}"`, 1);
    const file = `notices/${id}.txt`;
    writeFileSync(join(dir, file), read().replaceAll("\r\n", "\n"));
    return { id, file, sha256: sha256File(join(dir, file)) };
  });
}

/**
 * What is already at the destination. It is data from disk: `errors` must be empty before any of
 * it is carried into a new manifest or used as a reason to delete.
 */
function readPrevious(out: string): { manifest?: Manifest; errors: string[] } {
  const path = join(out, "manifest.json");
  if (!existsSync(path)) return { errors: [] };
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new BenchError(`existing ${path} is not valid JSON; remove it and run a complete production`, 1);
  }
  if (!isBenchManifest(data)) throw new BenchError(`${path} was not written by this bench; choose another --out`, 1);
  const errors = checkManifest(data);
  return errors.length ? { errors } : { manifest: data as Manifest, errors };
}

function lock(out: string): () => void {
  mkdirSync(out, { recursive: true });
  const path = join(out, ".bench-lock");
  const foreign = () => new BenchError(`${path} exists and is not a bench lock; remove it if it is safe to`, 1);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(path, "wx");
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return () => unlinkSync(path);
    } catch {
      if (!lstatSync(path).isFile()) throw foreign();
      const owner = readFileSync(path, "utf8");
      if (!/^\d+$/.test(owner)) throw foreign();
      try {
        process.kill(Number(owner), 0);
      } catch {
        unlinkSync(path); // the owner is gone
        continue;
      }
      throw new BenchError(`another production (pid ${owner}) is publishing to ${out}`, 1);
    }
  }
  throw new BenchError(`cannot lock ${out}`, 1);
}

/** Refuse to write through a junction or symlink below the destination. */
function assertNoLink(out: string, path: string): void {
  const link = linkOnPath(out, path);
  if (link) throw new BenchError(`${link} is a link or junction; publication only writes real directories below ${out}`, 1);
}

const memberFiles = (a: ManifestAsset) => [...(a.variations ?? []), ...(a.tracks ?? [])].map((m) => m.file.path);
const assetDirs = (m: Manifest | undefined) => new Set((m?.assets ?? []).flatMap(memberFiles).map((p) => posix.dirname(p)));

export async function produce(options: ProduceOptions) {
  const loaded = await loadAssets();
  const profile = loadProfile(options.profile);
  const complete = options.ids.length === 0;
  const selected: Loaded[] = select(loaded, options.ids);
  if (options.variations !== undefined) {
    if (!(Number.isInteger(options.variations) && options.variations > 0 && options.variations <= 64)) {
      throw new BenchError("--variations must be between 1 and 64", 2);
    }
    if (complete || selected.some((s) => s.asset.kind === "composition")) {
      throw new BenchError("--variations applies to targeted one-shot or loop assets", 2);
    }
  }
  const out = resolve(options.out);
  const seedOffset = options.seedOffset ?? 0;
  const stage = workDir("stage", `${process.pid}-${crypto.randomUUID().slice(0, 8)}`);
  readPrevious(out); // refuse a foreign destination before creating anything in it
  const unlock = lock(out);
  try {
    const { manifest: previous, errors: previousErrors } = readPrevious(out);
    if (!complete && previousErrors.length) {
      throw new BenchError(`the previous manifest in ${out} is invalid; run a complete production (no asset ids)`, 1, { errors: previousErrors });
    }
    if (!complete && previous && previous.profile.hash !== profile.hash) {
      throw new BenchError(`${out} was produced with a different profile; run a complete production (no asset ids)`, 1);
    }
    const tools = await toolVersions();
    const assets: ManifestAsset[] = [];
    for (const { asset } of selected) {
      log(`rendering ${asset.id}`);
      const count = options.variations ?? profile.variations?.[asset.id];
      const master = await renderAsset(asset, { count, seedOffset, tag: stage.split(/[\\/]/).at(-1) });
      const exported = await exportAsset(asset, master, profile, stage);
      const samples = samplesUsed(asset);
      assets.push({
        id: asset.id,
        title: asset.title,
        ...exported,
        provenance: {
          revision: revisionOf(asset, seedOffset),
          seedOffset,
          parameters: parametersOf(asset, count, seedOffset),
          sources: sourceDependencies(asset),
          samples,
          tools,
          notices: ["bench", ...(samples.length ? ["musescore-general"] : [])],
        },
      });
    }

    // Verify the staged selection as a package of its own, by decoding it.
    const header = {
      schema: "ai-audio-asset-bench/manifest" as const,
      version: "1.0" as const,
      profile: { id: profile.id, hash: profile.hash, sampleRate: profile.sampleRate, levelDb: profile.levelDb },
    };
    const staged: Manifest = { ...header, assets, notices: writeNotices(stage, new Set(assets.flatMap((a) => a.provenance.notices))) };
    writeFileSync(join(stage, "manifest.json"), JSON.stringify(staged, null, 1));
    const report = await validatePackage(stage);
    if (report.errors.length) throw new BenchError(`staged output failed validation: ${report.errors[0]}`, 1, { errors: report.errors });

    // Entries carried over from an earlier run must still be what that run published.
    const produced = new Set(assets.map((a) => a.id));
    const kept = complete ? [] : (previous?.assets ?? []).filter((a) => !produced.has(a.id));
    for (const member of kept.flatMap((a) => [...(a.variations ?? []), ...(a.tracks ?? [])])) {
      const full = join(out, member.file.path);
      if (linkOnPath(out, member.file.path) || !existsSync(full) || sha256File(full) !== member.file.sha256) {
        throw new BenchError(`published file ${member.file.path} is missing or changed; run a complete production`, 1);
      }
    }

    // Publish: new files under content-derived directory names, then the manifest.
    const moves: { from: string; path: string; sha256: string }[] = [];
    for (const asset of assets) {
      const members = [...(asset.variations ?? []), ...(asset.tracks ?? [])];
      const name = (path: string) => path.split("/").at(-1)!;
      const directory = `audio/${asset.id}/${directoryDigest(members.map((m) => ({ name: name(m.file.path), sha256: m.file.sha256 })))}`;
      for (const member of members) {
        const from = join(stage, member.file.path);
        member.file.path = `${directory}/${name(member.file.path)}`;
        moves.push({ from, path: member.file.path, sha256: member.file.sha256 });
      }
    }
    const all = [...kept, ...assets].sort((a, b) => a.id.localeCompare(b.id));
    const needed = new Set(all.flatMap((a) => a.provenance.notices));
    for (const path of [...moves.map((m) => m.path), ...[...needed].map((id) => `notices/${id}.txt`)]) assertNoLink(out, path);
    for (const move of moves) {
      const to = join(out, move.path);
      mkdirSync(dirname(to), { recursive: true });
      if (!existsSync(to) || sha256File(to) !== move.sha256) renameSync(move.from, to);
    }
    const manifest: Manifest = { ...header, assets: all, notices: writeNotices(out, needed) };
    const pending = join(out, `manifest.json.${crypto.randomUUID().slice(0, 8)}.tmp`);
    writeFileSync(pending, JSON.stringify(manifest, null, 1) + "\n", { flag: "wx" });
    renameSync(pending, join(out, "manifest.json"));

    // Only what a valid previous manifest referenced, the new one does not, and that still verifies
    // as this bench's own output is removed. An invalid previous manifest removes nothing.
    const referenced = assetDirs(manifest);
    const removed: string[] = [];
    const retained: { path: string; reason: string }[] = [];
    for (const directory of [...assetDirs(previous)].filter((d) => !referenced.has(d))) {
      const result = removeOwned(out, directory);
      if (result.removed) removed.push(directory);
      else retained.push({ path: directory, reason: result.reason });
    }
    for (const notice of previous?.notices ?? []) {
      const path = join(out, notice.file);
      const ours = NOTICE_IDS.includes(notice.id) && notice.file === `notices/${notice.id}.txt` && !needed.has(notice.id);
      if (ours && !linkOnPath(out, notice.file) && existsSync(path) && sha256File(path) === notice.sha256) unlinkSync(path);
    }
    return {
      out,
      profile: profile.id,
      complete,
      produced: assets.map((a) => ({ id: a.id, revision: a.provenance.revision, files: memberFiles(a).length })),
      kept: kept.map((a) => a.id),
      removedDirectories: removed,
      retainedDirectories: retained,
      ignoredPreviousManifest: previousErrors,
      observations: report.observations,
    };
  } finally {
    unlock();
    removeTree(stage);
    removeTree(join(dirname(dirname(stage)), "render", stage.split(/[\\/]/).at(-1)!));
  }
}

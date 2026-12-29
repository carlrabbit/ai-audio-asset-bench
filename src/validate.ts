// Consumer-side verification: only the manifest and the files it references are read.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkManifest, isBenchManifest } from "./contract.ts";
import { isPackagePath, linkOnPath } from "./paths.ts";
import { type Audio, frames, fromInterleavedF32, gainToDb, peak } from "./audio.ts";
import { BenchError, CODE_ROOT, workDir } from "./env.ts";
import { type Observation, observe } from "./inspect.ts";
import type { Manifest, ManifestFile } from "./manifest.ts";
import { run } from "./proc.ts";
import { pythonEnv, requirePython, sha256File } from "./tools.ts";

export type Decoded = { format: string; subtype: string; sampleRate: number; channels: number; frames: number; finite: boolean; error?: string };

/** Decode with libsndfile. Returns facts and, on request, the samples. */
export async function decode(paths: string[], samples = false): Promise<{ libsndfile: string; files: (Decoded & { audio?: Audio })[] }> {
  const python = requirePython("decode");
  const scratch = workDir("decode", `${process.pid}-${crypto.randomUUID().slice(0, 8)}`);
  const jobs = paths.map((path, i) => ({ path, raw: samples ? join(scratch, `${i}.f32`) : undefined }));
  const { stdout } = await run([python, "-I", "-B", join(CODE_ROOT, "src", "python", "decode.py")], {
    input: JSON.stringify(jobs),
    env: pythonEnv("decode"),
  });
  const result = JSON.parse(stdout) as { libsndfile: string; files: (Decoded & { audio?: Audio })[] };
  if (result.files.length !== paths.length) throw new BenchError("decoder returned an incomplete result", 4);
  result.files.forEach((f, i) => {
    const raw = jobs[i]!.raw;
    if (raw && !f.error) f.audio = fromInterleavedF32(readFileSync(raw), f.sampleRate, f.channels);
  });
  const { rmSync } = await import("node:fs");
  rmSync(scratch, { recursive: true, force: true });
  return result;
}

/**
 * Judged on what a consumer decodes, not on what was rendered. A lossy codec may overshoot a source
 * that was in range: anything above 0 dBFS would clip on integer playback. Integer PCM cannot exceed
 * full scale, so there a sample on the top or bottom code is the trace of clipping. Levels that are
 * merely close to full scale are advisory observations (see inspect.ts).
 */
function overFullScale(audio: Audio, subtype: string): string | undefined {
  const top = subtype === "PCM_16" ? 32767 / 32768 : subtype === "PCM_24" ? 8388607 / 8388608 : undefined;
  let count = 0;
  for (const channel of audio.channels) for (const x of channel) if (top === undefined ? Math.abs(x) > 1 : x >= top || x <= -1) count++;
  if (!count) return undefined;
  if (top !== undefined) return `${count} samples at integer full scale (clipped); lower gainDb or the profile levelDb`;
  const db = 20 * Math.log10(peak(audio));
  return `decoded audio exceeds full scale after ${subtype.toLowerCase()} encoding: peak +${db.toFixed(2)} dBFS, ${count} samples over; ` +
    `lower gainDb or the profile levelDb by at least ${(Math.ceil(db * 10) / 10 || 0.1).toFixed(1)} dB, or export this kind as WAV`;
}

export type Report = { errors: string[]; observations: (Observation & { file: string })[]; files: number };

export async function validatePackage(dir: string): Promise<Report> {
  const errors: string[] = [];
  const observations: Report["observations"] = [];
  const manifestPath = join(dir, "manifest.json");
  if (!existsSync(manifestPath)) throw new BenchError(`no manifest.json in ${dir}`, 1);
  let manifest: Manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    throw new BenchError(`manifest is not valid JSON: ${(error as Error).message}`, 1);
  }
  if (!isBenchManifest(manifest)) throw new BenchError(`unsupported manifest schema ${manifest?.schema} ${manifest?.version}`, 1);
  errors.push(...checkManifest(manifest));
  const root = resolve(dir);
  /** A reference that may be read: well formed, below the package, not reached through a link. */
  const readable = (path: unknown): path is string => isPackagePath(path) && !linkOnPath(root, path) && existsSync(join(root, path));
  const list = <T>(value: T[] | undefined): T[] => (Array.isArray(value) ? value.filter((x) => typeof x === "object" && x !== null) : []);
  for (const notice of list(manifest.notices)) {
    if (!readable(notice.file)) errors.push(`notice ${notice.id}: missing or unsafe file ${notice.file}`);
    else if (sha256File(join(root, notice.file)) !== notice.sha256) errors.push(`notice ${notice.id}: content differs from the manifest`);
  }

  // The structure may be wrong; keep checking whatever can still be read safely.
  type Item = { asset: Manifest["assets"][number]; label: string; file: ManifestFile };
  const items: Item[] = [];
  const assets = list(manifest.assets).filter((a) => typeof a.playback === "object" && a.playback !== null);
  for (const asset of assets) {
    for (const m of list<{ id: string; file: ManifestFile }>(asset.playback.type === "composition" ? asset.tracks : asset.variations)) {
      if (typeof m.file === "object" && m.file !== null) items.push({ asset, label: `${asset.id}/${m.id}`, file: m.file });
    }
  }

  const present = items.filter((item) => {
    if (readable(item.file.path)) return true;
    errors.push(`${item.label}: missing or unsafe file reference ${item.file.path}`);
    return false;
  });
  const decoded = present.length ? (await decode(present.map((i) => resolve(root, i.file.path)), true)).files : [];
  present.forEach(({ asset, label, file }, i) => {
    const got = decoded[i]!;
    if (got.error) return void errors.push(`${label}: cannot decode (${got.error})`);
    const format = got.format === "OGG" ? "ogg" : got.format.startsWith("WAV") ? "wav" : got.format;
    const encoding = got.subtype === "VORBIS" ? "vorbis" : got.subtype === "PCM_16" ? "pcm16" : got.subtype === "PCM_24" ? "pcm24" : got.subtype;
    for (const [name, actual, stated] of [
      ["format", format, file.format],
      ["encoding", encoding, file.encoding],
      ["sample rate", got.sampleRate, file.sampleRate],
      ["channels", got.channels, file.channels],
      ["frames", got.frames, file.frames],
    ] as const) {
      if (actual !== stated) errors.push(`${label}: decoded ${name} is ${actual}, manifest says ${stated}`);
    }
    if (sha256File(resolve(root, file.path)) !== file.sha256) errors.push(`${label}: content differs from the manifest`);
    if (!got.finite) errors.push(`${label}: non-finite samples`);
    const audio = got.audio!;
    if (peak(audio) === 0) errors.push(`${label}: file is silent`);
    const over = overFullScale(audio, got.subtype);
    if (over) errors.push(`${label}: ${over}`);

    const { playback } = asset;
    const inside = (s: { start: number; end: number }) =>
      Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 && s.start <= s.end && s.end <= got.frames;
    const loop = playback.loop && inside(playback.loop) && playback.loop.end <= got.frames ? playback.loop : undefined;
    for (const o of observe(audio, playback.type, loop)) observations.push({ file: label, ...o });
  });
  // the authored balance is in the samples, so a consumer sums tracks at unity: report what that sum does
  for (const asset of assets) {
    if (asset.playback.type !== "composition") continue;
    const tracks = present.flatMap((item, i) => (item.asset === asset && decoded[i]!.audio ? [decoded[i]!.audio!] : []));
    if (!tracks.length) continue;
    const length = Math.min(...tracks.map(frames));
    let top = 0;
    for (let c = 0; c < tracks[0]!.channels.length; c++) {
      for (let n = 0; n < length; n++) {
        let sum = 0;
        for (const t of tracks) sum += t.channels[c]![n]!;
        if (Math.abs(sum) > top) top = Math.abs(sum);
      }
    }
    if (top >= 1) observations.push({ file: asset.id, code: "mix-over", message: `all tracks summed at unity reach ${gainToDb(top)} dBFS and would clip without consumer headroom` });
  }
  return { errors: [...new Set(errors)], observations, files: present.length };
}

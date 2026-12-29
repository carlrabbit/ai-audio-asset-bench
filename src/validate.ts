// Consumer-side verification: only the manifest and the files it references are read.
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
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
  if (manifest.schema !== "ai-audio-asset-bench/manifest" || !/^1\./.test(manifest.version ?? "")) {
    throw new BenchError(`unsupported manifest schema ${manifest.schema} ${manifest.version}`, 1);
  }
  const root = resolve(dir);
  const safe = (path: string) => !isAbsolute(path) && !path.includes("\\") && resolve(root, path).startsWith(root);
  const notices = new Set<string>();
  for (const notice of manifest.notices) {
    notices.add(notice.id);
    const path = resolve(root, notice.file);
    if (!safe(notice.file) || !existsSync(path)) errors.push(`notice ${notice.id}: missing file ${notice.file}`);
    else if (sha256File(path) !== notice.sha256) errors.push(`notice ${notice.id}: content differs from the manifest`);
  }

  type Item = { asset: Manifest["assets"][number]; label: string; file: ManifestFile };
  const items: Item[] = [];
  const ids = new Set<string>();
  for (const asset of manifest.assets) {
    if (ids.has(asset.id)) errors.push(`duplicate asset id ${asset.id}`);
    ids.add(asset.id);
    for (const id of asset.provenance.notices) if (!notices.has(id)) errors.push(`${asset.id}: required notice "${id}" is not in the package`);
    const members = asset.playback.type === "composition" ? asset.tracks : asset.variations;
    if (!members?.length) {
      errors.push(`${asset.id}: no ${asset.playback.type === "composition" ? "tracks" : "variations"}`);
      continue;
    }
    if (new Set(members.map((m) => m.id)).size !== members.length) errors.push(`${asset.id}: duplicate member id`);
    for (const m of members) items.push({ asset, label: `${asset.id}/${m.id}`, file: m.file });
    if (asset.playback.type === "composition" && new Set(members.map((m) => `${m.file.frames}/${m.file.sampleRate}`)).size !== 1) {
      errors.push(`${asset.id}: synchronized tracks differ in length or sample rate`);
    }
  }

  const present = items.filter((item) => {
    const path = resolve(root, item.file.path);
    if (safe(item.file.path) && existsSync(path)) return true;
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
    if (file.sampleRate !== manifest.profile.sampleRate) errors.push(`${label}: sample rate differs from the profile`);
    if (sha256File(resolve(root, file.path)) !== file.sha256) errors.push(`${label}: content differs from the manifest`);
    if (!got.finite) errors.push(`${label}: non-finite samples`);
    const audio = got.audio!;
    if (peak(audio) === 0) errors.push(`${label}: file is silent`);

    const { playback } = asset;
    const inside = (s: { start: number; end: number }) =>
      Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 && s.start <= s.end && s.end <= got.frames;
    if (playback.loop && !(inside(playback.loop) && playback.loop.end > playback.loop.start)) errors.push(`${label}: malformed loop interval`);
    if (playback.sections) {
      const { entry, loop, ending } = playback.sections;
      const ok = [entry, loop, ending].every(inside) && entry.start === 0 && entry.end === loop.start && loop.end === ending.start &&
        ending.end === got.frames && loop.start === playback.loop?.start && loop.end === playback.loop?.end;
      if (!ok) errors.push(`${label}: sections do not partition the file around the loop`);
    }
    for (const marker of playback.markers ?? []) {
      if (!(Number.isInteger(marker.frame) && marker.frame >= 0 && marker.frame < got.frames)) errors.push(`${label}: marker "${marker.name}" is outside the file`);
    }
    const loop = playback.loop && inside(playback.loop) && playback.loop.end <= got.frames ? playback.loop : undefined;
    for (const o of observe(audio, playback.type, loop)) observations.push({ file: label, ...o });
  });
  // the authored balance is in the samples, so a consumer sums tracks at unity: report what that sum does
  for (const asset of manifest.assets) {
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

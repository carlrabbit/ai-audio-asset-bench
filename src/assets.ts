// Discovery, definition checks and authoring revisions.
import { existsSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { BenchError, CODE_ROOT, rel, ROOT } from "./env.ts";
import { isInside } from "./paths.ts";
import { defaultCount, effectiveSeeds } from "./render.ts";
import { formOf, noteScore, sectionUnits, textureScore, timelineOf, trackMidi } from "./timeline.ts";
import { artifact } from "./tools.ts";
import type { Asset, CompositionAsset, CsoundSource, Note, Profile, SectionNotes } from "./types.ts";

export type Loaded = { asset: Asset; file: string };

export async function loadAssets(): Promise<Loaded[]> {
  const root = join(ROOT, "assets");
  if (!existsSync(root)) throw new BenchError(`no assets directory in ${ROOT}`, 2);
  const files = [...new Bun.Glob("**/*.asset.ts").scanSync({ cwd: root, absolute: true })].sort();
  const loaded: Loaded[] = [];
  for (const file of files) {
    let module;
    try {
      module = await import(pathToFileURL(file).href);
    } catch (error) {
      throw new BenchError(`cannot load ${rel(file)}: ${(error as Error).message}`, 2);
    }
    for (const asset of [module.default].flat()) loaded.push({ asset, file: rel(file) });
  }
  const errors = checkDefinitions(loaded);
  if (errors.length) throw new BenchError(`invalid asset definitions: ${errors[0]}${errors.length > 1 ? ` (+${errors.length - 1} more)` : ""}`, 2, { errors });
  return loaded.sort((a, b) => a.asset.id.localeCompare(b.asset.id));
}

function checkSource(source: CsoundSource | undefined, where: string, errors: string[]): void {
  if (!source?.orchestra?.length) return void errors.push(`${where}: no orchestra source`);
  for (const path of source.orchestra) {
    const full = resolve(ROOT, path);
    if (isAbsolute(path) || !isInside(ROOT, full)) errors.push(`${where}: source must be inside the repository: ${path}`);
    else if (!existsSync(full) || !statSync(full).isFile()) errors.push(`${where}: missing source file ${path}`);
    else if (/^\s*#include/m.test(readFileSync(full, "utf8"))) {
      errors.push(`${where}: ${path} uses #include; list every file in "orchestra" so review identity can see it`);
    }
  }
  for (const [name, value] of Object.entries(source.params ?? {})) {
    if (!Number.isFinite(value)) errors.push(`${where}: parameter ${name} is not a number`);
  }
}

export function checkDefinitions(loaded: Loaded[]): string[] {
  const errors: string[] = [];
  const seen = new Map<string, string>();
  for (const { asset, file } of loaded) {
    const where = `${asset?.id ?? "?"} (${file})`;
    if (!asset?.id || !/^[a-z0-9]+([.-][a-z0-9]+)*$/.test(asset.id)) {
      errors.push(`${where}: id must be lower-case words joined by "." or "-"`);
      continue;
    }
    if (seen.has(asset.id)) errors.push(`duplicate asset id ${asset.id}: ${seen.get(asset.id)} and ${file}`);
    seen.set(asset.id, file);
    if (!Number.isFinite(asset.gainDb)) errors.push(`${where}: gainDb is not a number`);
    if (asset.kind === "composition") checkComposition(asset, where, errors);
    else if (asset.kind === "one-shot" || asset.kind === "loop") {
      checkSource(asset.source, where, errors);
      if (!asset.seeds?.length || !asset.seeds.every(Number.isInteger)) errors.push(`${where}: seeds must be integers`);
      else if (new Set(asset.seeds).size !== asset.seeds.length) errors.push(`${where}: duplicate seeds`);
      if (asset.kind === "loop" && !(asset.seconds > 0 && asset.crossfade?.seconds > 0 && asset.crossfade.seconds < asset.seconds)) {
        errors.push(`${where}: malformed loop boundaries (need 0 < crossfade < length)`);
      }
    } else errors.push(`${where}: unknown kind ${(asset as { kind: string }).kind}`);
  }
  return errors;
}

function checkComposition(asset: CompositionAsset, where: string, errors: string[]): void {
  const t = asset.timeline;
  if (t?.type !== "beats" && t?.type !== "seconds") return void errors.push(`${where}: timeline type must be "beats" or "seconds"`);
  const form = formOf(t);
  const given = t.type === "beats"
    ? { entry: t.entryBars, loop: t.loopBars, ending: t.endingBars, linear: t.bars }
    : { entry: t.entrySeconds, loop: t.loopSeconds, ending: t.endingSeconds, linear: t.seconds };
  const valid = (n: number | undefined) => n === undefined || (Number.isFinite(n) && n >= 0 && (t.type === "seconds" || Number.isInteger(n)));
  const lengths = form === "linear"
    ? given.linear! > 0 && given.entry === undefined && given.loop === undefined && given.ending === undefined
    : given.loop! > 0;
  if (!Object.values(given).every(valid) || !lengths || (t.type === "beats" && !(t.bpm > 0 && t.beatsPerBar > 0))) {
    return void errors.push(`${where}: malformed timeline boundaries (a loop length with optional entry and ending, or only a total length)`);
  }
  if (!(asset.tailSeconds >= 0)) errors.push(`${where}: tailSeconds must not be negative`);
  const timeline = timelineOf(asset);
  if (form === "linear") {
    if (asset.seamSeconds !== undefined) errors.push(`${where}: a linear composition has no loop seam; remove seamSeconds`);
  } else {
    const seam = asset.seamSeconds!;
    if (!(seam > 0 && seam < timeline.loopSeconds)) errors.push(`${where}: seamSeconds must be inside the loop`);
    if (timeline.entrySeconds > 0 && seam > timeline.entrySeconds) errors.push(`${where}: seamSeconds is longer than the entry`);
    if (timeline.endingSeconds > 0 && seam > timeline.endingSeconds) errors.push(`${where}: seamSeconds is longer than the ending`);
  }
  for (const p of asset.transitions ?? []) {
    if ((t.type === "beats" ? p.bar : p.seconds) === undefined) errors.push(`${where}: transition "${p.name}" needs a ${t.type === "beats" ? "bar" : "time"}`);
  }
  for (const m of timeline.markers) {
    if (!(m.seconds >= 0 && m.seconds < timeline.totalSeconds)) errors.push(`${where}: marker "${m.name}" is outside the timeline`);
  }
  const ids = asset.tracks?.map((track) => track.id) ?? [];
  if (!ids.length) return void errors.push(`${where}: no tracks`);
  if (new Set(ids).size !== ids.length) errors.push(`${where}: duplicate track id`);
  if (asset.intensityLevels?.some((level) => !level.length)) errors.push(`${where}: empty intensity level`);
  for (const id of asset.intensityLevels?.flat() ?? []) {
    if (!ids.includes(id)) errors.push(`${where}: intensity level names unknown track ${id}`);
  }
  const sections = sectionUnits(t);
  for (const track of asset.tracks) {
    const at = `${where} track ${track.id}`;
    if (!/^[a-z0-9]+([.-][a-z0-9]+)*$/.test(track.id)) errors.push(`${at}: invalid id`);
    if (!Number.isFinite(track.gainDb)) errors.push(`${at}: gainDb is not a number`);
    if (track.type !== "midi") checkSource(track.source, at, errors);
    if (track.type === "csound-texture") continue;
    if (t.type !== "beats") {
      errors.push(`${at}: note tracks need a beat timeline`);
      continue;
    }
    if (Array.isArray(track.notes) !== (form === "linear")) {
      errors.push(`${at}: notes must be ${form === "linear" ? "a list" : "given per section"} in a ${form} composition`);
      continue;
    }
    const groups: [string, Note[], number][] = Array.isArray(track.notes)
      ? [["linear", track.notes, sections.linear]]
      : (["entry", "loop", "ending"] as const).map((k) => [k, (track.notes as SectionNotes)[k] ?? [], sections[k]]);
    if (!(Array.isArray(track.notes) ? track.notes.length : track.notes?.loop?.length)) errors.push(`${at}: no ${form === "linear" ? "" : "loop "}notes`);
    for (const [section, notes, length] of groups) {
      const outside = notes.some(
        (n) => !(n.beat >= 0 && n.beats > 0 && n.beat + n.beats <= length + 1e-9 && n.pitch >= 0 && n.pitch < 128 && n.velocity > 0 && n.velocity < 128),
      );
      if (outside) errors.push(`${at}: mismatched with the shared timeline: ${section} notes exceed the ${length}-beat section or are invalid`);
    }
  }
}

export function loadProfile(name: string): Profile & { hash: string } {
  const path = join(ROOT, "profiles", `${name}.json`);
  if (!existsSync(path)) throw new BenchError(`no profile "${name}" in profiles/`, 2);
  const profile = JSON.parse(readFileSync(path, "utf8")) as Profile;
  const bad = (why: string) => new BenchError(`profile ${name}: ${why}`, 2);
  if (profile.id !== name) throw bad("id must match the file name");
  if (!(Number.isInteger(profile.sampleRate) && profile.sampleRate >= 8000 && profile.sampleRate <= 192000)) throw bad("sampleRate");
  if (!(Number.isFinite(profile.levelDb) && profile.levelDb <= 12)) throw bad("levelDb");
  for (const kind of ["oneShot", "loop", "composition"] as const) {
    const f = profile[kind];
    if (!f || (f.format !== "wav" && f.format !== "ogg") || (f.channels !== 1 && f.channels !== 2)) throw bad(kind);
  }
  return { ...profile, hash: hashJson(profile) };
}

export function hashText(text: string | Uint8Array): string {
  return new Bun.CryptoHasher("sha256").update(text).digest("hex");
}

/** Line endings are normalized so a checkout setting does not change review identity. */
export const hashSourceFile = (path: string) => hashText(readFileSync(path, "utf8").replaceAll("\r\n", "\n"));

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export const hashJson = (value: unknown) => hashText(canonical(value));

const PROCESSING = ["render.ts", "timeline.ts", "midi.ts", "audio.ts"];
let processing: string | undefined;

export function sourceDependencies(asset: Asset): { path: string; sha256: string }[] {
  const paths = asset.kind === "composition"
    ? asset.tracks.flatMap((t) => (t.type === "midi" ? [] : t.source.orchestra))
    : asset.source.orchestra;
  return [...new Set(paths)].sort().map((path) => ({ path, sha256: hashSourceFile(join(ROOT, path)) }));
}

export function samplesUsed(asset: Asset): { id: string; version: string; sha256: string; license: string }[] {
  if (asset.kind !== "composition" || !asset.tracks.some((t) => t.type === "midi")) return [];
  const { version, sha256, license } = artifact("soundfont");
  return [{ id: "soundfont", version, sha256, license }];
}

/**
 * Identity of what was authored: definition, generated scores and MIDI, source files, sample
 * content, processing code and seed offset. Export profile and variation count are not part of it.
 */
export function revisionOf(asset: Asset, seedOffset = 0): string {
  processing ??= hashJson(PROCESSING.map((f) => hashSourceFile(join(CODE_ROOT, "src", f))));
  const { title: _title, ...rest } = asset as Asset & { defaultVariations?: number };
  const authored: Record<string, unknown> = { ...rest, defaultVariations: undefined };
  if (asset.kind === "composition") {
    authored.tracks = asset.tracks.map((track) => ({
      ...track,
      source: "source" in track ? track.source : undefined,
      material:
        track.type === "midi" ? hashText(trackMidi(asset, track))
        : track.type === "csound-notes" ? noteScore(asset, track)
        : textureScore(asset, track).score,
      line: undefined,
      score: undefined,
    }));
  }
  return hashJson({ authored, sources: sourceDependencies(asset), samples: samplesUsed(asset), processing, seedOffset }).slice(0, 16);
}

export function parametersOf(asset: Asset, count: number | undefined, seedOffset: number): Record<string, unknown> {
  if (asset.kind === "composition") {
    return {
      timeline: asset.timeline,
      gainDb: asset.gainDb,
      tracks: asset.tracks.map((t) => ({
        id: t.id,
        type: t.type,
        gainDb: t.gainDb,
        ...(t.type === "midi" ? { program: t.program, channel: t.channel } : { params: t.source.params, seed: t.seed + seedOffset }),
      })),
    };
  }
  return {
    params: asset.source.params,
    gainDb: asset.gainDb,
    seeds: effectiveSeeds(asset.seeds, count ?? defaultCount(asset), seedOffset),
  };
}

export function select(loaded: Loaded[], ids: string[]): Loaded[] {
  if (!ids.length) return loaded;
  return ids.map((id) => {
    const found = loaded.find((l) => l.asset.id === id);
    if (!found) throw new BenchError(`unknown asset "${id}"; see: bun run bench list`, 2);
    return found;
  });
}

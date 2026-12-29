// Runtime rules of the manifest. The TypeScript types describe what the bench writes; this checks
// what is actually in a file, without reading audio.
import { isPackagePath } from "./paths.ts";

type Json = Record<string, unknown>;

export const SCHEMA = "ai-audio-asset-bench/manifest";

const object = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const array = (v: unknown): v is unknown[] => Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const whole = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min;
const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const hex = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const id = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]+([.-][a-z0-9]+)*$/.test(v);

/** True only for a manifest this bench family wrote; anything else must not be overwritten. */
export const isBenchManifest = (v: unknown): boolean => object(v) && v.schema === SCHEMA && /^1\./.test(String(v.version));

export function checkManifest(manifest: unknown): string[] {
  const errors: string[] = [];
  if (!isBenchManifest(manifest)) return ["not a supported manifest (schema and version)"];
  const m = manifest as Json;
  const profile = m.profile;
  if (!(object(profile) && text(profile.id) && text(profile.hash) && whole(profile.sampleRate, 1) && number(profile.levelDb))) {
    errors.push("profile is missing or malformed");
  }
  const notices = new Set<string>();
  if (!array(m.notices)) errors.push("notices must be a list");
  else {
    for (const n of m.notices) {
      if (!(object(n) && id(n.id) && hex(n.sha256))) errors.push("malformed notice entry");
      else if (!isPackagePath(n.file)) errors.push(`notice ${n.id}: unsafe file reference ${JSON.stringify(n.file)}`);
      else if (notices.has(n.id)) errors.push(`duplicate notice ${n.id}`);
      else notices.add(n.id);
    }
  }
  if (!array(m.assets)) return [...errors, "assets must be a list"];
  const ids = new Set<string>();
  const rate = object(profile) ? profile.sampleRate : undefined;
  for (const asset of m.assets) checkAsset(asset, ids, notices, rate, errors);
  return errors;
}

function checkAsset(asset: unknown, ids: Set<string>, notices: Set<string>, rate: unknown, errors: string[]): void {
  if (!object(asset) || !id(asset.id)) return void errors.push("asset without a valid id");
  const name = asset.id;
  const fail = (why: string) => void errors.push(`${name}: ${why}`);
  if (ids.has(name)) fail("duplicate asset id");
  ids.add(name);
  if (!text(asset.title)) fail("no title");
  const provenance = asset.provenance;
  if (!(object(provenance) && text(provenance.revision) && array(provenance.sources) && array(provenance.samples) && array(provenance.notices))) {
    fail("provenance is missing or malformed");
  } else {
    for (const notice of provenance.notices) if (!notices.has(String(notice))) fail(`required notice "${notice}" is not in the package`);
  }
  const playback = asset.playback;
  if (!object(playback)) return fail("no playback structure");
  const type = playback.type;
  if (type !== "one-shot" && type !== "loop" && type !== "composition") return fail(`unsupported playback type ${JSON.stringify(type)}`);

  const composition = type === "composition";
  const members = composition ? asset.tracks : asset.variations;
  const kind = composition ? "tracks" : "variations";
  if (asset[composition ? "variations" : "tracks"] !== undefined) fail(`a ${type} asset cannot also list ${composition ? "variations" : "tracks"}`);
  if (!array(members) || members.length === 0) return fail(`no ${kind}`);

  const memberIds = new Set<string>();
  const files: Json[] = [];
  for (const member of members) {
    if (!object(member) || !id(member.id)) {
      fail(`a member of ${kind} has no valid id`);
      continue;
    }
    if (memberIds.has(member.id)) fail(`duplicate member id ${member.id}`);
    memberIds.add(member.id);
    if (composition ? !number(member.gainDb) : !whole(member.seed, Number.MIN_SAFE_INTEGER)) fail(`${member.id}: missing ${composition ? "gainDb" : "seed"}`);
    const file = member.file;
    if (!object(file)) {
      fail(`${member.id}: no file`);
      continue;
    }
    if (!isPackagePath(file.path)) fail(`${member.id}: unsafe file reference ${JSON.stringify(file.path)}`);
    const encodings = file.format === "wav" ? ["pcm16", "pcm24"] : file.format === "ogg" ? ["vorbis"] : [];
    if (!encodings.includes(String(file.encoding))) fail(`${member.id}: unsupported format or encoding`);
    if (!(whole(file.sampleRate, 1) && (file.channels === 1 || file.channels === 2) && whole(file.frames, 1) && whole(file.bytes, 1) && hex(file.sha256))) {
      fail(`${member.id}: malformed file facts`);
      continue;
    }
    if (file.sampleRate !== rate) fail(`${member.id}: sample rate differs from the profile`);
    files.push(file);
  }
  if (new Set(files.map((f) => f.channels)).size > 1) fail(composition ? "synchronized tracks differ in channel count" : "variations differ in channel count");
  if (composition && new Set(files.map((f) => f.frames)).size > 1) fail("synchronized tracks differ in length");
  if (files.length !== members.length) return;

  const shortest = Math.min(...files.map((f) => f.frames as number));
  const interval = (v: unknown, empty: boolean): v is { start: number; end: number } =>
    object(v) && whole(v.start) && whole(v.end) && (empty ? v.start <= v.end : v.start < v.end) && v.end <= shortest;
  const absent = (...keys: string[]) => {
    for (const key of keys) if (playback[key] !== undefined) fail(`${type} playback cannot have "${key}"`);
  };

  if (type === "one-shot") return absent("form", "loop", "sections", "markers", "intensityLevels", "timeline");
  if (type === "loop") {
    absent("form", "sections", "markers", "intensityLevels", "timeline");
    if (!interval(playback.loop, false)) fail("missing or malformed loop interval");
    return;
  }

  const form = playback.form;
  if (form === "linear") absent("loop", "sections");
  else if (form === "repeating") {
    const loop = playback.loop;
    const sections = playback.sections;
    if (!interval(loop, false)) fail("missing or malformed loop interval");
    else if (sections === undefined) {
      if (loop.start !== 0 || loop.end !== shortest) fail("a repeating composition without sections must loop over the whole file");
    } else if (!(object(sections) && interval(sections.entry, true) && interval(sections.loop, false) && interval(sections.ending, true))) {
      fail("missing or malformed section intervals");
    } else if (!(sections.entry.start === 0 && sections.entry.end === loop.start && sections.loop.start === loop.start &&
      sections.loop.end === loop.end && sections.ending.start === loop.end && sections.ending.end === shortest)) {
      fail("sections do not partition the file around the loop");
    }
  } else fail(`composition form must be "linear" or "repeating", not ${JSON.stringify(form)}`);

  const timeline = playback.timeline;
  if (timeline !== undefined && !(object(timeline) && number(timeline.bpm) && timeline.bpm > 0 && whole(timeline.beatsPerBar, 1))) {
    fail("malformed timeline");
  }
  const markers = playback.markers;
  if (markers !== undefined) {
    if (!array(markers)) fail("markers must be a list");
    else for (const marker of markers) {
      if (!(object(marker) && text(marker.name) && ["bar", "beat", "transition"].includes(String(marker.type)))) fail("malformed marker");
      else if (!(whole(marker.frame) && marker.frame < shortest)) fail(`marker "${marker.name}" is outside the file`);
    }
  }
  const levels = playback.intensityLevels;
  if (levels !== undefined) {
    if (!array(levels) || !levels.every((l) => array(l) && l.length > 0)) fail("intensity levels must be non-empty lists of track ids");
    else for (const track of (levels as unknown[][]).flat()) {
      if (!memberIds.has(String(track))) fail(`intensity level names nonexistent track ${JSON.stringify(track)}`);
    }
  }
}

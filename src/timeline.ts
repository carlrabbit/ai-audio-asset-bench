// The absolute authored timeline of a composition and what each renderer is given for it.
// All positions are derived from seconds since the start, never from accumulated rounded lengths.
import { midiFile } from "./midi.ts";
import type { CompositionAsset, CsoundNoteTrack, MidiTrack, Note, SectionNotes, TextureTrack } from "./types.ts";

export type Form = "linear" | "repeating";

export type Timeline = {
  form: Form;
  entrySeconds: number;
  /** Zero for a linear composition. */
  loopSeconds: number;
  /** Length of the finite material of a linear composition; zero when repeating. */
  linearSeconds: number;
  /** Ending section plus decay tail; zero for a pure loop and for a linear composition. */
  endingSeconds: number;
  totalSeconds: number;
  /** Extra render time after the file proper. */
  tailSeconds: number;
  markers: { seconds: number; type: "bar" | "beat" | "transition"; name: string }[];
};

export const formOf = (t: CompositionAsset["timeline"]): Form =>
  (t.type === "beats" ? t.bars : t.seconds) === undefined ? "repeating" : "linear";

/** Section lengths in the timeline's own unit (beats or seconds). */
export function sectionUnits(t: CompositionAsset["timeline"]): { entry: number; loop: number; ending: number; linear: number } {
  if (t.type === "beats") {
    const bar = (n: number | undefined) => (n ?? 0) * t.beatsPerBar;
    return { entry: bar(t.entryBars), loop: bar(t.loopBars), ending: bar(t.endingBars), linear: bar(t.bars) };
  }
  return { entry: t.entrySeconds ?? 0, loop: t.loopSeconds ?? 0, ending: t.endingSeconds ?? 0, linear: t.seconds ?? 0 };
}

export function timelineOf(asset: CompositionAsset): Timeline {
  const t = asset.timeline;
  const form = formOf(t);
  const unit = t.type === "beats" ? 60 / t.bpm : 1;
  const units = sectionUnits(t);
  const [entry, loop, ending, linear] = [units.entry, units.loop, units.ending, units.linear].map((n) => n * unit) as [number, number, number, number];
  const markers: Timeline["markers"] = [];
  if (t.type === "beats") {
    const beats = units.entry + units.loop + units.ending + units.linear;
    for (let b = 0; b < beats; b++) {
      const bar = Math.floor(b / t.beatsPerBar) + 1;
      if (b % t.beatsPerBar === 0) markers.push({ seconds: b * unit, type: "bar", name: `bar ${bar}` });
      markers.push({ seconds: b * unit, type: "beat", name: `bar ${bar} beat ${(b % t.beatsPerBar) + 1}` });
    }
    for (const p of asset.transitions ?? []) {
      markers.push({ seconds: (p.bar! - 1) * t.beatsPerBar * unit, type: "transition", name: p.name });
    }
  } else {
    for (const m of t.markers ?? []) markers.push({ seconds: m.seconds, type: "transition", name: m.name });
    for (const p of asset.transitions ?? []) markers.push({ seconds: p.seconds!, type: "transition", name: p.name });
  }
  // a pure loop has no exit, so nothing follows it and its tail is not part of the file
  const endingSeconds = form === "repeating" && (entry > 0 || ending > 0) ? ending + asset.tailSeconds : 0;
  return {
    form,
    entrySeconds: entry,
    loopSeconds: loop,
    linearSeconds: linear,
    endingSeconds,
    totalSeconds: form === "linear" ? linear + asset.tailSeconds : entry + loop + endingSeconds,
    tailSeconds: asset.tailSeconds,
    markers: markers.sort((a, b) => a.seconds - b.seconds),
  };
}

/**
 * Repeating event tracks are rendered as entry, loop, loop, ending. The first loop pass follows the
 * entry (or, without an entry, supplies the preceding iteration); the ending follows the second
 * pass, so it starts from true prior-loop state instead of a wrapped or cut tail. Linear tracks are
 * rendered once.
 */
export function eventBeats(asset: CompositionAsset, track: MidiTrack | CsoundNoteTrack): { notes: Note[]; endBeat: number } {
  const t = asset.timeline as Extract<CompositionAsset["timeline"], { type: "beats" }>;
  const tail = asset.tailSeconds * (t.bpm / 60);
  const units = sectionUnits(t);
  if (formOf(t) === "linear") return { notes: track.notes as Note[], endBeat: units.linear + tail };
  const notes = track.notes as SectionNotes;
  const E = units.entry;
  const L = units.loop;
  const shift = (list: Note[] | undefined, by: number) => (list ?? []).map((n) => ({ ...n, beat: n.beat + by }));
  return {
    notes: [...shift(notes.entry, 0), ...shift(notes.loop, E), ...shift(notes.loop, E + L), ...shift(notes.ending, E + 2 * L)],
    endBeat: E + 2 * L + units.ending + tail,
  };
}

export function trackMidi(asset: CompositionAsset, track: MidiTrack): Uint8Array {
  const { bpm } = asset.timeline as { bpm: number };
  const { notes, endBeat } = eventBeats(asset, track);
  return midiFile(bpm, track.channel, track.program, notes, endBeat);
}

export function noteScore(asset: CompositionAsset, track: CsoundNoteTrack): string {
  const { bpm } = asset.timeline as { bpm: number };
  const spb = 60 / bpm;
  const { notes, endBeat } = eventBeats(asset, track);
  const lines = [...notes]
    .sort((a, b) => a.beat - b.beat || a.pitch - b.pitch)
    .map((n) => track.line({ start: n.beat * spb, duration: n.beats * spb, pitch: n.pitch, velocity: n.velocity }));
  return [...lines, `e ${(endBeat * spb).toFixed(3)}`].join("\n") + "\n";
}

export function textureScore(asset: CompositionAsset, track: TextureTrack): { score: string; seconds: number } {
  const timeline = timelineOf(asset);
  const start = asset.seamSeconds ?? 0;
  // pre-roll for the seam, the file itself, and a margin
  const seconds = Math.ceil(start + timeline.totalSeconds + 1);
  const unit = asset.timeline.type === "beats" ? 60 / asset.timeline.bpm : 1;
  const ending = sectionUnits(asset.timeline).ending * unit;
  const layout = { start, entry: timeline.entrySeconds, loop: timeline.loopSeconds, ending, linear: timeline.linearSeconds, tail: timeline.tailSeconds };
  return { score: track.score(seconds, layout), seconds };
}

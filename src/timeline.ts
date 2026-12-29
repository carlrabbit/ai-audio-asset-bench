// The absolute authored timeline of a composition and what each renderer is given for it.
// All positions are derived from seconds since the start, never from accumulated rounded lengths.
import { midiFile } from "./midi.ts";
import type { CompositionAsset, CsoundNoteTrack, MidiTrack, Note, TextureTrack } from "./types.ts";

export type Timeline = {
  entrySeconds: number;
  loopSeconds: number;
  /** Ending section plus decay tail; zero for a pure loop. */
  endingSeconds: number;
  totalSeconds: number;
  /** Extra render time after the file proper. */
  tailSeconds: number;
  markers: { seconds: number; type: "bar" | "beat" | "transition"; name: string }[];
};

export function timelineOf(asset: CompositionAsset): Timeline {
  const t = asset.timeline;
  let entry = 0, loop = 0, ending = 0;
  const markers: Timeline["markers"] = [];
  if (t.type === "beats") {
    const beat = 60 / t.bpm;
    entry = t.entryBars * t.beatsPerBar * beat;
    loop = t.loopBars * t.beatsPerBar * beat;
    ending = t.endingBars * t.beatsPerBar * beat;
    const beats = (t.entryBars + t.loopBars + t.endingBars) * t.beatsPerBar;
    for (let b = 0; b < beats; b++) {
      const bar = Math.floor(b / t.beatsPerBar) + 1;
      if (b % t.beatsPerBar === 0) markers.push({ seconds: b * beat, type: "bar", name: `bar ${bar}` });
      markers.push({ seconds: b * beat, type: "beat", name: `bar ${bar} beat ${(b % t.beatsPerBar) + 1}` });
    }
    for (const p of asset.transitions ?? []) {
      markers.push({ seconds: (p.bar! - 1) * t.beatsPerBar * beat, type: "transition", name: p.name });
    }
  } else {
    loop = t.loopSeconds;
    for (const m of t.markers ?? []) markers.push({ seconds: m.seconds, type: "transition", name: m.name });
    for (const p of asset.transitions ?? []) markers.push({ seconds: p.seconds!, type: "transition", name: p.name });
  }
  const hasExit = entry > 0 || ending > 0;
  const endingSeconds = hasExit ? ending + asset.tailSeconds : 0;
  return {
    entrySeconds: entry,
    loopSeconds: loop,
    endingSeconds,
    totalSeconds: entry + loop + endingSeconds,
    tailSeconds: asset.tailSeconds,
    markers: markers.sort((a, b) => a.seconds - b.seconds),
  };
}

/**
 * Event tracks are rendered as entry, loop, loop, ending. The first loop pass follows the entry
 * (or, without an entry, supplies the preceding iteration); the ending follows the second pass, so
 * it starts from true prior-loop state instead of a wrapped or cut tail.
 */
export function eventBeats(asset: CompositionAsset, track: MidiTrack | CsoundNoteTrack): { notes: Note[]; endBeat: number } {
  const t = asset.timeline as Extract<CompositionAsset["timeline"], { type: "beats" }>;
  const E = t.entryBars * t.beatsPerBar;
  const L = t.loopBars * t.beatsPerBar;
  const End = t.endingBars * t.beatsPerBar;
  const shift = (notes: Note[] | undefined, by: number) => (notes ?? []).map((n) => ({ ...n, beat: n.beat + by }));
  return {
    notes: [
      ...shift(track.notes.entry, 0),
      ...shift(track.notes.loop, E),
      ...shift(track.notes.loop, E + L),
      ...shift(track.notes.ending, E + 2 * L),
    ],
    endBeat: E + 2 * L + End + asset.tailSeconds * (t.bpm / 60),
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
  // pre-roll for the seam, the file itself, and a margin
  const seconds = Math.ceil(asset.seamSeconds + timeline.totalSeconds + 1);
  return { score: track.score(seconds), seconds };
}

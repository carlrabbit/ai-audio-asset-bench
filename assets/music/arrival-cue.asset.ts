// A finite synchronized composition: a two-bar arrival cue in the Lantern Water harmony that plays
// once. No loop, no sections; stems stay separate.
import { chord, pitch } from "../../library/music/notes.ts";
import type { CompositionAsset, Note } from "../../src/types.ts";

const note = (beat: number, name: string, beats: number, velocity: number): Note => ({ beat, beats, pitch: pitch(name), velocity });

export default {
  kind: "composition",
  id: "music.arrival-cue",
  title: "Arrival cue",
  timeline: { type: "beats", bpm: 84, beatsPerBar: 4, bars: 2 },
  tailSeconds: 3,
  gainDb: 6,
  tracks: [
    { id: "strings", type: "midi", program: 48, channel: 0, gainDb: 0,
      notes: [...chord("D3 A3 F4", 0, 4, 52), ...chord("D3 B3 F#4", 4, 4, 62)] },
    { id: "horn", type: "midi", program: 60, channel: 0, gainDb: -2,
      notes: [note(1, "A3", 1, 70), note(2, "D4", 2, 78), note(4, "F#4", 4, 84)] },
    { id: "drum", type: "csound-notes", source: { orchestra: ["library/csound/tension_layers.orc"], params: {} }, seed: 81, gainDb: -10,
      notes: [{ beat: 0, beats: 0.25, pitch: 36, velocity: 80 }, { beat: 4, beats: 0.25, pitch: 36, velocity: 100 }],
      line: ({ start, velocity }) => `i "Kick" ${start.toFixed(6)} 0.35 ${(velocity / 127).toFixed(4)}` },
  ],
} satisfies CompositionAsset;

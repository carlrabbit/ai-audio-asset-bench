// "Lantern Water": original calm loop, D major, 72 BPM, 16 bars (A 1-8, B 9-16). Bar 16 ends on the
// dominant so the piece loops back into bar 1. Composition from M0001; rendered here as FluidSynth stems.
import { chord } from "../../library/music/notes.ts";
import type { CompositionAsset, MidiTrack, Note } from "../../src/types.ts";

/** One list per bar of [pitches or null for a rest, length in beats]. */
type Bars = [string | null, number][][];

const melody: Bars = [
    [["F#5", 2], ["E5", 1], ["D5", 1]],
    [["F#5", 1.5], ["E5", .5], ["D5", 2]],
    [["B4", 1], ["D5", 1], ["F#5", 2]],
    [["E5", 3], [null, 1]],
    [["A5", 2], ["F#5", 1], ["E5", 1]],
    [["D5", 1.5], ["E5", .5], ["F#5", 1], ["D5", 1]],
    [["E5", 1], ["G5", 1], ["F#5", 1], ["D5", 1]],
    [["D5", 2], ["C#5", 2]],
    [["D5", 1], ["F#5", 1], ["A5", 2]],
    [["A5", 1], ["E5", 1], ["C#5", 2]],
    [["B4", 1], ["D5", 1], ["G5", 2]],
    [["F#5", 3], ["E5", 1]],
    [["G5", 1.5], ["F#5", .5], ["E5", 1], ["B4", 1]],
    [["D5", 2], ["F#5", 2]],
    [["B4", 1], ["D5", 1], ["F#5", 1], ["E5", 1]],
    [["E5", 2], [null, 2]],
];

// string voicings: voices move mostly by step or stay
const strings: Bars = [
    [["A3 C#4 F#4", 4]], [["A3 D4 F#4", 4]], [["B3 D4 F#4", 4]], [["G3 D4 E4", 4]],
    [["A3 C#4 F#4", 4]], [["B3 D4 F#4", 4]], [["B3 D4 F#4", 4]], [["G3 D4 E4", 2], ["G3 C#4 E4", 2]],
    [["A3 D4 F#4", 4]], [["A3 C#4 E4", 4]], [["B3 D4 F#4", 4]], [["A3 D4 F#4", 4]],
    [["G3 B3 D4", 4]], [["A3 B3 D4", 4]], [["B3 D4 F#4", 4]], [["A3 D4 E4", 2], ["A3 C#4 E4", 2]],
];

const bass: Bars = [
    [["D2", 4]], [["B1", 4]], [["G1", 4]], [["A1", 4]],
    [["F#2", 4]], [["G2", 4]], [["E2", 4]], [["A1", 4]],
    [["B1", 4]], [["F#2", 4]], [["G2", 4]], [["F#2", 4]],
    [["E2", 4]], [["B1", 4]], [["G1", 4]], [["A1", 4]],
];

// eight eighth notes per bar, rising and falling through the chord
const piano = [
    "D3 A3 C#4 E4 F#4 E4 C#4 A3", "B2 F#3 A3 D4 F#4 D4 A3 F#3", "G2 D3 F#3 B3 D4 B3 F#3 D3",
    "A2 E3 G3 D4 E4 D4 G3 E3", "F#2 D3 A3 C#4 D4 C#4 A3 D3", "G2 D3 F#3 B3 D4 B3 F#3 D3",
    "E2 B2 G3 D4 F#4 D4 G3 B2", "A2 E3 G3 D4 A2 E3 G3 C#4",
    "B2 F#3 A3 D4 F#4 D4 A3 F#3", "F#2 C#3 A3 C#4 E4 C#4 A3 C#3", "G2 D3 B3 D4 F#4 D4 B3 D3",
    "F#2 D3 A3 D4 F#4 D4 A3 D3", "E2 B2 G3 B3 D4 B3 G3 B2", "B2 F#3 A3 B3 D4 B3 A3 F#3",
    "G2 D3 F#3 B3 D4 B3 F#3 D3", "A2 E3 A3 D4 A2 E3 G3 C#4",
];

function line(bars: Bars, velocity: number, accent = 0): Note[] {
  return bars.flatMap((events, bar) => {
    let beat = 0;
    const swell = 6 - Math.abs((bar % 8) - 4) * 2; // towards the middle of each eight-bar phrase
    return events.flatMap(([names, length]) => {
      const notes = names ? chord(names, bar * 4 + beat, length, velocity + swell + (beat === 0 ? accent : 0)) : [];
      beat += length;
      return notes;
    });
  });
}

const stem = (id: string, program: number, gainDb: number, loop: Note[]): MidiTrack => ({
  id, type: "midi", program, channel: 0, gainDb, notes: { loop },
});

export default {
  kind: "composition",
  id: "music.lantern-water",
  title: "Lantern Water",
  timeline: { type: "beats", bpm: 72, beatsPerBar: 4, entryBars: 0, loopBars: 16, endingBars: 0 },
  tailSeconds: 8,
  seamSeconds: 0.02,
  gainDb: 8.5,
  tracks: [
    stem("flute", 73, -4.437, line(melody, 68, 4)),
    stem("piano", 0, 5.105, line(piano.map((bar) => bar.split(" ").map((p): [string, number] => [p, 0.5])), 46, 8)),
    stem("strings", 48, -1.938, line(strings, 44)),
    stem("cello", 42, -2.499, line(bass, 54)),
  ],
  transitions: [{ name: "section B", bar: 9 }],
} satisfies CompositionAsset;

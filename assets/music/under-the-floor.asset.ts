// "Under the Floor": adaptive tension piece, D phrygian colour, 96 BPM. Entry (2 bars), loop (8 bars),
// ending (2 bars). Strings, ostinato and horn are sampled; pulse and dread are Csound synthesis of the
// same note data. The last entry bar is the last loop bar, so the loop's first pass and every repeat
// are approached by the same music: that, not a wrapped tail, is what makes the transition fit.
import { chord, excerpt, pitch } from "../../library/music/notes.ts";
import type { CompositionAsset, CsoundNoteTrack, Note } from "../../src/types.ts";

// a slow chromatic squeeze: Dm - Eb/D - Dm - Edim/D ...
const stringChords: [string, number][] = [
  ["D3 A3 F4", 4], ["D3 A3 F4", 4], ["D3 Bb3 G4", 4], ["D3 A3 F4", 4],
  ["D3 Bb3 F4", 4], ["D3 Bb3 G4", 4], ["D3 G#3 F4", 4], ["D3 A3 E4", 2], ["D3 A3 C#4", 2],
];
const strings: Note[] = stringChords.reduce<{ at: number; notes: Note[] }>(
  (s, [names, beats], i) => ({ at: s.at + beats, notes: [...s.notes, ...chord(names, s.at, beats, 46 + i * 3)] }),
  { at: 0, notes: [] },
).notes;

const ostinato: Note[] = [
  "D2 D2 A2 D2 Eb2 D2 A2 D2", "D2 D2 A2 D2 F2 D2 Eb2 D2",
  "D2 D2 Bb2 D2 A2 D2 Eb2 D2", "D2 D2 A2 D2 F2 D2 Eb2 D2",
  "D2 D2 Bb2 D2 F2 D2 A2 D2", "D2 D2 Bb2 D2 G2 D2 Eb2 D2",
  "D2 D2 G#2 D2 F2 D2 Eb2 D2", "D2 D2 A2 D2 Bb2 A2 G#2 C#2",
].flatMap((line, bar) =>
  line.split(" ").map((p, i) => ({ beat: bar * 4 + i * 0.5, beats: 0.5, pitch: pitch(p), velocity: 66 + (i === 0 || i === 4 ? 18 : 0) + bar * 2 })),
);

const note = (beat: number, name: string, beats: number, velocity: number): Note => ({ beat, beats, pitch: pitch(name), velocity });
const horn: Note[] = [
  note(9, "D4", 1, 66), note(10, "Eb4", 2, 66), note(12, "D4", 3, 70),
  note(25, "F4", 1, 82), note(26, "G#4", 2, 82), note(28, "A4", 2, 86), note(30, "C#4", 2, 86),
];

// percussion pitches select the Csound voice: 36 low drum, 38 rim, 42 tick
const KICK = 36, RIM = 38, TICK = 42;
const hit = (beat: number, p: number, velocity: number): Note => ({ beat, beats: 0.25, pitch: p, velocity });
const pulse: Note[] = [
  ...Array.from({ length: 8 }, (_, bar) => bar * 4).flatMap((start, bar) => [
    hit(start, KICK, 112),
    hit(start + 2.5, KICK, 84),
    ...(bar % 2 ? [hit(start + 3.5, KICK, 70)] : []),
    ...Array.from({ length: 8 }, (_, i) => hit(start + i * 0.5, TICK, i % 2 ? 58 : 40)),
    hit(start + 3, RIM, 74),
  ]),
  hit(31.25, RIM, 60), hit(31.5, RIM, 76), hit(31.75, RIM, 92),
];

// long swells with a semitone clash that tightens into the loop point
const dread: Note[] = [...chord("D3 A3", 0, 16, 60), ...chord("D3 Eb3 A3", 16, 12, 80), ...chord("D3 Eb3 G#3", 28, 4, 100)];

/** Bar 1 announces, bar 2 is the loop's last bar. */
const entry = (opening: Note[], loop: Note[]) => [...opening, ...excerpt(loop, 28, 32, 4)];

const pulseLine: CsoundNoteTrack["line"] = ({ start, pitch, velocity }) => {
  const [instr, duration] = pitch === KICK ? ["Kick", 0.35] : pitch === RIM ? ["Rim", 0.15] : ["Tick", 0.06];
  return `i "${instr}" ${start.toFixed(6)} ${duration} ${(velocity / 127).toFixed(4)}`;
};
const dreadLine: CsoundNoteTrack["line"] = ({ start, duration, pitch, velocity }) =>
  `i "Dread" ${start.toFixed(6)} ${duration.toFixed(6)} ${(velocity / 127).toFixed(4)} ${(440 * 2 ** ((pitch - 69) / 12)).toFixed(4)}`;

const synth = { orchestra: ["library/csound/tension_layers.orc"], params: {} };

export default {
  kind: "composition",
  id: "music.under-the-floor",
  title: "Under the Floor",
  timeline: { type: "beats", bpm: 96, beatsPerBar: 4, entryBars: 2, loopBars: 8, endingBars: 2 },
  tailSeconds: 4,
  seamSeconds: 0.02,
  gainDb: 7.9,
  tracks: [
    { id: "strings", type: "midi", program: 44, channel: 0, gainDb: 1.584,
      notes: { entry: entry(chord("D3 A3 F4", 0, 4, 40), strings), loop: strings, ending: chord("D3 A3 F4", 0, 8, 52) } },
    { id: "ostinato", type: "midi", program: 42, channel: 0, gainDb: 0,
      notes: { entry: entry([], ostinato), loop: ostinato, ending: [note(0, "D2", 1, 80)] } },
    { id: "horn", type: "midi", program: 60, channel: 0, gainDb: -1.938,
      notes: { entry: entry([], horn), loop: horn, ending: [note(0, "D4", 6, 66)] } },
    { id: "pulse", type: "csound-notes", source: synth, seed: 81, line: pulseLine, gainDb: -9.63,
      notes: { entry: entry([], pulse), loop: pulse, ending: [hit(0, KICK, 100)] } },
    { id: "dread", type: "csound-notes", source: synth, seed: 81, line: dreadLine, gainDb: 5.105,
      notes: { entry: entry(chord("D3 A3", 0, 4, 45), dread), loop: dread, ending: chord("D3 A3", 0, 8, 55) } },
  ],
  intensityLevels: [["strings", "dread"], ["ostinato"], ["pulse"], ["horn"]],
  transitions: [
    { name: "loop start", bar: 3 }, { name: "half loop", bar: 7 }, { name: "ending", bar: 11 },
  ],
} satisfies CompositionAsset;

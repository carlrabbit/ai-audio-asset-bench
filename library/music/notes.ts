// Small helpers for writing symbolic scores as data.
import type { Note } from "../../src/types.ts";

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4" is middle C (MIDI 60); "#" and "b" alter. */
export function pitch(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note name: ${name}`);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}

/** One note or chord ("D3 A3 F4") as simultaneous notes. */
export function chord(names: string, beat: number, beats: number, velocity: number): Note[] {
  return names.split(" ").map((n) => ({ beat, beats, pitch: pitch(n), velocity }));
}

/** The notes of [from, to), moved so that `from` lands on `at`. */
export function excerpt(notes: Note[], from: number, to: number, at: number): Note[] {
  return notes.filter((n) => n.beat >= from && n.beat < to).map((n) => ({ ...n, beat: n.beat - from + at }));
}

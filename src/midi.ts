// Minimal Standard MIDI File writer: one program on one channel, fixed tempo.

export type MidiNote = { beat: number; beats: number; pitch: number; velocity: number };

const PPQ = 960;

function varLen(value: number): number[] {
  const out = [value & 0x7f];
  while ((value >>= 7)) out.unshift((value & 0x7f) | 0x80);
  return out;
}

/** `endBeat` keeps the renderer running through the tail after the last note. */
export function midiFile(bpm: number, channel: number, program: number, notes: MidiNote[], endBeat: number): Uint8Array {
  type Event = { tick: number; order: number; data: number[] };
  const tempo = Math.round(60_000_000 / bpm);
  const events: Event[] = [
    { tick: 0, order: 0, data: [0xff, 0x51, 0x03, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] },
    { tick: 0, order: 1, data: [0xc0 | channel, program] },
    { tick: Math.round(endBeat * PPQ), order: 3, data: [0xb0 | channel, 119, 0] },
  ];
  for (const n of notes) {
    events.push({ tick: Math.round(n.beat * PPQ), order: 2, data: [0x90 | channel, n.pitch, n.velocity] });
    events.push({ tick: Math.round((n.beat + n.beats) * PPQ), order: 0, data: [0x80 | channel, n.pitch, 0] });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order || a.data[1]! - b.data[1]!);
  const track: number[] = [];
  let last = 0;
  for (const e of events) {
    track.push(...varLen(e.tick - last), ...e.data);
    last = e.tick;
  }
  track.push(0, 0xff, 0x2f, 0);
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, PPQ >> 8, PPQ & 255, 0x4d, 0x54, 0x72, 0x6b];
  const length = track.length;
  return new Uint8Array([...header, (length >>> 24) & 255, (length >> 16) & 255, (length >> 8) & 255, length & 255, ...track]);
}

// Contextual composition of one-shots: repeated use exposes what single hits hide.
import { type Audio, frames, silence } from "./audio.ts";

export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Events at a cadence with seeded timing and level jitter; never the same clip twice running. */
export function sequence(clips: Audio[], steps: number, interval: number, seed: number): Audio {
  const rate = clips[0]!.rate;
  const rng = random(seed);
  const longest = Math.max(...clips.map(frames));
  const out = silence(rate, clips[0]!.channels.length, Math.round(rate * (steps * interval + 0.3)) + longest);
  let last = -1;
  for (let i = 0; i < steps; i++) {
    const choices = clips.map((_, k) => k).filter((k) => clips.length === 1 || k !== last);
    last = choices[Math.floor(rng() * choices.length)]!;
    const at = Math.round(rate * (0.1 + i * interval + (rng() - 0.5) * Math.min(0.036, interval * 0.2)));
    const level = 10 ** (((rng() - 0.5) * 2.4) / 20) * (i % 2 ? 0.93 : 1);
    clips[last]!.channels.forEach((ch, c) => {
      const target = out.channels[c]!;
      for (let n = 0; n < ch.length; n++) target[at + n]! += ch[n]! * level;
    });
  }
  return out;
}

// Signal observations. They locate possible defects; none of them judges realism or quality,
// and apart from silence and clipping none of them blocks anything.
import { type Audio, frames, gainToDb, peak, rms, slice } from "./audio.ts";

export type Observation = { code: string; message: string };

function firstAbove(a: Audio, threshold: number, fromEnd = false): number {
  const n = frames(a);
  for (let k = 0; k < n; k++) {
    const i = fromEnd ? n - 1 - k : k;
    if (a.channels.some((ch) => Math.abs(ch[i]!) >= threshold)) return i;
  }
  return -1;
}

/** Sample steps far larger than the local high-frequency level. Intended transients also trigger it. */
export function transients(a: Audio, factor = 12): number[] {
  const window = Math.round(a.rate / 100);
  const found = new Set<number>();
  for (const ch of a.channels) {
    const step = new Float64Array(Math.max(0, ch.length - 2));
    for (let i = 0; i < step.length; i++) step[i] = Math.abs(ch[i + 2]! - 2 * ch[i + 1]! + ch[i]!);
    const local: number[] = [];
    for (let s = 0; s + window <= step.length; s += window) {
      local.push(step.slice(s, s + window).sort()[Math.floor(window * 0.95)]!);
    }
    local.forEach((_, b) => {
      const around = local.slice(Math.max(0, b - 2), b + 3).sort((x, y) => x - y);
      const median = around[Math.floor(around.length / 2)]!;
      let j = b * window;
      for (let i = j; i < (b + 1) * window; i++) if (step[i]! > step[j]!) j = i;
      if (step[j]! > factor * Math.max(median, 1e-4) && step[j]! > 0.02) found.add(Math.round((j / a.rate) * 10000) / 10000);
    });
  }
  return [...found].sort((x, y) => x - y);
}

/** Step across the jump end -> start, relative to the 99.5th percentile step inside the loop. */
export function seamStepRatio(a: Audio, start: number, end: number): number {
  let worst = 0;
  for (const ch of a.channels) {
    const steps = new Float64Array(end - start - 1);
    for (let i = start; i < end - 1; i++) steps[i - start] = Math.abs(ch[i + 1]! - ch[i]!);
    const typical = steps.sort()[Math.floor(steps.length * 0.995)]!;
    worst = Math.max(worst, Math.abs(ch[start]! - ch[end - 1]!) / Math.max(typical, 1e-6));
  }
  return Math.round(worst * 1000) / 1000;
}

/** In-place radix-2 FFT; the length is a power of two. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j |= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const c = Math.cos(angle * k), d = Math.sin(angle * k);
        const i = start + k, j = i + size / 2;
        const r = re[j]! * c - im[j]! * d, m = re[j]! * d + im[j]! * c;
        re[j] = re[i]! - r;
        im[j] = im[i]! - m;
        re[i]! += r;
        im[i]! += m;
      }
    }
  }
}

/** Power spectrum of [from, to), averaged over half-overlapping Hann windows, on the channel mean. */
function power(a: Audio, from: number, to: number, size = 4096): Float64Array {
  const out = new Float64Array(size / 2);
  for (let at = from; at < to; at += size / 2) {
    const re = new Float64Array(size), im = new Float64Array(size);
    const length = Math.min(size, to - at);
    for (let i = 0; i < length; i++) {
      let x = 0;
      for (const ch of a.channels) x += ch[at + i]!;
      re[i] = (x / a.channels.length) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (length - 1 || 1)));
    }
    fft(re, im);
    for (let k = 0; k < out.length; k++) out[k]! += re[k]! ** 2 + im[k]! ** 2;
  }
  return out;
}

const BANDS = [["below200", 0, 200], ["200to2k", 200, 2000], ["2kto8k", 2000, 8000], ["above8k", 8000, Infinity]] as const;

export function spectrum(a: Audio) {
  const p = power(a, 0, frames(a));
  const hz = a.rate / (p.length * 2);
  let total = 0, weighted = 0, logs = 0, count = 0, linear = 0;
  p.forEach((v, k) => {
    total += v;
    weighted += v * k * hz;
    if (k * hz >= 80 && k * hz < 6000) {
      logs += Math.log(v + 1e-20);
      linear += v;
      count++;
    }
  });
  const dominant = (from: number, to: number) => {
    const q = power(a, from, to, 4096);
    return Math.round(q.indexOf(q.reduce((m, v) => Math.max(m, v), 0)) * hz);
  };
  const quarter = Math.floor(frames(a) / 4);
  return {
    centroidHz: Math.round(weighted / (total || 1)),
    /** 1 is noise-like, towards 0 a few strong partials (ringing, tonal). */
    flatness: Math.round((Math.exp(logs / count) / (linear / count || 1)) * 1000) / 1000,
    bandEnergy: Object.fromEntries(BANDS.map(([name, lo, hi]) => [
      name, Math.round((p.reduce((s, v, k) => (k * hz >= lo && k * hz < hi ? s + v : s), 0) / (total || 1)) * 1000) / 1000,
    ])),
    /** Strongest frequency in each quarter of the file: shows pitch movement. */
    dominantHzByQuarter: [0, 1, 2, 3].map((i) => dominant(i * quarter, (i + 1) * quarter)),
  };
}

/** Milliseconds from the loudest 5 ms until the level stays `drop` dB below it. */
export function decayMs(a: Audio, drop: number): number {
  const w = Math.round(a.rate / 200);
  const env: number[] = [];
  for (let at = 0; at < frames(a); at += w) env.push(rms(slice(a, at, at + w)));
  const top = env.indexOf(Math.max(...env));
  let last = top;
  env.forEach((v, i) => { if (v >= env[top]! * 10 ** (-drop / 20)) last = Math.max(last, i); });
  return (last - top + 1) * 5;
}

export function measure(a: Audio, loop?: { start: number; end: number }) {
  const top = peak(a);
  const threshold = Math.max(top * 0.001, 1e-5);
  const lead = firstAbove(a, threshold);
  const tail = Math.max(1, Math.round(a.rate / 100));
  return {
    frames: frames(a),
    seconds: Math.round((frames(a) / a.rate) * 10000) / 10000,
    channels: a.channels.length,
    peakDbfs: gainToDb(top),
    rmsDbfs: gainToDb(rms(a)),
    dcOffset: a.channels.map((ch) => Math.round((ch.reduce((s, x) => s + x, 0) / ch.length) * 1e6) / 1e6),
    leadingSilenceSeconds: lead < 0 ? null : Math.round((lead / a.rate) * 10000) / 10000,
    endLevelDb: gainToDb(rms(slice(a, frames(a) - tail, frames(a))) / (top || 1)),
    ...(loop ? { seamStepRatio: seamStepRatio(a, loop.start, loop.end) } : {}),
  };
}

export function observe(a: Audio, kind: "one-shot" | "loop" | "composition", loop?: { start: number; end: number }): Observation[] {
  const m = measure(a, loop);
  const out: Observation[] = [];
  const add = (code: string, message: string) => out.push({ code, message });
  if (m.peakDbfs > -0.1) add("near-full-scale", `peak ${m.peakDbfs} dBFS`);
  if (m.dcOffset.some((d) => Math.abs(d) > 0.01)) add("dc-offset", `DC offset ${m.dcOffset.join(", ")}`);
  if (kind === "one-shot") {
    if ((m.leadingSilenceSeconds ?? 0) > 0.05) add("leading-silence", `${m.leadingSilenceSeconds} s before the sound starts`);
    if (m.endLevelDb > -30) add("tail", `still ${m.endLevelDb} dB relative to peak in the last 10 ms; the tail may be cut`);
  }
  if (loop && m.seamStepRatio! > 3) add("seam-step", `jump at the loop point is ${m.seamStepRatio}x a typical sample step; listen to the seam`);
  return out;
}

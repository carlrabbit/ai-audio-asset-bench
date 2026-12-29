// Sample buffers, WAV files and the few signal operations production needs.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { BenchError } from "./env.ts";

/** Planar audio. All channels have the same length. */
export type Audio = { rate: number; channels: Float64Array[] };

export const frames = (a: Audio) => a.channels[0]!.length;
export const dbToGain = (db: number) => 10 ** (db / 20);
export const gainToDb = (g: number) => Math.round(20 * Math.log10(Math.max(g, 1e-12)) * 100) / 100;

export function silence(rate: number, channels: number, length: number): Audio {
  return { rate, channels: Array.from({ length: channels }, () => new Float64Array(length)) };
}

/** Copy of [start, end); parts outside the source are silent. */
export function slice(a: Audio, start: number, end: number): Audio {
  const out = silence(a.rate, a.channels.length, end - start);
  a.channels.forEach((source, c) => {
    const from = Math.max(0, start);
    const to = Math.min(source.length, end);
    if (to > from) out.channels[c]!.set(source.subarray(from, to), from - start);
  });
  return out;
}

export function concat(parts: Audio[]): Audio {
  const out = silence(parts[0]!.rate, parts[0]!.channels.length, parts.reduce((n, p) => n + frames(p), 0));
  let at = 0;
  for (const part of parts) {
    part.channels.forEach((ch, c) => out.channels[c]!.set(ch, at));
    at += frames(part);
  }
  return out;
}

export function gain(a: Audio, factor: number): Audio {
  return { rate: a.rate, channels: a.channels.map((ch) => ch.map((x) => x * factor)) };
}

export function peak(a: Audio): number {
  let top = 0;
  for (const ch of a.channels) for (const x of ch) if (Math.abs(x) > top) top = Math.abs(x);
  return top;
}

export function rms(a: Audio): number {
  let sum = 0;
  for (const ch of a.channels) for (const x of ch) sum += x * x;
  return Math.sqrt(sum / (frames(a) * a.channels.length || 1));
}

export function fadeOut(a: Audio, length: number): void {
  const n = Math.min(length, frames(a));
  for (const ch of a.channels) {
    for (let i = 0; i < n; i++) ch[ch.length - n + i]! *= n === 1 ? 0 : 1 - i / (n - 1);
  }
}

/** End a one-shot where it last exceeds floorDb below its own peak, keeping 10 ms, then fade. */
export function trimTail(a: Audio, floorDb: number, fadeSeconds: number): Audio {
  const threshold = peak(a) * dbToGain(floorDb);
  let last = 0;
  for (const ch of a.channels) {
    for (let i = ch.length - 1; i > last; i--) {
      if (Math.abs(ch[i]!) >= threshold) {
        last = i;
        break;
      }
    }
  }
  const out = slice(a, 0, Math.min(frames(a), last + Math.round(a.rate / 100) + 1));
  fadeOut(out, Math.round(a.rate * fadeSeconds));
  return out;
}

/**
 * Blend the last `length` frames before `end` into `lead`, the audio that preceded the loop start.
 * Afterwards the jump from end back to the loop start is as continuous as the original material.
 */
export function blendSeam(a: Audio, end: number, lead: Audio, law: "linear" | "power"): void {
  const n = frames(lead);
  a.channels.forEach((ch, c) => {
    const source = lead.channels[c]!;
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / n;
      const up = law === "power" ? Math.sin((t * Math.PI) / 2) : t;
      const down = law === "power" ? Math.cos((t * Math.PI) / 2) : 1 - t;
      const j = end - n + i;
      ch[j] = ch[j]! * down + source[i]! * up;
    }
  });
}

/** Blend from `from`, material that continues what was just played, into the audio starting at `start`. */
export function blendLead(a: Audio, start: number, from: Audio, law: "linear" | "power"): void {
  const n = Math.min(frames(from), frames(a) - start);
  a.channels.forEach((ch, c) => {
    const source = from.channels[c]!;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const up = law === "power" ? Math.sin((t * Math.PI) / 2) : t;
      const down = law === "power" ? Math.cos((t * Math.PI) / 2) : 1 - t;
      ch[start + i] = source[i]! * down + ch[start + i]! * up;
    }
  });
}

export function toChannels(a: Audio, channels: number): Audio {
  if (a.channels.length === channels) return a;
  if (channels === 1) {
    const [l, r] = a.channels as [Float64Array, Float64Array];
    return { rate: a.rate, channels: [l.map((x, i) => (x + r[i]!) / 2)] };
  }
  return { rate: a.rate, channels: [a.channels[0]!.slice(), a.channels[0]!.slice()] };
}

// --- resampling ------------------------------------------------------------------------------

function besselI0(x: number): number {
  let sum = 1;
  let term = 1;
  for (let k = 1; k < 32; k++) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
  }
  return sum;
}

/**
 * Windowed-sinc resampler. `length` output frames; output frame j reads input time j * step.
 * With `circular`, the input wraps around, so a loop stays exactly periodic.
 */
export function resample(a: Audio, rate: number, length: number, circular = false): Audio {
  if (rate === a.rate && length === frames(a)) return a;
  const n = frames(a);
  const step = circular ? n / length : a.rate / rate;
  const cutoff = Math.min(1, rate / a.rate) * 0.95;
  const half = Math.ceil(32 / cutoff);
  const beta = 9;
  const tableSize = 512;
  const table = new Float64Array(half * tableSize + 2);
  for (let i = 0; i < table.length; i++) {
    const x = i / tableSize;
    if (x >= half) continue;
    const s = x === 0 ? cutoff : Math.sin(Math.PI * cutoff * x) / (Math.PI * x);
    table[i] = (s * besselI0(beta * Math.sqrt(1 - (x / half) ** 2))) / besselI0(beta);
  }
  const out = silence(rate, a.channels.length, length);
  a.channels.forEach((source, c) => {
    const target = out.channels[c]!;
    for (let j = 0; j < length; j++) {
      const t = j * step;
      const first = Math.floor(t) - half + 1;
      let sum = 0;
      for (let k = first; k < first + 2 * half; k++) {
        const value = circular ? source[((k % n) + n) % n]! : k >= 0 && k < n ? source[k]! : 0;
        if (value === 0) continue;
        const p = Math.abs(t - k) * tableSize;
        const i = Math.floor(p);
        if (i + 1 >= table.length) continue;
        sum += value * (table[i]! + (table[i + 1]! - table[i]!) * (p - i));
      }
      target[j] = sum;
    }
  });
  return out;
}

// --- WAV -------------------------------------------------------------------------------------

export type SampleFormat = "pcm16" | "pcm24" | "float32";

export function encodeWav(a: Audio, format: SampleFormat): Uint8Array {
  const bytes = format === "pcm16" ? 2 : format === "pcm24" ? 3 : 4;
  const n = frames(a);
  const count = a.channels.length;
  const data = n * count * bytes;
  const buffer = Buffer.alloc(44 + data + (data & 1));
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(format === "float32" ? 3 : 1, 20);
  buffer.writeUInt16LE(count, 22);
  buffer.writeUInt32LE(a.rate, 24);
  buffer.writeUInt32LE(a.rate * count * bytes, 28);
  buffer.writeUInt16LE(count * bytes, 32);
  buffer.writeUInt16LE(bytes * 8, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(data, 40);
  const scale = format === "pcm16" ? 32768 : 8388608;
  let at = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < count; c++) {
      const x = a.channels[c]![i]!;
      if (format === "float32") buffer.writeFloatLE(x, at);
      else {
        const v = Math.max(-scale, Math.min(scale - 1, Math.round(x * scale)));
        buffer.writeIntLE(v, at, bytes);
      }
      at += bytes;
    }
  }
  return buffer;
}

export function writeWav(path: string, a: Audio, format: SampleFormat): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodeWav(a, format));
}

export function readWav(path: string): Audio {
  const b = readFileSync(path);
  if (b.length < 44 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") {
    throw new BenchError(`not a WAV file: ${path}`, 1);
  }
  let at = 12;
  let format = 0, count = 0, rate = 0, bits = 0;
  while (at + 8 <= b.length) {
    const id = b.toString("latin1", at, at + 4);
    const size = b.readUInt32LE(at + 4);
    const body = at + 8;
    if (id === "fmt ") {
      format = b.readUInt16LE(body);
      count = b.readUInt16LE(body + 2);
      rate = b.readUInt32LE(body + 4);
      bits = b.readUInt16LE(body + 14);
      if (format === 0xfffe) format = b.readUInt16LE(body + 24);
    } else if (id === "data") {
      const bytes = bits / 8;
      if (!count || !((format === 1 && (bytes === 2 || bytes === 3)) || (format === 3 && bytes === 4))) {
        throw new BenchError(`unsupported WAV encoding in ${path}`, 1);
      }
      if (body + size > b.length) throw new BenchError(`truncated WAV file: ${path}`, 1);
      const n = Math.floor(size / (bytes * count));
      const out = silence(rate, count, n);
      let p = body;
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < count; c++) {
          out.channels[c]![i] = format === 3 ? b.readFloatLE(p) : b.readIntLE(p, bytes) / (bytes === 2 ? 32768 : 8388608);
          p += bytes;
        }
      }
      return out;
    }
    at = body + size + (size & 1);
  }
  throw new BenchError(`WAV file has no data: ${path}`, 1);
}

export function fromInterleavedF32(buffer: Uint8Array, rate: number, count: number): Audio {
  const view = new Float32Array(buffer.buffer, buffer.byteOffset, Math.floor(buffer.byteLength / 4));
  const out = silence(rate, count, Math.floor(view.length / count));
  for (let i = 0; i < frames(out); i++) for (let c = 0; c < count; c++) out.channels[c]![i] = view[i * count + c]!;
  return out;
}

/** Digest of the decoded samples at PCM24 precision; independent of container details. */
export function pcmHash(a: Audio): string {
  return new Bun.CryptoHasher("sha256").update(encodeWav(a, "pcm24").subarray(44)).digest("hex");
}

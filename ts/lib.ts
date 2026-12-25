// Research prototype for AC-12: orchestration and analysis in Bun/TypeScript. Not a framework.
import { Midi } from "@tonejs/midi";
import FFT from "fft.js";
import { WaveFile } from "wavefile";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export const REPO = resolve(import.meta.dir, "..");
export const TOOLS = join(REPO, ".tools");

export function find(tool: string, name: string): string {
  const hits: string[] = [];
  const walk = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name === name) hits.push(path);
    }
  };
  walk(join(TOOLS, tool));
  if (hits.length !== 1) throw new Error(`expected one ${name}, found ${hits.length}`);
  return hits[0];
}

export const CSOUND = find("csound", "csound.exe");
export const FLUIDSYNTH = find("fluidsynth", "fluidsynth.exe");
export const FFMPEG = find("ffmpeg", "ffmpeg.exe");
export const SOUNDFONT = find("soundfont", "MuseScore_General.sf2");

export async function run(cmd: string[], options: { env?: Record<string, string>; timeoutMs?: number } = {}) {
  const started = performance.now();
  const child = Bun.spawn(cmd, {
    env: { ...process.env, ...options.env },
    stdout: "pipe",
    stderr: "pipe",
    windowsHide: true,
    timeout: options.timeoutMs ?? 180_000,
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { exitCode, signal: child.signalCode, stdout, stderr, seconds: (performance.now() - started) / 1000 };
}

/** Same flags as experiments/lib.py render_csound. */
export const csoundCommand = (csd: string, out: string, macros: Record<string, string | number>) => [
  CSOUND, "-d", "-m0", "-W", "-f", "-+rtaudio=null", "-+rtmidi=null", "--sample-accurate", "-o", out,
  ...Object.entries(macros).map(([k, v]) => `--omacro:${k}=${v}`),
  ...Object.entries(macros).map(([k, v]) => `--smacro:${k}=${v}`),
  csd,
];

/** Same flags as experiments/lib.py render_fluidsynth. */
export const fluidCommand = (midi: string, out: string) => [
  FLUIDSYNTH, "-ni", "-q", "-f", "NUL", "-r", "48000", "-g", "0.5", "-C", "0",
  "-o", "synth.reverb.room-size=0.55", "-o", "synth.reverb.level=0.6",
  "-T", "wav", "-O", "float", "-F", out, SOUNDFONT, midi,
];

export const csoundEnv = { OPCODE6DIR64: dirname(CSOUND) };

/** Read PCM24 or float32 WAV with wavefile into one Float64Array per channel, scaled to full scale 1. */
export async function readWav(path: string) {
  const wav = new WaveFile(new Uint8Array(await Bun.file(path).arrayBuffer()));
  const fmt = wav.fmt as { numChannels: number; sampleRate: number; bitsPerSample: number };
  const scale = wav.bitDepth === "32f" || wav.bitDepth === "64" ? 1 : 2 ** (fmt.bitsPerSample - 1);
  const raw = wav.getSamples(false, Float64Array) as unknown as Float64Array[] | Float64Array;
  const channels = fmt.numChannels === 1 ? [raw as Float64Array] : (raw as Float64Array[]);
  return {
    rate: fmt.sampleRate,
    bitDepth: wav.bitDepth,
    channels: channels.map((c) => (scale === 1 ? c : c.map((v) => v / scale))),
  };
}

/** About twenty lines instead of a library, for the two formats this bench uses (PCM24 and float32). */
export async function readWavTyped(path: string) {
  const bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
  const view = new DataView(bytes.buffer);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error(`${path}: not a RIFF/WAVE file`);
  let format = 0, count = 0, rate = 0, bits = 0;
  for (let at = 12; at + 8 <= bytes.length; at += 8 + view.getUint32(at + 4, true) + (view.getUint32(at + 4, true) & 1)) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === "fmt ") {
      [format, count, rate, bits] = [view.getUint16(at + 8, true), view.getUint16(at + 10, true),
        view.getUint32(at + 12, true), view.getUint16(at + 22, true)];
      if (format === 0xfffe) format = view.getUint16(at + 32, true);
    } else if (tag(at) === "data") {
      if (at + 8 + size > bytes.length) throw new Error(`${path}: truncated data chunk`);
      const isFloat = format === 3 && bits === 32;
      if (!isFloat && !(format === 1 && bits === 24)) throw new Error(`${path}: unsupported format`);
      const step = bits / 8;
      const frames = size / step / count;
      const channels = Array.from({ length: count }, () => new Float64Array(frames));
      for (let i = 0, p = at + 8; i < frames; i++) {
        for (let c = 0; c < count; c++, p += step) {
          channels[c][i] = isFloat ? view.getFloat32(p, true)
            : ((bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16)) << 8 >> 8) / 8388608;
        }
      }
      return { rate, channels };
    }
  }
  throw new Error(`${path}: no data chunk`);
}

export async function writeWav24(path: string, channels: Float64Array[], rate = 48000) {
  const wav = new WaveFile();
  const ints = channels.map((c) => Array.from(c, (v) => Math.max(-8388608, Math.min(8388607, Math.round(v * 8388608)))));
  wav.fromScratch(channels.length, rate, "24", ints);
  await Bun.write(path, wav.toBuffer());
}

export function spectralPeakHz(channel: Float64Array, rate: number, size = 65536): number {
  const fft = new FFT(size);
  const input = new Array<number>(size).fill(0);
  for (let i = 0; i < Math.min(size, channel.length); i++) {
    input[i] = channel[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
  }
  const out = fft.createComplexArray();
  fft.realTransform(out, input);
  const mag = (k: number) => Math.hypot(out[2 * k], out[2 * k + 1]);
  let best = 1;
  for (let k = 2; k < size / 2; k++) if (mag(k) > mag(best)) best = k;
  const [a, b, c] = [best - 1, best, best + 1].map((k) => Math.log(mag(k) + 1e-30));
  return ((best + (0.5 * (a - c)) / (a - 2 * b + c)) * rate) / size;
}

export async function describe(path: string, reader: "wavefile" | "typed" = "wavefile") {
  const { rate, channels } = await (reader === "typed" ? readWavTyped(path) : readWav(path));
  const peak = channels.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
  const rms = channels.map((c) => Math.sqrt(c.reduce((s, v) => s + v * v, 0) / c.length));
  return { frames: channels[0].length, channels: channels.length, rate, peak, rms,
    spectral_peak_hz: spectralPeakHz(channels[0], rate) };
}

/** Notes as [track-independent] sorted tuples: tick, duration, pitch, velocity 0..127, channel 0-based. */
export async function midiSummary(path: string) {
  const midi = new Midi(await Bun.file(path).arrayBuffer());
  const notes = midi.tracks.flatMap((t) =>
    t.notes.map((n) => [n.ticks, n.durationTicks, n.midi, Math.round(n.velocity * 127), t.channel]));
  notes.sort((a, b) => a[0] - b[0] || a[4] - b[4] || a[2] - b[2]);
  return {
    ppq: midi.header.ppq,
    tempos_bpm: midi.header.tempos.map((t) => Math.round(t.bpm * 1000) / 1000),
    programs: midi.tracks.filter((t) => t.notes.length).map((t) => [t.channel, t.instrument.number]),
    time_signatures: midi.header.timeSignatures.map((t) => t.timeSignature),
    key_signatures: midi.header.keySignatures.length,
    notes,
  };
}

/** Header and size agree and the data chunk is complete. */
export function wavIntact(path: string): boolean {
  if (!existsSync(path) || statSync(path).size < 44) return false;
  const wav = new WaveFile(new Uint8Array(require("node:fs").readFileSync(path)));
  return (wav.chunkSize as number) + 8 === statSync(path).size;
}

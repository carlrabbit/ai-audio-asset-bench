// AC-12 comparison driver. Run after experiments/build.py:  bun ts/compare.ts
import { Midi } from "@tonejs/midi";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  CSOUND, FFMPEG, FLUIDSYNTH, REPO, csoundCommand, csoundEnv, describe, fluidCommand, midiSummary,
  readWav, run, wavIntact, writeWav24,
} from "./lib";

const PY = join(REPO, ".tools", "venv", "Scripts", "python.exe");
const PYREF = join(REPO, "ts", "pyref.py");
const work = join(REPO, "build", "ts");
rmSync(work, { recursive: true, force: true });
const spaced = join(work, "path with spaces (and parentheses)");
mkdirSync(spaced, { recursive: true });

async function py(...args: string[]) {
  const r = await run([PY, PYREF, ...args]);
  if (r.exitCode !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

async function pcmHash(path: string) {
  const { channels } = await readWav(path);
  const hasher = new Bun.CryptoHasher("sha256");
  for (const c of channels) hasher.update(new Uint8Array(Float32Array.from(c).buffer));
  return hasher.digest("hex");
}

const maxDelta = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function agreement(ts: any, ref: any) {
  return { frames_equal: ts.frames === ref.frames, channels_equal: ts.channels === ref.channels,
    max_peak_delta: maxDelta(ts.peak, ref.peak), max_rms_delta: maxDelta(ts.rms, ref.rms),
    spectral_peak_hz: [ts.spectral_peak_hz, ref.spectral_peak_hz],
    spectral_peak_delta_hz: Math.abs(ts.spectral_peak_hz - ref.spectral_peak_hz) };
}

// 1. the representative job through both, into a path with spaces
const tsOut = join(spaced, "ts");
const tsRun = await run([process.execPath, join(REPO, "ts", "task.ts"), tsOut]);
if (tsRun.exitCode !== 0) throw new Error(tsRun.stderr);
const tsResult = JSON.parse(tsRun.stdout);
const pyOut = join(spaced, "py");
const pyResult = await py("task", pyOut);

const renders: Record<string, unknown> = {};
for (const name of ["glass", "calm"]) {
  renders[name] = {
    pcm_identical_ts_vs_python: (await pcmHash(join(tsOut, `${name}.wav`))) === (await pcmHash(join(pyOut, `${name}.wav`))),
    output_intact: wavIntact(join(tsOut, `${name}.wav`)),
    analysis: agreement(tsResult[name], pyResult[name]),
  };
}
(renders.glass as any).pcm_identical_to_main_build =
  (await pcmHash(join(tsOut, "glass.wav"))) === (await pcmHash(join(REPO, "build", "m0001", "raw", "glass_csound.wav")));

// 2. MIDI: parse equality on both compositions, then a write round trip rendered again
const midiDir = join(REPO, "build", "m0001", "midi");
const midi: Record<string, unknown> = {};
for (const name of ["calm_full", "tension_full"]) {
  const source = join(midiDir, `${name}.mid`);
  const ts = await midiSummary(source);
  const ref = (await py("midi", source))[source];
  const rewritten = join(spaced, `${name}.roundtrip.mid`);
  await Bun.write(rewritten, new Midi(await Bun.file(source).arrayBuffer()).toArray());
  const again = await midiSummary(rewritten);
  const a = join(spaced, `${name}.original.wav`);
  const b = join(spaced, `${name}.roundtrip.wav`);
  await run(fluidCommand(source, a));
  await run(fluidCommand(rewritten, b));
  midi[name] = {
    notes: ts.notes.length,
    channels: [...new Set(ts.notes.map((n) => n[4]))],
    parse_equal_to_python: Object.fromEntries(Object.keys(ref).map((k) => [k, same((ts as any)[k], ref[k])])),
    roundtrip_equal: Object.fromEntries(Object.keys(ts).map((k) => [k, same((ts as any)[k], (again as any)[k])])),
    roundtrip_bytes_identical: same([...readFileSync(source)], [...readFileSync(rewritten)]),
    roundtrip_render_pcm_identical: (await pcmHash(a)) === (await pcmHash(b)),
  };
}

// 3. WAV and FFT against known signals, in both directions
await py("fixtures", spaced);
const t = Float64Array.from({ length: 96000 }, (_, i) => i / 48000);
const sine = t.map((s) => 0.5 * Math.sin(2 * Math.PI * 997 * s));
const hot = sine.map((v) => Math.max(-1, Math.min(1 - 2 ** -23, 3 * v)));
const fixtures: Record<string, Float64Array[]> = {
  sine: [sine, sine], opposite: [sine, sine.map((v) => -v)], clip_left: [hot, sine],
};
const synthetic: Record<string, unknown> = {};
for (const [name, channels] of Object.entries(fixtures)) {
  const tsFile = join(spaced, `ts_${name}.wav`);
  await writeWav24(tsFile, channels);
  const pyFile = join(spaced, `py_${name}.wav`);
  const viaTs = await describe(pyFile);
  const viaPy = (await py("describe", tsFile))[tsFile];
  synthetic[name] = {
    ts_reads_python: viaTs, python_reads_ts: agreement(viaTs, viaPy),
    pcm_identical: (await pcmHash(tsFile)) === (await pcmHash(pyFile)),
    sine_peak_error_hz: name === "clip_left" ? null : Math.abs(viaTs.spectral_peak_hz - 997),
  };
}

// 4. failures: exit status, captured streams, leftovers, timeout
const broken = join(spaced, "broken.csd");
await Bun.write(broken, "<CsoundSynthesizer>\n<CsInstruments>\ninstr 1\n  this is not csound\nendin\n</CsInstruments>\n<CsScore>\ni 1 0 1\n</CsScore>\n</CsoundSynthesizer>\n");
const missingSample = join(spaced, "missing_sample.csd");
await Bun.write(missingSample, "<CsoundSynthesizer>\n<CsInstruments>\nsr=48000\nksmps=16\nnchnls=1\n0dbfs=1\ninstr 1\n  a1 diskin2 \"no such file.wav\", 1\n  out a1\nendin\n</CsInstruments>\n<CsScore>\ni 1 0 1\n</CsScore>\n</CsoundSynthesizer>\n");

async function failure(label: string, cmd: string[], output?: string, options: Parameters<typeof run>[1] = {}) {
  const r = await run(cmd, options);
  return [label, { exit_code: r.exitCode, signal: r.signal, stderr_bytes: r.stderr.length,
    stdout_bytes: r.stdout.length,
    last_message: (r.stderr || r.stdout).trim().split(/\r?\n/).filter(Boolean).slice(-4),
    output_file_left_behind: output ? existsSync(output) : null, seconds: Math.round(r.seconds * 100) / 100 }];
}

const f = (name: string) => join(spaced, name);
const failures = Object.fromEntries([
  await failure("csound_syntax_error", csoundCommand(broken, f("broken.wav"), {}), f("broken.wav"), { env: csoundEnv }),
  await failure("csound_missing_sample", csoundCommand(missingSample, f("missing.wav"), {}), f("missing.wav"), { env: csoundEnv }),
  await failure("fluidsynth_missing_midi", fluidCommand(f("absent.mid"), f("absent.wav")), f("absent.wav")),
  await failure("fluidsynth_missing_soundfont", fluidCommand(join(midiDir, "tension_full.mid"), f("nofont.wav"))
    .map((a) => (a.endsWith(".sf2") ? f("absent.sf2") : a)), f("nofont.wav")),
  await failure("ffmpeg_missing_input", [FFMPEG, "-hide_banner", "-i", f("absent.wav"), "-f", "null", "-"]),
  await failure("timeout_kill", [FFMPEG, "-hide_banner", "-re", "-f", "lavfi", "-i", "anullsrc", "-f", "null", "-"], undefined, { timeoutMs: 1500 }),
]);

const unicodePaths: Record<string, unknown> = {};
for (const [label, folder] of [["inside_ansi_codepage", "ü folder"], ["outside_ansi_codepage", "☂ folder"]]) {
  const dir = join(work, folder);
  mkdirSync(dir, { recursive: true });
  const results: Record<string, unknown> = {};
  for (const [tool, cmd, out] of [
    ["csound", csoundCommand(join(REPO, "experiments", "03_glass", "glass.csd"), join(dir, "c.wav"), { SEED: 31 }), join(dir, "c.wav")],
    ["fluidsynth", fluidCommand(join(midiDir, "tension_full.mid"), join(dir, "f.wav")), join(dir, "f.wav")],
    ["ffmpeg", [FFMPEG, "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=d=0.1", join(dir, "m.wav")], join(dir, "m.wav")],
  ] as [string, string[], string][]) {
    const r = await run(cmd, { env: csoundEnv });
    results[tool] = { exit_code: r.exitCode, written: existsSync(out) };
  }
  unicodePaths[label] = results;
}

// 5. comparable runtime: the same job as a fresh process, five times each, alternating
const timings: Record<string, number[]> = { bun_wavefile: [], bun_typed_reader: [], python: [] };
for (let i = 0; i < 5; i++) {
  const bunTask = [process.execPath, join(REPO, "ts", "task.ts"), join(work, "bench-ts")];
  timings.bun_wavefile.push((await run(bunTask)).seconds);
  timings.bun_typed_reader.push((await run([...bunTask, "typed"])).seconds);
  timings.python.push((await run([PY, PYREF, "task", join(work, "bench-py")])).seconds);
}
const median = (v: number[]) => Math.round([...v].sort((a, b) => a - b)[2] * 1000) / 1000;

// 6. dependency weight of what each side needs for these operations
function folderBytes(path: string): number {
  return readdirSync(path, { withFileTypes: true }).reduce((sum, e) => {
    const p = join(path, e.name);
    return sum + (e.isDirectory() ? folderBytes(p) : statSync(p).size);
  }, 0);
}
const modules = join(REPO, "ts", "node_modules");
const packages = readdirSync(modules).flatMap((d) =>
  d.startsWith("@") ? readdirSync(join(modules, d)).map((n) => `${d}/${n}`) : d.startsWith(".") ? [] : [d]);
const dependencies = {
  typescript: Object.fromEntries(packages.map((p) => {
    const pkg = JSON.parse(readFileSync(join(modules, p, "package.json"), "utf8"));
    return [p, { version: pkg.version, license: pkg.license, bytes: folderBytes(join(modules, p)),
      license_file: readdirSync(join(modules, p)).find((n) => /^licen[cs]e/i.test(n)) ?? null }];
  })),
  python_site_packages_used_by_twin_bytes: Object.fromEntries(
    ["numpy", "soundfile.py", "_soundfile_data", "music21"].map((n) => {
      const p = join(REPO, ".tools", "venv", "Lib", "site-packages", n);
      return [n, statSync(p).isDirectory() ? folderBytes(p) : statSync(p).size];
    })),
  bun_executable_bytes: statSync(process.execPath).size,
};

const report = {
  bun: Bun.version, csound: CSOUND.split(".tools")[1], fluidsynth: FLUIDSYNTH.split(".tools")[1],
  renders, midi, synthetic, failures, unicode_paths: unicodePaths,
  runtime_seconds_five_runs: timings, runtime_median_seconds: Object.fromEntries(Object.entries(timings).map(([k, v]) => [k, median(v)])),
  typed_reader_matches_python: Object.fromEntries(await Promise.all(["glass", "calm"].map(async (n) =>
    [n, agreement(await describe(join(tsOut, `${n}.wav`), "typed"), (pyResult as any)[n])]))),
  dependencies,
};
const text = JSON.stringify(report, null, 1).replaceAll(REPO.replaceAll("\\", "\\\\"), "<repo>");
await Bun.write(join(REPO, "evidence", "m0001", "ts_comparison.json"), text + "\n");
console.log(text);

// Finite and repeating synchronized compositions, musical and not, through real rendering,
// encoding and decoding. Also the levels a consumer actually decodes.
import { beforeAll, describe, expect, test } from "bun:test";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readWav, writeWav } from "../src/audio.ts";
import { bench, fileHash, inventory, manifestOf, ok, sandbox, toneSandbox } from "./helpers.ts";

const RATE = 48000;
const find = (dir: string, id: string) => manifestOf(dir).assets.find((a: any) => a.id === id);

describe("representative compositions", () => {
  let dist: string;
  beforeAll(() => {
    const root = sandbox("compositions");
    dist = join(root, "dist", "lossless");
    ok(root, ["produce", "music.arrival-cue", "amb.vent-fan", "--out", join(root, "dist", "default")]);
    cpSync(join(root, "profiles", "lossless.json"), join(root, "profiles", "wav48.json"));
    const profile = JSON.parse(readFileSync(join(root, "profiles", "wav48.json"), "utf8"));
    writeFileSync(join(root, "profiles", "wav48.json"), JSON.stringify({ ...profile, id: "wav48", sampleRate: RATE }));
    ok(root, ["produce", "music.arrival-cue", "amb.vent-fan", "--profile", "wav48", "--out", dist]);
    expect(ok(root, ["validate", join(root, "dist", "default")]).errors).toEqual([]);
    expect(ok(root, ["validate", dist]).errors).toEqual([]);
  });

  const audio = (asset: any, track: string) => readWav(join(dist, asset.tracks.find((t: any) => t.id === track).file.path));
  const level = (ch: Float64Array, from: number, to: number) => Math.sqrt(ch.slice(from, to).reduce((s, x) => s + x * x, 0) / (to - from));

  test("a finite composition has its own length and no loop", () => {
    const cue = find(dist, "music.arrival-cue");
    expect(cue.playback.form).toBe("linear");
    expect(cue.playback.loop).toBeUndefined();
    expect(cue.playback.sections).toBeUndefined();
    const length = Math.round((8 * (60 / 84) + 3) * RATE);
    for (const t of cue.tracks) expect(t.file.frames).toBe(length);
    const drum = audio(cue, "drum").channels[0]!;
    expect(drum.length).toBe(length);
    // played once: the second hit is on bar 2 and nothing repeats into the tail
    const bar = Math.round(4 * (60 / 84) * RATE);
    expect(level(drum, bar, bar + 4800)).toBeGreaterThan(20 * level(drum, bar - 4800, bar));
    expect(level(drum, length - RATE, length)).toBeLessThan(0.001);
  });

  test("a seconds timeline carries entry, loop and ending", () => {
    const fan = find(dist, "amb.vent-fan");
    expect(fan.playback.form).toBe("repeating");
    expect(fan.playback.timeline).toBeUndefined();
    expect(fan.playback.loop).toEqual({ start: 4 * RATE, end: 10 * RATE });
    expect(fan.playback.sections).toEqual({
      entry: { start: 0, end: 4 * RATE },
      loop: { start: 4 * RATE, end: 10 * RATE },
      ending: { start: 10 * RATE, end: 14.5 * RATE },
    });
    for (const id of ["motor", "air"]) {
      const ch = audio(fan, id).channels[0]!;
      expect(ch.length).toBe(14.5 * RATE);
      const running = level(ch, 5 * RATE, 9 * RATE);
      expect(level(ch, 0, RATE / 10)).toBeLessThan(running / 5); // spins up
      expect(level(ch, ch.length - RATE / 2, ch.length)).toBeLessThan(running / 20); // and down
    }
    // the motor is deterministic, so both exits from the loop end must be as smooth as its own waveform
    const motor = audio(fan, "motor").channels[0]!;
    let typical = 0;
    for (let i = 5 * RATE; i < 6 * RATE; i++) typical = Math.max(typical, Math.abs(motor[i + 1]! - motor[i]!));
    const end = 10 * RATE;
    expect(Math.abs(motor[4 * RATE]! - motor[end - 1]!)).toBeLessThan(typical * 1.5); // repeat
    expect(Math.abs(motor[end]! - motor[end - 1]!)).toBeLessThan(typical * 1.5); // into the ending
  });
});

describe("other forms", () => {
  const ORC = `sr = 48000
ksmps = 1
nchnls = 2
0dbfs = 1
seed $SEED
instr Tone
  asig poscil 0.3, 200
  outs asig, asig
endin
`;
  const composition = (id: string, timeline: string, extra = "") => `{ kind: "composition", id: "${id}", title: "t",
  timeline: ${timeline}, tailSeconds: 0.5, gainDb: 0, ${extra}
  tracks: [{ id: "tone", type: "csound-texture", source: { orchestra: ["t.orc"], params: {} }, seed: 1, gainDb: 0, law: "linear",
    score: (s) => 'i "Tone" 0 ' + s }] }`;
  const setup = (name: string, assets: string) => {
    const root = toneSandbox(name);
    writeFileSync(join(root, "t.orc"), ORC);
    writeFileSync(join(root, "assets", "tone.asset.ts"), `export default [${assets}];\n`);
    return root;
  };

  test("nonmusical finite, and repeating with only an entry or only a tail", () => {
    const root = setup("forms", [
      composition("finite", `{ type: "seconds", seconds: 2 }`),
      composition("intro", `{ type: "seconds", entrySeconds: 1, loopSeconds: 2 }`, "seamSeconds: 0.1,"),
      composition("plain", `{ type: "seconds", loopSeconds: 2 }`, "seamSeconds: 0.1,"),
    ].join(",\n"));
    const out = join(root, "dist", "out");
    ok(root, ["produce", "--out", out]);
    expect(ok(root, ["validate", out]).errors).toEqual([]);
    expect(find(out, "finite").tracks[0].file.frames).toBe(2.5 * RATE);
    expect(find(out, "intro").playback.sections.entry).toEqual({ start: 0, end: RATE });
    expect(find(out, "intro").tracks[0].file.frames).toBe(3.5 * RATE);
    expect(find(out, "plain").playback.sections).toBeUndefined();
    expect(find(out, "plain").tracks[0].file.frames).toBe(2 * RATE);
  });

  test("contradictory forms are definition errors", () => {
    const root = setup("bad-forms", [
      composition("both", `{ type: "seconds", seconds: 2, loopSeconds: 1 }`),
      composition("neither", `{ type: "seconds", entrySeconds: 1 }`),
      composition("seamed", `{ type: "seconds", seconds: 2 }`, "seamSeconds: 0.1,"),
      composition("unseamed", `{ type: "seconds", loopSeconds: 2 }`),
    ].join(",\n"));
    const r = bench(root, ["list"]);
    expect(r.code).toBe(2);
    const errors = r.json.error.details.errors.join("\n");
    for (const id of ["both", "neither", "seamed", "unseamed"]) expect(errors).toContain(`${id} (`);
  });
});

describe("decoded levels", () => {
  // Hard-limited noise: every source sample is inside full scale, its Vorbis decode is not.
  const HOT = `sr = 48000
ksmps = 1
nchnls = 2
0dbfs = 1
seed $SEED
instr Tone
  anoise gauss 3
  asig limit anoise, -0.98, 0.98
  outs asig, asig
endin
`;
  test("post-encoding overshoot is refused with the needed reduction and publishes nothing", () => {
    const root = toneSandbox("overshoot");
    writeFileSync(join(root, "tone.orc"), HOT);
    mkdirSync(join(root, "profiles"), { recursive: true });
    const wav = JSON.parse(readFileSync(join(root, "profiles", "default.json"), "utf8"));
    writeFileSync(join(root, "profiles", "lossy.json"), JSON.stringify({ ...wav, id: "lossy", oneShot: { format: "ogg", quality: 1, channels: 2 } }));

    const fine = join(root, "dist", "wav");
    ok(root, ["produce", "--out", fine]); // the same source passes the pre-encoding check

    const out = join(root, "dist", "ogg");
    const r = bench(root, ["produce", "--profile", "lossy", "--out", out]);
    expect(r.code).toBe(1);
    expect(r.json.error.message).toMatch(/sfx\.tone\/v01: decoded audio exceeds full scale after vorbis encoding: peak \+\d+\.\d+ dBFS/);
    expect(r.json.error.message).toMatch(/by at least \d+\.\d dB/);
    expect(inventory(out)).toEqual([]);
  });

  test("a package with clipped PCM is rejected", () => {
    const root = toneSandbox("clipped-pcm");
    const out = join(root, "dist", "out");
    ok(root, ["produce", "--out", out]);
    const manifest = manifestOf(out);
    const member = manifest.assets[0].variations[0].file;
    const path = join(out, member.path);
    const audio = readWav(path);
    audio.channels[0]!.fill(1.5, 100, 110);
    writeWav(path, audio, member.encoding);
    member.sha256 = fileHash(path);
    writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest));
    const r = bench(root, ["validate", out]);
    expect(r.code).toBe(1);
    expect(r.json.error.details.errors.join()).toMatch(/10 samples at integer full scale/);
  });
});

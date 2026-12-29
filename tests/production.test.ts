// Real renderer -> export -> independent decoder. Slow by design: nothing here is mocked.
import { beforeAll, describe, expect, test } from "bun:test";
import { cpSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { bench, fakeTool, fileHash, inventory, manifestOf, ok, realCsound, sandbox } from "./helpers.ts";

const KNOCK = "sfx.footstep.wood.knock";
let root: string;
let dist: string;

const members = (asset: any) => [...(asset.variations ?? []), ...(asset.tracks ?? [])];
const find = (manifest: any, id: string) => manifest.assets.find((a: any) => a.id === id);
const hashes = (dir: string) => Object.fromEntries(inventory(dir).map((f) => [f, fileHash(join(dir, f))]));

beforeAll(() => {
  root = sandbox("production");
  dist = join(root, "dist", "default");
  ok(root, ["produce"]); // no acceptance records and no CLAP process exist here
});

describe("consumer package", () => {
  test("verifies from its own files, away from the authoring sources", () => {
    const copy = join(sandbox("consumer", false), "package");
    cpSync(dist, copy, { recursive: true });
    const elsewhere = sandbox("consumer-empty-root", false);
    const report = ok(elsewhere, ["validate", copy]);
    expect(report.files).toBe(manifestOf(copy).assets.flatMap(members).length);
    expect(report.errors).toEqual([]);
  });

  test("identical pinned inputs give an identical complete inventory and identical bytes", () => {
    const second = join(root, "dist", "again");
    ok(root, ["produce", "--out", second]);
    const [a, b] = [hashes(dist), hashes(second)];
    expect(Object.keys(b)).toEqual(Object.keys(a));
    expect(b).toEqual(a);
  });

  test("markers, intervals and frame counts follow the absolute timeline at two export rates", () => {
    const lossless = join(root, "dist", "lossless");
    const compact = join(root, "dist", "compact");
    ok(root, ["produce", "--profile", "lossless", "--out", lossless]);
    ok(root, ["produce", "--profile", "compact", "--out", compact]);
    for (const [dir, rate] of [[dist, 48000], [lossless, 44100], [compact, 44100]] as const) {
      expect(ok(root, ["validate", dir]).errors).toEqual([]);
      const piece = find(manifestOf(dir), "music.under-the-floor");
      const beat = 60 / 96; // 27562.5 frames at 44.1 kHz
      const entry = 8 * beat, loop = 32 * beat, total = 48 * beat + 4;
      expect(piece.playback.loop).toEqual({ start: Math.round(entry * rate), end: Math.round((entry + loop) * rate) });
      expect(piece.playback.sections.ending).toEqual({ start: Math.round((entry + loop) * rate), end: Math.round(total * rate) });
      const beats = piece.playback.markers.filter((m: any) => m.type === "beat").map((m: any) => m.frame);
      expect(beats).toEqual(Array.from({ length: 48 }, (_, i) => Math.round(i * beat * rate)));
      for (const t of piece.tracks) expect(t.file.frames).toBe(Math.round(total * rate));
      const plant = find(manifestOf(dir), "amb.plant-room");
      expect(plant.playback.loop).toEqual({ start: 0, end: 12 * rate });
    }
    // rounding each beat and adding up would drift; the positions above must not
    expect(Math.round(47 * (60 / 96) * 44100)).not.toBe(47 * Math.round((60 / 96) * 44100));

    // track balance is the same at both rates and in both encodings
    const levels = (dir: string) => {
      const piece = find(manifestOf(dir), "music.under-the-floor");
      const rms = piece.tracks.map((t: any) => {
        const measured = ok(root, ["inspect", join(dir, t.file.path)]).results[0];
        return measured.rmsDbfs;
      });
      return rms.map((v: number) => v - rms[0]);
    };
    const reference = levels(lossless);
    levels(dist).forEach((v: number, i: number) => expect(Math.abs(v - reference[i])).toBeLessThan(0.3));
  });
});

describe("identity and optional review", () => {
  const revision = (id: string) => ok(root, ["list"]).assets.find((a: any) => a.id === id);

  test("a seed offset gives distinct, reproducible variations", () => {
    const [a, b] = [join(root, "dist", "seed-a"), join(root, "dist", "seed-b")];
    ok(root, ["produce", KNOCK, "--seed-offset", "5000", "--out", a]);
    ok(root, ["produce", KNOCK, "--seed-offset", "5000", "--out", b]);
    const sums = (dir: string) => members(find(manifestOf(dir), KNOCK)).map((m: any) => m.file.sha256);
    expect(sums(a)).toEqual(sums(b));
    const original = sums(dist);
    expect(sums(a).filter((s: string) => original.includes(s))).toEqual([]);
    expect(find(manifestOf(a), KNOCK).provenance.revision).not.toBe(find(manifestOf(dist), KNOCK).provenance.revision);
  });

  test("an export profile keeps the authored revision; a shared source edit voids acceptance but not export", () => {
    expect(find(manifestOf(join(root, "dist", "compact")), KNOCK).provenance.revision)
      .toBe(find(manifestOf(dist), KNOCK).provenance.revision);
    ok(root, ["accept", KNOCK, "--note", "test"]);
    ok(root, ["accept", "amb.drone.quadcopter"]);
    expect(revision(KNOCK).acceptance).toBe("current");

    const orchestra = join(root, "library", "csound", "wood_floor.orc");
    const before = readFileSync(orchestra, "utf8");
    appendFileSync(orchestra, "; a shared source edit\n");
    expect(revision(KNOCK).acceptance).toBe("stale");
    expect(revision("sfx.footstep.wood.soft").acceptance).toBe("none");
    expect(revision("amb.drone.quadcopter").acceptance).toBe("current");
    ok(root, ["produce", KNOCK]); // stale acceptance never blocks
    writeFileSync(orchestra, before);
    expect(revision(KNOCK).acceptance).toBe("current");
  });
});

describe("targeted production", () => {
  test("replaces only the selected asset and drops its obsolete variations", () => {
    ok(root, ["produce"]);
    const before = manifestOf(dist);
    const files = hashes(dist);
    const result = ok(root, ["produce", KNOCK, "--variations", "2"]);
    const after = manifestOf(dist);
    expect(members(find(after, KNOCK)).map((m: any) => m.id)).toEqual(["v01", "v02"]);
    for (const asset of before.assets.filter((a: any) => a.id !== KNOCK)) {
      expect(find(after, asset.id)).toEqual(asset);
      for (const m of members(asset)) expect(fileHash(join(dist, m.file.path))).toBe(files[m.file.path]!);
    }
    expect(result.removedDirectories.length).toBe(1);
    expect(inventory(dist).filter((f) => f.startsWith(`audio/${KNOCK}/`)).length).toBe(2);
  });

  test("complete production drops deleted assets and leaves files it does not own", () => {
    const definition = join(root, "assets", "water", "drip.asset.ts");
    const before = readFileSync(definition, "utf8");
    writeFileSync(join(dist, "unrelated.txt"), "keep me");
    writeFileSync(definition, "export default [];\n");
    ok(root, ["produce"]);
    writeFileSync(definition, before);
    expect(find(manifestOf(dist), "sfx.water.drip")).toBeUndefined();
    expect(inventory(dist).filter((f) => f.startsWith("audio/sfx.water.drip/"))).toEqual([]);
    expect(inventory(dist)).toContain("unrelated.txt");
  });

  test("a renderer that writes its output and then fails publishes nothing", () => {
    ok(root, ["produce"]);
    const published = hashes(dist);
    const csound = fakeTool(root, "failing-csound", [
      `set "OPCODE6DIR64=${join(realCsound(), "..")}"`,
      `"${realCsound()}" %*`,
      "exit /b 7",
    ]);
    const r = bench(root, ["produce", "sfx.footstep.wood.soft", "--variations", "1"], { BENCH_TOOL_CSOUND: csound });
    expect(r.code).toBe(4);
    expect(r.json.ok).toBe(false);
    expect(hashes(dist)).toEqual(published);
  });

  test("an encoder that exits cleanly with an undecodable file is caught by decoding", () => {
    const published = hashes(dist);
    const ffmpeg = fakeTool(root, "garbage-ffmpeg", [
      "set last=",
      ":next",
      'if "%~1"=="" goto done',
      'set "last=%~1"',
      "shift",
      "goto next",
      ":done",
      'if "%last:~-4%"==".ogg" >"%last%" echo not audio',
    ]);
    const r = bench(root, ["produce", "amb.drone.quadcopter"], { BENCH_TOOL_FFMPEG: ffmpeg });
    expect(r.code).toBe(1);
    expect(r.json.error.message).toMatch(/cannot decode|failed validation/);
    expect(hashes(dist)).toEqual(published);
  });

  test("a different profile cannot be mixed into an existing package", () => {
    const r = bench(root, ["produce", KNOCK, "--profile", "compact", "--out", dist]);
    expect(r.code).toBe(1);
    expect(r.json.error.message).toMatch(/different profile/);
  });
});

describe("contract violations", () => {
  test("clipping is refused and leaves no output", () => {
    const path = join(root, "assets", "drone", "drone.asset.ts");
    const before = readFileSync(path, "utf8");
    writeFileSync(path, before.replace("gainDb: -2,", "gainDb: 30,"));
    const out = join(root, "dist", "clipped");
    const r = bench(root, ["produce", "amb.drone.quadcopter", "--out", out]);
    writeFileSync(path, before);
    expect(r.code).toBe(1);
    expect(r.json.error.message).toMatch(/would clip/);
    expect(inventory(out)).toEqual([]);
  });

  test("tampered packages are rejected", () => {
    const copy = join(root, "dist", "tampered");
    ok(root, ["produce"]);
    cpSync(dist, copy, { recursive: true });
    const manifest = manifestOf(copy);
    const piece = find(manifest, "music.under-the-floor");
    piece.tracks[0].file.frames -= 1;
    piece.playback.loop.end = piece.tracks[1].file.frames + 1;
    writeFileSync(join(copy, "manifest.json"), JSON.stringify(manifest));
    const r = bench(root, ["validate", copy]);
    expect(r.code).toBe(1);
    const errors = r.json.error.details.errors.join("\n");
    expect(errors).toMatch(/synchronized tracks differ/);
    expect(errors).toMatch(/decoded frames/);
    expect(errors).toMatch(/malformed loop interval/);
  });
});

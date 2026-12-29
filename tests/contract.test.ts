// The consumer contract as it applies to serialized data, independent of the TypeScript types.
import { describe, expect, test } from "bun:test";
import { checkManifest } from "../src/contract.ts";

const hash = "0".repeat(64);
const file = (path: string) => ({ path, format: "wav", encoding: "pcm16", sampleRate: 48000, channels: 2, frames: 1000, bytes: 4044, sha256: hash });
const provenance = { revision: "r", seedOffset: 0, parameters: {}, sources: [], samples: [], tools: {}, notices: ["bench"] };
const variations = () => [{ id: "v01", seed: 1, file: file("audio/a/v01.wav") }];
const tracks = () => ["one", "two"].map((id) => ({ id, gainDb: 0, file: file(`audio/a/${id}.wav`) }));
const interval = (start: number, end: number) => ({ start, end });

const manifest = (asset: Record<string, unknown>): any => ({
  schema: "ai-audio-asset-bench/manifest",
  version: "1.0",
  profile: { id: "default", hash: "h", sampleRate: 48000, levelDb: 0 },
  notices: [{ id: "bench", file: "notices/bench.txt", sha256: hash }],
  assets: [{ id: "a", title: "A", provenance, ...asset }],
});
const oneShot = () => manifest({ playback: { type: "one-shot" }, variations: variations() });
const loop = () => manifest({ playback: { type: "loop", loop: interval(0, 1000) }, variations: variations() });
const linear = () => manifest({ playback: { type: "composition", form: "linear" }, tracks: tracks() });
const repeating = () => manifest({
  playback: {
    type: "composition",
    form: "repeating",
    loop: interval(100, 800),
    sections: { entry: interval(0, 100), loop: interval(100, 800), ending: interval(800, 1000) },
    intensityLevels: [["one"], ["two"]],
  },
  tracks: tracks(),
});

describe("manifest contract", () => {
  test("accepts each supported structure", () => {
    for (const make of [oneShot, loop, linear, repeating]) expect(checkManifest(make())).toEqual([]);
  });

  const violations: [string, () => any, (asset: any) => void, RegExp][] = [
    ["unsupported playback type", oneShot, (a) => (a.playback.type = "stream"), /unsupported playback type/],
    ["missing playback", oneShot, (a) => delete a.playback, /no playback/],
    ["loop without interval", loop, (a) => delete a.playback.loop, /loop interval/],
    ["empty loop interval", loop, (a) => (a.playback.loop = interval(5, 5)), /loop interval/],
    ["loop past the file", loop, (a) => (a.playback.loop.end = 1001), /loop interval/],
    ["one-shot with a loop", oneShot, (a) => (a.playback.loop = interval(0, 10)), /cannot have "loop"/],
    ["composition without a form", linear, (a) => delete a.playback.form, /form must be/],
    ["repeating without loop", repeating, (a) => delete a.playback.loop, /loop interval/],
    ["partial loop without sections", repeating, (a) => delete a.playback.sections, /whole file/],
    ["sections missing an ending", repeating, (a) => delete a.playback.sections.ending, /section intervals/],
    ["sections with a gap", repeating, (a) => (a.playback.sections.ending.start = 900), /partition/],
    ["linear with a loop", linear, (a) => (a.playback.loop = interval(0, 1000)), /cannot have "loop"/],
    ["composition with variations", linear, (a) => (a.variations = variations()), /cannot also list variations/],
    ["one-shot with tracks", oneShot, (a) => ((a.tracks = tracks())), /cannot also list tracks/],
    ["tracks under a one-shot", linear, (a) => (a.playback = { type: "one-shot" }), /cannot also list tracks|no variations/],
    ["no members", linear, (a) => (a.tracks = []), /no tracks/],
    ["duplicate track", linear, (a) => (a.tracks[1].id = "one"), /duplicate member/],
    ["channel mismatch", linear, (a) => (a.tracks[1].file.channels = 1), /channel count/],
    ["length mismatch", linear, (a) => (a.tracks[1].file.frames = 999), /differ in length/],
    ["rate mismatch", linear, (a) => (a.tracks[1].file.sampleRate = 44100), /sample rate/],
    ["unknown encoding", oneShot, (a) => (a.variations[0].file.encoding = "mp3"), /format or encoding/],
    ["fractional frames", oneShot, (a) => (a.variations[0].file.frames = 10.5), /file facts/],
    ["unknown intensity track", repeating, (a) => a.playback.intensityLevels.push(["ghost"]), /nonexistent track "ghost"/],
    ["marker outside the file", repeating, (a) => (a.playback.markers = [{ name: "m", type: "beat", frame: 1000 }]), /outside the file/],
    ["missing provenance", oneShot, (a) => delete a.provenance, /provenance/],
  ];
  test.each(violations)("rejects %s", (_, make, damage, message) => {
    const m = make();
    m.assets[0] = structuredClone(m.assets[0]);
    damage(m.assets[0]);
    expect(checkManifest(m).join("\n")).toMatch(message);
  });

  test("rejects every form of reference that leaves the package", () => {
    const paths = ["../x.wav", "audio/../../x.wav", "/x.wav", "C:/x.wav", "C:x.wav", "\\\\host\\share\\x.wav", "audio\\x.wav",
      "audio//x.wav", "audio/x.wav ", "audio/x.wav.", "audio/x.wav:stream", "audio/NUL/x.wav", "", 7];
    for (const path of paths) {
      const m = oneShot();
      m.assets[0].variations[0].file.path = path;
      expect(checkManifest(m).join()).toMatch(/unsafe file reference/);
      const n = oneShot();
      n.notices[0].file = path;
      expect(checkManifest(n).join()).toMatch(/unsafe file reference/);
    }
  });
});

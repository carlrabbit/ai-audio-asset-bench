import { describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bench, sandbox } from "./helpers.ts";

const oneShot = (id: string, orchestra = "a.orc") =>
  `{ kind: "one-shot", id: "${id}", title: "t", source: { orchestra: ["${orchestra}"], params: {} }, score: "e", seeds: [1], gainDb: 0, trim: { floorDb: -60, fadeSeconds: 0.01 } }`;

function rejects(name: string, definition: string, expected: RegExp) {
  test(name, () => {
    const root = sandbox(`definitions-${name.replaceAll(/\W+/g, "-")}`, false);
    mkdirSync(join(root, "assets"));
    writeFileSync(join(root, "a.orc"), "; empty\n");
    writeFileSync(join(root, "assets", "x.asset.ts"), `export default ${definition};\n`);
    const r = bench(root, ["check"]);
    expect(r.code).toBe(2);
    expect(JSON.stringify(r.json.error)).toMatch(expected);
  });
}

const composition = (timeline: string, track: string) =>
  `{ kind: "composition", id: "c", title: "c", gainDb: 0, tailSeconds: 1, seamSeconds: 0.02, timeline: ${timeline}, tracks: [${track}] }`;
const beats = `{ type: "beats", bpm: 96, beatsPerBar: 4, entryBars: 0, loopBars: 2, endingBars: 0 }`;
const midi = (notes: string) => `{ id: "a", type: "midi", program: 0, channel: 0, gainDb: 0, notes: { loop: [${notes}] } }`;

describe("broken definitions are refused before anything is rendered", () => {
  rejects("duplicate ids", `[${oneShot("x")}, ${oneShot("x")}]`, /duplicate asset id/);
  rejects("missing source", oneShot("x", "missing.orc"), /missing source file/);
  rejects("source outside the repository", oneShot("x", "../../secret.orc"), /inside the repository/);
  rejects("loop boundaries", `{ kind: "loop", id: "l", title: "l", source: { orchestra: ["a.orc"], params: {} }, score: "e", seeds: [1], gainDb: 0, seconds: 2, crossfade: { seconds: 3, law: "linear" } }`, /malformed loop boundaries/);
  rejects("timeline boundaries", composition(beats.replace("loopBars: 2", "loopBars: 0"), midi("{ beat: 0, beats: 1, pitch: 60, velocity: 60 }")), /malformed timeline boundaries/);
  rejects("track exceeding the shared timeline", composition(beats, midi("{ beat: 7, beats: 2, pitch: 60, velocity: 60 }")), /mismatched with the shared timeline/);
  rejects("unknown intensity track", composition(beats, midi("{ beat: 0, beats: 1, pitch: 60, velocity: 60 }")).replace("tracks:", 'intensityLevels: [["nope"]], tracks:'), /unknown track/);
});

// The real CPU worker. Verifies lifecycle, caching and evidence, never what the scores should be.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav, silence } from "../src/audio.ts";
import { pythonExe } from "../src/tools.ts";
import { bench, ok, sandbox } from "./helpers.ts";

const installed = existsSync(pythonExe("clap"));

describe.skipIf(!installed)("CLAP inquiry", () => {
  let root: string;
  let file: string;
  let log: string;
  // the embedding cache persists between runs, so each run needs content it has not seen
  const level = 0.2 + Math.random() * 0.2;
  const tone = (hz: number) => {
    const a = silence(48000, 2, 48000);
    for (const ch of a.channels) ch.forEach((_, i) => (ch[i] = level * Math.sin((2 * Math.PI * hz * i) / 48000)));
    writeFileSync(file, encodeWav(a, "pcm16"));
  };
  const ask = () => ok(root, ["ask", "--prompts", "a low hum;a high whistle", "--why", "test", "--log", log, file]);

  beforeAll(() => {
    root = sandbox("clap", false);
    file = join(root, "probe.wav");
    log = join(root, "inquiries.jsonl");
    ok(root, ["clap", "start"]);
  });
  afterAll(() => {
    bench(root, ["clap", "stop"]);
  });

  test("caches by content, not by path, and records raw evidence", () => {
    tone(110);
    const first = ask();
    const again = ask();
    expect(again.cosine).toEqual(first.cosine);
    expect(again.audio[0].cached).toBe(true);
    tone(3000); // same path, different content
    const changed = ask();
    expect(changed.audio[0].cached).toBe(false);
    expect(changed.audio[0].sha256).not.toBe(first.audio[0].sha256);
    expect(changed.cosine).not.toEqual(first.cosine);
    const records = readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    expect(records.length).toBe(3);
    expect(records[0].model).toContain("laion/clap-htsat-unfused@");
    expect(records[0].prompts).toEqual(["a low hum", "a high whistle"]);
  });

  test("compares audio with audio", () => {
    const r = ok(root, ["similar", "--against", file, "--log", log, file]);
    expect(r.cosine[0][0]).toBeCloseTo(1, 3);
  });

  test("stops explicitly, after which inquiry says so while production needs nothing", () => {
    const pid = ok(root, ["clap", "status"]).worker.pid;
    expect(ok(root, ["clap", "stop"]).state).toBe("stopped");
    expect(() => process.kill(pid, 0)).toThrow();
    const r = bench(root, ["ask", "--prompts", "x", file]);
    expect(r.code).toBe(3);
  });
});

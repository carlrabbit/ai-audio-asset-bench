// Publication may only remove what it can prove it wrote. Everything here happens inside one
// disposable sandbox, including the places a hostile manifest points at.
import { describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { bench, inventory, manifestOf, ok, toneSandbox, writeTone } from "./helpers.ts";

function setup(name: string) {
  const root = toneSandbox(`safety-${name}`);
  const out = join(root, "dist", "pkg");
  ok(root, ["produce", "--out", out]);
  return { root, out, owned: dirname(manifestOf(out).assets[0].variations[0].file.path) };
}

function sentinel(...parts: string[]): string {
  const path = join(...parts);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, "sentinel");
  return path;
}

/** Rewrite the published manifest's file references, as a corrupted or hostile one would. */
function redirect(out: string, path: string) {
  const manifest = manifestOf(out);
  for (const v of manifest.assets[0].variations) v.file.path = path;
  writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest));
}

describe("a previous manifest cannot authorize deletion", () => {
  const cases: [string, (root: string) => string, string[]][] = [
    ["traversal out of the destination", () => "audio/../../../outside/v01.wav", ["..", "..", "outside"]],
    ["traversal to unrelated content inside it", () => "audio/sfx.tone/../../keep/v01.wav", ["keep"]],
    ["an absolute path", (root) => join(root, "outside", "v01.wav").replaceAll("\\", "/"), ["..", "..", "outside"]],
    ["backslash traversal", () => "audio/..\\keep/v01.wav", ["keep"]],
    ["a directory the bench did not write", () => "audio/music/v01.wav", ["audio", "music"]],
    ["a directory named like a bench one", () => "audio/sfx.tone/0123456789ab/v01.wav", ["audio", "sfx.tone", "0123456789ab"]],
  ];
  cases.forEach(([name, path, where], i) => {
    test(name, () => {
      const { root, out } = setup(`case${i}`);
      const file = sentinel(out, ...where, "v01.wav");
      redirect(out, path(root));
      writeTone(root, 0.2);
      ok(root, ["produce", "--out", out]); // complete production replaces the bad manifest
      expect(readFileSync(file, "utf8")).toBe("sentinel");
      expect(ok(root, ["validate", out]).errors).toEqual([]);
    });
  });

  test("an owned directory that gained a foreign file is kept", () => {
    const { root, out, owned } = setup("foreign-file");
    const file = sentinel(out, owned, "notes.txt");
    writeTone(root, 0.2);
    const result = ok(root, ["produce", "--out", out]);
    expect(readFileSync(file, "utf8")).toBe("sentinel");
    expect(result.retainedDirectories.map((r: any) => r.path)).toContain(owned);
  });

  test("an unmodified obsolete directory is still removed", () => {
    const { root, out, owned } = setup("normal");
    writeTone(root, 0.2);
    const result = ok(root, ["produce", "--out", out]);
    expect(result.removedDirectories).toEqual([owned]);
    expect(existsSync(join(out, owned))).toBe(false);
  });

  test("an owned directory replaced by a junction is not followed", () => {
    const { root, out, owned } = setup("junction-leaf");
    const elsewhere = join(root, "elsewhere");
    renameSync(join(out, owned), elsewhere); // same contents, so only the indirection differs
    symlinkSync(elsewhere, join(out, owned), "junction");
    writeTone(root, 0.2);
    ok(root, ["produce", "--out", out]);
    expect(inventory(elsewhere)).toEqual(["v01.wav", "v02.wav"]);
  });

  test("a junction on the way to the output refuses publication", () => {
    const { root, out } = setup("junction-parent");
    const elsewhere = join(root, "elsewhere");
    renameSync(join(out, "audio"), elsewhere);
    symlinkSync(elsewhere, join(out, "audio"), "junction");
    const before = inventory(elsewhere);
    const manifest = readFileSync(join(out, "manifest.json"), "utf8");
    writeTone(root, 0.2);
    const r = bench(root, ["produce", "--out", out]);
    expect(r.code).toBe(1);
    expect(r.json.error.message).toMatch(/link|junction/);
    expect(inventory(elsewhere)).toEqual(before);
    expect(readFileSync(join(out, "manifest.json"), "utf8")).toBe(manifest);
  });

  test("an unrelated manifest.json is not overwritten", () => {
    const root = toneSandbox("safety-foreign-manifest");
    const out = join(root, "web");
    mkdirSync(out);
    writeFileSync(join(out, "manifest.json"), '{"name":"someone else\'s web app"}');
    const r = bench(root, ["produce", "--out", out]);
    expect(r.code).toBe(1);
    expect(inventory(out)).toEqual(["manifest.json"]);
  });

  test("an unrelated .lock or notice file survives", () => {
    const root = toneSandbox("safety-lock");
    const out = join(root, "out");
    mkdirSync(out);
    writeFileSync(join(out, ".bench-lock"), "not a process id");
    expect(bench(root, ["produce", "--out", out]).code).toBe(1);
    expect(readFileSync(join(out, ".bench-lock"), "utf8")).toBe("not a process id");
    renameSync(join(out, ".bench-lock"), join(out, ".lock"));
    ok(root, ["produce", "--out", out]);
    expect(readFileSync(join(out, ".lock"), "utf8")).toBe("not a process id");

    const second = setup("notice");
    const mine = sentinel(second.out, "notices", "mine.txt");
    const manifest = manifestOf(second.out);
    manifest.notices.push({ id: "mine", file: "notices/mine.txt", sha256: "0".repeat(64) });
    writeFileSync(join(second.out, "manifest.json"), JSON.stringify(manifest));
    ok(second.root, ["produce", "--out", second.out]);
    expect(readFileSync(mine, "utf8")).toBe("sentinel");
  });

  test("targeted production refuses an invalid previous manifest and changes nothing", () => {
    const { root, out } = setup("targeted-invalid");
    const manifest = manifestOf(out);
    const rogue = structuredClone(manifest.assets[0]);
    rogue.id = "sfx.rogue";
    for (const v of rogue.variations) v.file.path = "audio/../../outside.wav";
    manifest.assets.push(rogue);
    writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest));
    const before = inventory(out);
    writeTone(root, 0.2);
    const r = bench(root, ["produce", "sfx.tone", "--out", out]);
    expect(r.code).toBe(1);
    expect(r.json.error.message).toMatch(/previous manifest/);
    expect(inventory(out)).toEqual(before);
  });

  test("validation does not accept a sibling directory as inside the package", () => {
    const { root, out } = setup("prefix");
    const sibling = `${out}-evil`;
    cpSync(join(out, "audio"), join(sibling, "audio"), { recursive: true });
    const manifest = manifestOf(out);
    for (const v of manifest.assets[0].variations) v.file.path = `../pkg-evil/${v.file.path}`;
    writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest));
    expect(bench(root, ["validate", out]).code).toBe(1);
  });
});

// Tests drive the real CLI and real tools against a disposable copy of the authored content.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { toolPath } from "../src/tools.ts";

export const REPO = resolve(import.meta.dir, "..");
export const SCRATCH = join(REPO, "build", "test");

export function sandbox(name: string, content: boolean = true): string {
  const root = join(SCRATCH, name);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  if (content) for (const dir of ["assets", "library", "profiles"]) cpSync(join(REPO, dir), join(root, dir), { recursive: true });
  return root;
}

export function bench(root: string, args: string[], env: Record<string, string> = {}) {
  const p = Bun.spawnSync([process.execPath, join(REPO, "src", "cli.ts"), ...args], {
    env: { ...process.env, BENCH_ROOT: root, BENCH_WORK_DIR: join(root, "build"), ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const text = p.stdout.toString();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`CLI did not print JSON:\n${text}\n${p.stderr.toString()}`);
  }
  return { code: p.exitCode, json };
}

export function ok(root: string, args: string[], env?: Record<string, string>): any {
  const r = bench(root, args, env);
  if (r.code !== 0) throw new Error(`${args.join(" ")} failed (${r.code}): ${JSON.stringify(r.json.error, null, 1)}`);
  return r.json;
}

export const manifestOf = (dir: string) => JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));

/** Every file below a directory, independently of any manifest. */
export function inventory(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(dir.length + 1).replaceAll("\\", "/"))
    .sort();
}

export const fileHash = (path: string) => new Bun.CryptoHasher("sha256").update(readFileSync(path)).digest("hex");

/** A tool stand-in: a batch file that can run the real tool and then misbehave. */
export function fakeTool(root: string, name: string, lines: string[]): string {
  const path = join(root, `${name}.cmd`);
  writeFileSync(path, ["@echo off", ...lines].join("\r\n") + "\r\n");
  return path;
}

export const realCsound = () => toolPath("csound");

const TONE_ORC = `sr = 48000
ksmps = 1
nchnls = 2
0dbfs = 1
seed $SEED
instr Tone
  asig poscil $LEVEL, 440
  outs asig, asig
endin
`;

/** A sandbox with one tiny procedural asset, for tests about publication rather than sound. */
export function toneSandbox(name: string): string {
  const root = sandbox(name, false);
  cpSync(join(REPO, "profiles"), join(root, "profiles"), { recursive: true });
  mkdirSync(join(root, "assets"));
  writeFileSync(join(root, "tone.orc"), TONE_ORC);
  writeTone(root, 0.25);
  return root;
}

export function writeTone(root: string, level: number): void {
  writeFileSync(
    join(root, "assets", "tone.asset.ts"),
    `export default { kind: "one-shot", id: "sfx.tone", title: "Tone",
  source: { orchestra: ["tone.orc"], params: { LEVEL: ${level} } }, score: 'i "Tone" 0 0.2',
  seeds: [1, 2], gainDb: 0, trim: { floorDb: -60, fadeSeconds: 0.01 } };\n`,
  );
}

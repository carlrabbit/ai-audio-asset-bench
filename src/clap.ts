// Optional acoustic inquiry. Production never imports this module.
import { appendFileSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { BenchError, CODE_ROOT, rel, TOOLS, workDir } from "./env.ts";
import { isInside } from "./paths.ts";
import { manifest, pythonEnv, requirePython } from "./tools.ts";

const queue = () => workDir("clap");
const status = () => join(queue(), "worker.json");

type Worker = { pid: number; model: string; loadSeconds: number };

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function running(): Worker | undefined {
  if (!existsSync(status())) return undefined;
  const worker = JSON.parse(readFileSync(status(), "utf8")) as Worker;
  if (alive(worker.pid)) return worker;
  rmSync(status(), { force: true });
  return undefined;
}

export async function start() {
  const existing = running();
  if (existing) return { state: "already running", ...existing };
  const python = requirePython("clap");
  const model = manifest.groups.clap!.model!;
  const identity = `${model.repo}@${model.revision}:${model.files["pytorch_model.bin"]!.slice(0, 12)}`;
  const root = join(TOOLS, "audio-perception");
  const dir = queue();
  rmSync(join(dir, "stop"), { force: true });
  const output = openSync(join(dir, "worker.log"), "w");
  const child = Bun.spawn(
    [python, "-s", "-E", "-B", "-u", join(CODE_ROOT, "src", "python", "clap_worker.py"),
      join(root, "models", "clap"), join(root, "embeddings"), dir, identity],
    { env: { ...process.env, ...pythonEnv("clap") }, stdin: "ignore", stdout: output, stderr: output, detached: true },
  );
  child.unref();
  for (let waited = 0; waited < 240_000; waited += 200) {
    const worker = running();
    if (worker) return { state: "started", ...worker };
    if (child.exitCode !== null) break;
    await Bun.sleep(200);
  }
  child.kill();
  throw new BenchError("the CLAP worker did not start", 4, { log: readFileSync(join(dir, "worker.log"), "utf8").slice(-2000) });
}

export async function stop() {
  const worker = running();
  if (!worker) return { state: "not running" };
  writeFileSync(join(queue(), "stop"), "");
  for (let waited = 0; waited < 20_000 && alive(worker.pid); waited += 100) await Bun.sleep(100);
  const forced = alive(worker.pid);
  if (forced) process.kill(worker.pid);
  rmSync(status(), { force: true });
  rmSync(join(queue(), "stop"), { force: true });
  return { state: "stopped", pid: worker.pid, forced };
}

export type Inquiry = { files: string[]; prompts?: string[]; against?: string[]; why?: string; note?: string; log?: string };

export async function inquire(q: Inquiry) {
  if (!running()) throw new BenchError("no CLAP worker is running; start one with: bun run bench clap start", 3);
  const files = q.files.map((f) => resolve(f));
  const against = (q.against ?? []).map((f) => resolve(f));
  for (const f of [...files, ...against]) if (!existsSync(f)) throw new BenchError(`no such audio file: ${f}`, 2);
  const id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const tmp = join(queue(), `${id}.tmp`);
  writeFileSync(tmp, JSON.stringify({ files, against, prompts: q.prompts }));
  renameSync(tmp, join(queue(), `${id}.request.json`));
  const answer = join(queue(), `${id}.response.json`);
  for (let waited = 0; !existsSync(answer); waited += 50) {
    if (waited > 180_000 || !running()) throw new BenchError("the CLAP worker did not answer", 4);
    await Bun.sleep(50);
  }
  const r = JSON.parse(readFileSync(answer, "utf8")) as {
    error?: string;
    cosine: number[][];
    model: string;
    files: { sha256: string; cached: boolean }[];
    against: { sha256: string; cached: boolean }[];
    seconds: number;
  };
  rmSync(answer);
  if (r.error) throw new BenchError(`CLAP inquiry failed: ${r.error}`, 4);
  const name = (path: string) => (isInside(CODE_ROOT, path) ? rel(path) : path);
  const record = {
    why: q.why,
    model: r.model,
    audio: files.map((f, i) => ({ file: name(f), sha256: r.files[i]!.sha256, cached: r.files[i]!.cached })),
    ...(q.prompts
      ? { prompts: q.prompts }
      : { against: against.map((f, i) => ({ file: name(f), sha256: r.against[i]!.sha256, cached: r.against[i]!.cached })) }),
    /** Raw cosine similarity [audio][prompt or reference]: relative evidence, not probability or quality. */
    cosine: r.cosine,
    interpretation: q.note,
    seconds: r.seconds,
  };
  const logFile = resolve(q.log ?? join(workDir(), "inquiries.jsonl"));
  mkdirSync(dirname(logFile), { recursive: true });
  appendFileSync(logFile, JSON.stringify(record) + "\n");
  return { ...record, log: logFile };
}

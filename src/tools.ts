// Capability groups: pinned download, integrity check, reuse, diagnostics, explicit removal.
// Everything lands in the tools directory. No PATH, registry or system changes.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { BenchError, CODE_ROOT, log, TOOLS } from "./env.ts";
import { run } from "./proc.ts";

type Artifact = { id: string; version: string; license: string; url: string; sha256: string; kind: "zip" | "file"; exe: string };
type Group = {
  description: string;
  artifacts?: Artifact[];
  python?: { lock: string; torchBackend?: string };
  model?: { repo: string; revision: string; license: string; files: Record<string, string> };
};
export const manifest = JSON.parse(readFileSync(join(CODE_ROOT, "provisioning", "groups.json"), "utf8")) as {
  platform: string;
  python: string;
  groups: Record<string, Group>;
};

export const PRODUCTION_GROUPS = ["csound", "fluidsynth", "ffmpeg", "decode"];

function group(name: string): Group {
  const found = manifest.groups[name];
  if (!found) throw new BenchError(`unknown capability group "${name}"; groups: ${Object.keys(manifest.groups).join(", ")}`, 2);
  return found;
}

export function sha256File(path: string): string {
  return new Bun.CryptoHasher("sha256").update(readFileSync(path)).digest("hex");
}

// Python groups keep interpreter, cache and environment inside their own directory.
const pythonDir = (name: string) => join(TOOLS, name === "clap" ? "audio-perception" : name);
export const pythonExe = (name: string) => join(pythonDir(name), "venv", "Scripts", "python.exe");

export function pythonEnv(name: string): Record<string, string> {
  const root = pythonDir(name);
  mkdirSync(join(root, "tmp"), { recursive: true });
  return {
    UV_CACHE_DIR: join(root, "uv-cache"),
    UV_PYTHON_INSTALL_DIR: join(root, "python"),
    UV_PYTHON_BIN_DIR: join(root, "python-bin"),
    UV_PYTHON_INSTALL_BIN: "0",
    UV_PYTHON_INSTALL_REGISTRY: "0",
    UV_PYTHON_PREFERENCE: "only-managed",
    UV_NO_CONFIG: "1",
    HF_HOME: join(root, "hf"),
    HF_HUB_OFFLINE: "1",
    HF_HUB_DISABLE_TELEMETRY: "1",
    TORCH_HOME: join(root, "torch"),
    XDG_CACHE_HOME: join(root, "xdg"),
    PYTHONDONTWRITEBYTECODE: "1",
    TMP: join(root, "tmp"),
    TEMP: join(root, "tmp"),
    PYTHONUTF8: "1",
  };
}

function findFile(dir: string, name: string): string[] {
  if (!existsSync(dir)) return [];
  return [...new Bun.Glob(`**/${name}`).scanSync({ cwd: dir, absolute: true, onlyFiles: true })];
}

/** Path to a tool or sample. BENCH_TOOL_<ID> overrides it with another installation. */
export function toolPath(id: string): string {
  const override = process.env[`BENCH_TOOL_${id.toUpperCase().replaceAll("-", "_")}`];
  if (override) return override;
  for (const [name, g] of Object.entries(manifest.groups)) {
    const artifact = g.artifacts?.find((a) => a.id === id);
    if (!artifact) continue;
    const hits = findFile(join(TOOLS, id), artifact.exe);
    if (hits.length !== 1) {
      throw new BenchError(`${id} is not provisioned (capability "${name}"). Run: bun run bench tools provision ${name}`, 3);
    }
    return hits[0]!;
  }
  throw new BenchError(`unknown tool ${id}`, 2);
}

export function artifact(id: string): Artifact {
  for (const g of Object.values(manifest.groups)) {
    const found = g.artifacts?.find((a) => a.id === id);
    if (found) return found;
  }
  throw new BenchError(`unknown tool ${id}`, 2);
}

export function requirePython(name: string): string {
  if (!existsSync(join(pythonDir(name), ".lock-sha256"))) {
    throw new BenchError(`capability "${name}" is not provisioned. Run: bun run bench tools provision ${name}`, 3);
  }
  return pythonExe(name);
}

async function download(url: string, file: string, sha256: string, downloaded: string[]): Promise<void> {
  if (!existsSync(file)) {
    log(`downloading ${url}`);
    const response = await fetch(url);
    if (!response.ok) throw new BenchError(`download failed (${response.status}): ${url}`, 4);
    await Bun.write(file + ".partial", response);
    renameSync(file + ".partial", file);
    downloaded.push(basename(file));
  }
  const actual = sha256File(file);
  if (actual !== sha256) {
    rmSync(file);
    throw new BenchError(`SHA-256 mismatch for ${basename(file)}: expected ${sha256}, got ${actual}; file removed`, 4);
  }
}

export async function provision(names: string[]): Promise<Record<string, unknown>> {
  if (process.platform !== "win32" || process.arch !== "x64") {
    throw new BenchError(`provisioning is pinned for ${manifest.platform}; this is ${process.platform}-${process.arch}`, 3);
  }
  const result: Record<string, unknown> = {};
  for (const name of names) {
    const g = group(name);
    const downloaded: string[] = [];
    let changed = false;
    for (const a of g.artifacts ?? []) {
      const target = join(TOOLS, a.id);
      const stamp = join(target, ".sha256");
      if (existsSync(stamp) && readFileSync(stamp, "utf8").trim() === a.sha256 && findFile(target, a.exe).length === 1) continue;
      mkdirSync(join(TOOLS, "downloads"), { recursive: true });
      const file = join(TOOLS, "downloads", basename(new URL(a.url).pathname));
      await download(a.url, file, a.sha256, downloaded);
      removeTree(target);
      mkdirSync(target, { recursive: true });
      if (a.kind === "zip") {
        await run([join(process.env.SystemRoot!, "System32", "tar.exe"), "-xf", file, "-C", target]);
      } else {
        await Bun.write(join(target, a.exe), Bun.file(file));
      }
      writeFileSync(stamp, a.sha256);
      changed = true;
    }
    if (g.model) {
      const dir = join(pythonDir(name), "models", name);
      mkdirSync(dir, { recursive: true });
      for (const [file, sha] of Object.entries(g.model.files)) {
        const before = downloaded.length;
        await download(`https://huggingface.co/${g.model.repo}/resolve/${g.model.revision}/${file}`, join(dir, file), sha, downloaded);
        changed ||= downloaded.length > before;
      }
    }
    if (g.python) {
      const lock = join(CODE_ROOT, "provisioning", g.python.lock);
      const stamp = join(pythonDir(name), ".lock-sha256");
      const want = sha256File(lock);
      if (!existsSync(stamp) || readFileSync(stamp, "utf8") !== want || !existsSync(pythonExe(name))) {
        const uv = Bun.which("uv");
        if (!uv) throw new BenchError(`capability "${name}" needs uv on PATH (host prerequisite)`, 3);
        const env = pythonEnv(name);
        const venv = join(pythonDir(name), "venv");
        log(`installing ${name} Python environment`);
        await run([uv, "python", "install", manifest.python, "--no-bin", "--no-registry"], { env });
        await run([uv, "venv", venv, "--python", manifest.python, "--allow-existing"], { env });
        const sync = [uv, "pip", "sync", lock, "--python", pythonExe(name), "--require-hashes"];
        if (g.python.torchBackend) sync.push("--torch-backend", g.python.torchBackend);
        await run(sync, { env, timeoutMs: 1_800_000 });
        writeFileSync(stamp, want);
        changed = true;
      }
    }
    result[name] = { state: changed ? "installed" : "reused", downloaded };
  }
  return result;
}

export async function status(): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};
  for (const [name, g] of Object.entries(manifest.groups)) {
    const items: Record<string, unknown>[] = [];
    let ready = true;
    for (const a of g.artifacts ?? []) {
      const hits = findFile(join(TOOLS, a.id), a.exe);
      const stamp = join(TOOLS, a.id, ".sha256");
      const ok = hits.length === 1 && existsSync(stamp) && readFileSync(stamp, "utf8").trim() === a.sha256;
      ready &&= ok;
      items.push({ id: a.id, pinned: a.version, license: a.license, source: a.url, sha256: a.sha256, ready: ok, path: hits[0] });
    }
    if (g.python) {
      const stamp = join(pythonDir(name), ".lock-sha256");
      const lock = join(CODE_ROOT, "provisioning", g.python.lock);
      const ok = existsSync(pythonExe(name)) && existsSync(stamp) && readFileSync(stamp, "utf8") === sha256File(lock);
      ready &&= ok;
      items.push({ id: `${name}-python`, pinned: manifest.python, lock: `provisioning/${g.python.lock}`, ready: ok });
    }
    if (g.model) {
      const dir = join(pythonDir(name), "models", name);
      const ok = Object.keys(g.model.files).every((f) => existsSync(join(dir, f)));
      ready &&= ok;
      items.push({ id: `${name}-model`, repo: g.model.repo, revision: g.model.revision, license: g.model.license, ready: ok });
    }
    result[name] = { description: g.description, ready, items };
  }
  return result;
}

/** Recursive delete that unlinks junctions and symlinks instead of following them. */
export function removeTree(path: string): void {
  let stat;
  try {
    stat = lstatSync(path);
  } catch {
    return;
  }
  if (stat.isSymbolicLink()) {
    try {
      unlinkSync(path);
    } catch {
      rmdirSync(path);
    }
  } else if (stat.isDirectory()) {
    for (const entry of readdirSync(path)) removeTree(join(path, entry));
    rmdirSync(path);
  } else {
    try {
      unlinkSync(path);
    } catch {
      rmSync(path, { force: true }); // read-only files
    }
  }
}

export async function clean(names: string[]): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};
  for (const name of names) {
    const g = group(name);
    const dirs = [...(g.artifacts ?? []).map((a) => join(TOOLS, a.id)), ...(g.python ? [pythonDir(name)] : [])];
    const files = (g.artifacts ?? []).map((a) => join(TOOLS, "downloads", basename(new URL(a.url).pathname)));
    const query = "Get-Process | Where-Object Path | ForEach-Object { \"$($_.Id)`t$($_.Path)\" }";
    const { stdout } = await run(["powershell", "-NoProfile", "-Command", query]);
    const running = stdout
      .split(/\r?\n/)
      .map((l) => l.split("\t"))
      .filter(([, p]) => p && dirs.some((d) => p.toLowerCase().startsWith(d.toLowerCase() + "\\")));
    if (running.length) {
      throw new BenchError(`processes are still running from "${name}" (pid ${running.map((r) => r[0]).join(", ")}); stop them first`, 4);
    }
    const removed = [...dirs, ...files].filter((p) => existsSync(p));
    for (const path of removed) removeTree(path);
    const left = [...dirs, ...files].filter((p) => existsSync(p));
    if (left.length) throw new BenchError(`cleanup incomplete: ${left.join(", ")}`, 4);
    result[name] = { removed };
  }
  return result;
}

let versions: Record<string, string> | undefined;

/** Versions of the tools that shape production output, for provenance. */
export async function toolVersions(): Promise<Record<string, string>> {
  if (versions) return versions;
  const first = async (cmd: string[], pattern: RegExp, fallback: string) => {
    try {
      const { stdout, stderr } = await run(cmd);
      return pattern.exec(stdout + stderr)?.[1] ?? fallback;
    } catch {
      return fallback; // a broken tool fails at its first real use, with its own message
    }
  };
  const need = (id: string) => {
    try {
      return toolPath(id);
    } catch {
      return undefined;
    }
  };
  const csound = need("csound");
  const fluid = need("fluidsynth");
  const ffmpeg = need("ffmpeg");
  versions = {
    bun: Bun.version,
    csound: csound ? await first([csound, "--version"], /version\s+([\d.]+)/i, artifact("csound").version) : "not provisioned",
    fluidsynth: fluid ? await first([fluid, "--version"], /version\s+([\d.]+)/i, "unknown") : "not provisioned",
    ffmpeg: ffmpeg ? await first([ffmpeg, "-version"], /ffmpeg version (\S+)/, "unknown") : "not provisioned",
    soundfont: artifact("soundfont").version,
  };
  return versions;
}

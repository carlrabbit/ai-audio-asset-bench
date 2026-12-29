import { existsSync, mkdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

export const CODE_ROOT = resolve(import.meta.dir, "..");
/** Authored content root (assets, library, profiles, acceptance). */
export const ROOT = resolve(process.env.BENCH_ROOT ?? CODE_ROOT);
export const TOOLS = resolve(process.env.BENCH_TOOLS_DIR ?? join(CODE_ROOT, ".tools"));
export const WORK = resolve(process.env.BENCH_WORK_DIR ?? join(ROOT, "build"));

export const RATE = 48000; // master rate; exports are resampled from it

export class BenchError extends Error {
  constructor(
    message: string,
    /** 1 contract failure, 2 usage or definition error, 3 missing capability, 4 tool failure */
    readonly code: 1 | 2 | 3 | 4,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function rel(path: string): string {
  return relative(ROOT, path).replaceAll("\\", "/");
}

/**
 * Csound 6.18 cannot open paths containing characters outside the system code page. Everything it
 * reads or writes lives in the work directory, so only that one has to be plain ASCII.
 */
export function workDir(...parts: string[]): string {
  if (!/^[\x20-\x7e]*$/.test(WORK)) {
    throw new BenchError(
      `work directory has non-ASCII characters, which Csound cannot write to: ${WORK}. ` +
        "Set BENCH_WORK_DIR to an ASCII-only path.",
      3,
    );
  }
  const dir = join(WORK, ...parts);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

export function log(message: string): void {
  process.stderr.write(message + "\n");
}

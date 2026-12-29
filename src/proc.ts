import { BenchError } from "./env.ts";

export type RunOptions = { env?: Record<string, string>; cwd?: string; input?: string; timeoutMs?: number };

/** Run a tool. A non-zero exit is always a failure, whatever files it left behind. */
export async function run(cmd: string[], options: RunOptions = {}): Promise<{ stdout: string; stderr: string }> {
  const label = cmd[0]!.split(/[\\/]/).at(-1)!;
  let child;
  try {
    child = Bun.spawn(cmd, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdin: options.input === undefined ? "ignore" : new TextEncoder().encode(options.input),
      stdout: "pipe",
      stderr: "pipe",
      timeout: options.timeoutMs ?? 600_000,
    });
  } catch (error) {
    throw new BenchError(`could not start ${label}: ${(error as Error).message}`, 4);
  }
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) {
    throw new BenchError(`${label} exited with ${code ?? child.signalCode}`, 4, {
      command: cmd.join(" "),
      output: (stdout.slice(-1500) + "\n" + stderr.slice(-2500)).trim(),
    });
  }
  return { stdout, stderr };
}

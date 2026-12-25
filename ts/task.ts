// The representative job, TypeScript side: one Csound render, one MIDI render, analysis, MIDI parse.
// Python twin: ts/pyref.py task. Usage: bun ts/task.ts <output folder> [typed]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { REPO, csoundCommand, csoundEnv, describe, fluidCommand, midiSummary, run } from "./lib";

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const midi = join(REPO, "build", "m0001", "midi", "calm_full.mid");
const glass = join(out, "glass.wav");
const calm = join(out, "calm.wav");

const steps = [
  await run(csoundCommand(join(REPO, "experiments", "03_glass", "glass.csd"), glass, { SEED: 31 }), { env: csoundEnv }),
  await run(fluidCommand(midi, calm)),
];
for (const step of steps) if (step.exitCode !== 0) throw new Error(step.stderr);

const reader = process.argv[3] === "typed" ? "typed" : "wavefile";
console.log(JSON.stringify({ glass: await describe(glass, reader), calm: await describe(calm, reader), midi: await midiSummary(midi) }));

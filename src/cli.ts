// bun run bench <command>. Results are one JSON document on stdout; progress goes to stderr.
// Exit codes: 0 ok, 1 technical contract failure, 2 usage or definition error,
// 3 missing capability, 4 renderer or tool failure.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { accept, acceptanceOf, revoke } from "./acceptance.ts";
import { loadAssets, loadProfile, revisionOf, select } from "./assets.ts";
import { frames, gain, pcmHash, peak, slice, writeWav } from "./audio.ts";
import * as clap from "./clap.ts";
import { BenchError, RATE, ROOT, workDir } from "./env.ts";
import { decayMs, measure, observe, spectrum, transients } from "./inspect.ts";
import { listeningPackage } from "./listen.ts";
import { produce } from "./production.ts";
import { run } from "./proc.ts";
import { type Master, renderAsset } from "./render.ts";
import { sequence } from "./sequence.ts";
import { clean, manifest, PRODUCTION_GROUPS, provision, status, toolPath } from "./tools.ts";
import { decode, validatePackage } from "./validate.ts";

const HELP = {
  usage: "bun run bench <command> [arguments] [--options]",
  commands: {
    "tools status": "capability groups, pinned versions, integrity and readiness",
    "tools provision [group...] [--all]": `install or reuse; default: ${PRODUCTION_GROUPS.join(", ")}; --all adds clap`,
    "tools clean <group...>": "remove a group's installation and downloads",
    list: "assets, revisions and optional acceptance state",
    check: "load and validate every asset definition",
    "produce [asset...] [--profile name] [--out dir] [--variations n] [--seed-offset n]":
      "render, verify and publish; no asset ids means complete production (default out: dist/<profile>)",
    "validate <package dir>": "verify a produced package from its manifest and files alone",
    "render <asset...> [--variations n] [--seed-offset n]": "write 48 kHz masters for inspection and inquiry",
    "inspect <asset | audio file>...": "signal measurements and advisory observations",
    "sequence <asset> [--steps n] [--interval s] [--seed n] [--out file]": "compose one-shot variations in context",
    "listen [--profile name] [--from dir] [--out dir]": "browser listening package over a produced package",
    "accept <asset> [--note text] | accept <asset> --revoke": "optional acceptance of the current authoring revision",
    "clap start | status | stop": "session-scoped CPU CLAP worker",
    "ask --prompts \"a;b\" [--why q] [--note reading] [--log file] <audio>...": "text/audio similarity",
    "similar --against <ref> [--why q] [--note reading] <audio>...": "audio/audio similarity",
  },
};

const { values: flags, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    all: { type: "boolean" },
    profile: { type: "string" },
    out: { type: "string" },
    from: { type: "string" },
    variations: { type: "string" },
    "seed-offset": { type: "string" },
    steps: { type: "string" },
    interval: { type: "string" },
    seed: { type: "string" },
    note: { type: "string" },
    revoke: { type: "boolean" },
    prompts: { type: "string" },
    against: { type: "string", multiple: true },
    why: { type: "string" },
    log: { type: "string" },
    help: { type: "boolean" },
  },
});

function number(name: "variations" | "seed-offset" | "steps" | "interval" | "seed"): number | undefined {
  const text = flags[name];
  if (text === undefined) return undefined;
  const value = Number(text);
  if (!Number.isFinite(value)) throw new BenchError(`--${name} needs a number`, 2);
  return value;
}

function need<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new BenchError(`missing ${what}; see: bun run bench help`, 2);
  return value;
}

/** Master files of one asset (file portion only, without the seam pre-roll). */
function writeMasters(id: string, master: Master, seamFrames: number) {
  const dir = workDir("masters", id);
  const parts = master.kind === "composition"
    ? master.tracks.map((t) => ({ id: t.id, seed: t.seed, audio: slice(t.audio, seamFrames, frames(t.audio)) }))
    : master.variations;
  return parts.map((p) => {
    const file = join(dir, `${p.id}.wav`);
    const audio = peak(p.audio) >= 1 ? gain(p.audio, 0.99 / peak(p.audio)) : p.audio;
    writeWav(file, audio, "pcm24");
    return { id: p.id, seed: p.seed, file, frames: frames(audio), pcmSha256: pcmHash(audio) };
  });
}

async function renderMasters(ids: string[]) {
  const assets = select(await loadAssets(), ids);
  const out = [];
  for (const { asset } of assets) {
    const master = await renderAsset(asset, { count: number("variations"), seedOffset: number("seed-offset") });
    const seam = asset.kind === "composition" ? Math.round((asset.seamSeconds ?? 0) * RATE) : 0;
    out.push({ id: asset.id, kind: asset.kind, revision: revisionOf(asset, number("seed-offset") ?? 0), files: writeMasters(asset.id, master, seam) });
  }
  return out;
}

async function command(): Promise<unknown> {
  const [name, ...rest] = positionals;
  if (!name || name === "help" || flags.help) return HELP;
  switch (name) {
    case "tools": {
      const [action, ...groups] = rest;
      if (action === "status") return { groups: await status() };
      if (action === "provision") {
        const names = flags.all ? Object.keys(manifest.groups) : groups.length ? groups : PRODUCTION_GROUPS;
        return { groups: await provision(names) };
      }
      if (action === "clean") {
        if (!groups.length) throw new BenchError("name the groups to remove", 2);
        if (groups.includes("clap")) await clap.stop();
        return { groups: await clean(groups) };
      }
      throw new BenchError("use: tools status | provision | clean", 2);
    }
    case "list": {
      const assets = (await loadAssets()).map(({ asset, file }) => {
        const revision = revisionOf(asset);
        return {
          id: asset.id, kind: asset.kind, title: asset.title, definition: file, revision,
          acceptance: acceptanceOf(asset.id, revision).state,
        };
      });
      return { assets };
    }
    case "check":
      return { assets: (await loadAssets()).length };
    case "produce": {
      const profile = flags.profile ?? "default";
      if (flags.all && rest.length) throw new BenchError("--all and asset ids exclude each other", 2);
      return produce({
        ids: rest, profile, out: flags.out ?? join(ROOT, "dist", profile),
        variations: number("variations"), seedOffset: number("seed-offset"),
      });
    }
    case "validate": {
      const dir = resolve(need(rest[0], "package directory"));
      const report = await validatePackage(dir);
      if (report.errors.length) throw new BenchError(`${report.errors.length} contract violation(s)`, 1, report);
      return report;
    }
    case "render":
      need(rest[0], "asset id");
      return { assets: await renderMasters(rest) };
    case "inspect": {
      need(rest[0], "asset id or audio file");
      const known = await loadAssets();
      const results = [];
      for (const target of rest) {
        const isFile = existsSync(target);
        const files = isFile
          ? [{ id: target, file: resolve(target) }]
          : (await renderMasters([target]))[0]!.files;
        const asset = known.find((k) => k.asset.id === target)?.asset;
        const decoded = await decode(files.map((f) => f.file), true);
        for (const [i, d] of decoded.files.entries()) {
          if (d.error) throw new BenchError(`cannot decode ${files[i]!.file}: ${d.error}`, 1);
          const audio = d.audio!;
          const kind = asset?.kind ?? "one-shot";
          const loop = kind === "loop" ? { start: 0, end: frames(audio) } : undefined;
          let loudness;
          try {
            const { stderr } = await run([toolPath("ffmpeg"), "-hide_banner", "-nostats", "-i", files[i]!.file, "-af", "ebur128", "-f", "null", "-"]);
            const lufs = Number(/I:\s*(-?[\d.]+) LUFS/.exec(stderr.split("Summary:").at(-1)!)?.[1]);
            loudness = lufs > -69 ? lufs : null;
          } catch {
            loudness = null;
          }
          results.push({
            file: files[i]!.file, ...measure(audio, loop), integratedLufs: loudness,
            spectrum: spectrum(audio), decay20Ms: decayMs(audio, 20), decay40Ms: decayMs(audio, 40),
            transientsSeconds: transients(audio).slice(0, 12),
            observations: isFile ? [] : observe(audio, kind, loop),
          });
        }
      }
      return { note: "Observations are advisory and depend on context.", results };
    }
    case "sequence": {
      const id = need(rest[0], "asset id");
      const { asset } = select(await loadAssets(), [id])[0]!;
      if (asset.kind !== "one-shot") throw new BenchError("sequences are composed from one-shot assets", 2);
      const master = await renderAsset(asset, { count: number("variations") });
      if (master.kind === "composition") throw new BenchError("internal", 2);
      const audio = sequence(master.variations.map((v) => v.audio), number("steps") ?? 8, number("interval") ?? 0.56, number("seed") ?? 7);
      const file = resolve(flags.out ?? join(workDir("sequences"), `${id}.wav`));
      writeWav(file, peak(audio) >= 1 ? gain(audio, 0.99 / peak(audio)) : audio, "pcm24");
      return { file, frames: frames(audio) };
    }
    case "listen": {
      const profile = loadProfile(flags.profile ?? "default");
      return listeningPackage(resolve(flags.from ?? join(ROOT, "dist", profile.id)), resolve(flags.out ?? join(workDir("listening"), profile.id)));
    }
    case "accept": {
      const id = need(rest[0], "asset id");
      const { asset } = select(await loadAssets(), [id])[0]!;
      if (flags.revoke) {
        revoke(id);
        return { id, acceptance: "none" };
      }
      return accept(id, revisionOf(asset), flags.note);
    }
    case "clap": {
      if (rest[0] === "start") return clap.start();
      if (rest[0] === "stop") return clap.stop();
      if (rest[0] === "status") return { worker: clap.running() ?? null };
      throw new BenchError("use: clap start | status | stop", 2);
    }
    case "ask": {
      const prompts = need(flags.prompts, "--prompts").split(";").map((s) => s.trim()).filter(Boolean);
      need(rest[0], "audio file");
      return clap.inquire({ files: rest, prompts, why: flags.why, note: flags.note, log: flags.log });
    }
    case "similar": {
      const against = need(flags.against, "--against");
      need(rest[0], "audio file");
      return clap.inquire({ files: rest, against, why: flags.why, note: flags.note, log: flags.log });
    }
    default:
      throw new BenchError(`unknown command "${name}"; see: bun run bench help`, 2);
  }
}

try {
  console.log(JSON.stringify({ ok: true, ...((await command()) as object) }, null, 1));
} catch (error) {
  const known = error instanceof BenchError;
  console.log(JSON.stringify({
    ok: false,
    error: {
      message: (error as Error).message,
      code: known ? error.code : 4,
      details: known ? error.details : (error as Error).stack,
    },
  }, null, 1));
  process.exit(known ? error.code : 4);
}

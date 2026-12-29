// A self-contained browser page over a produced package. Audio is embedded so it works from file://.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { encodeWav, peak } from "./audio.ts";
import { BenchError, CODE_ROOT, ROOT } from "./env.ts";
import { checkManifest } from "./contract.ts";
import type { Manifest } from "./manifest.ts";
import { linkOnPath } from "./paths.ts";
import { renderAsset } from "./render.ts";
import type { LoopAsset, OneShotAsset } from "./types.ts";

export type Comparison = {
  title: string;
  question: string;
  items: ({ label: string; file: string } | { label: string; render: OneShotAsset | LoopAsset; variation?: number })[];
};

export async function listeningPackage(dist: string, out: string) {
  const manifestPath = join(dist, "manifest.json");
  if (!existsSync(manifestPath)) throw new BenchError(`no package in ${dist}; run: bun run bench produce`, 2);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
  const invalid = checkManifest(manifest);
  if (invalid.length) throw new BenchError(`invalid manifest in ${dist}: ${invalid[0]}`, 1, { errors: invalid });
  const page = join(out, "index.html");
  if (existsSync(page) && !readFileSync(page, "utf8").includes("<title>Listening package</title>")) {
    throw new BenchError(`${page} is not a listening page; choose another --out`, 1);
  }
  const clips: Record<string, string> = {};
  const data = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
  for (const asset of manifest.assets) {
    for (const m of [...(asset.variations ?? []), ...(asset.tracks ?? [])]) {
      if (linkOnPath(dist, m.file.path)) throw new BenchError(`${m.file.path} is reached through a link`, 1);
      clips[`${asset.id}/${m.id}`] = data(readFileSync(join(dist, m.file.path)));
    }
  }

  const comparisons: { title: string; question: string; items: { label: string; clip: string }[] }[] = [];
  const definitions = join(ROOT, "review", "comparisons.ts");
  if (existsSync(definitions)) {
    const list = (await import(pathToFileURL(definitions).href)).default as Comparison[];
    for (const [i, comparison] of list.entries()) {
      const items = [];
      for (const [j, item] of comparison.items.entries()) {
        const clip = `compare/${i}/${j}`;
        if ("file" in item) {
          const path = resolve(ROOT, item.file);
          if (!existsSync(path)) throw new BenchError(`comparison "${comparison.title}": missing ${item.file}`, 2);
          clips[clip] = data(readFileSync(path));
        } else {
          const master = await renderAsset(item.render, { count: item.variation ?? 1, tag: "listen" });
          if (master.kind === "composition") throw new BenchError("comparisons render one-shot or loop sources", 2);
          const audio = master.variations.at(-1)!.audio;
          if (peak(audio) >= 32767 / 32768) throw new BenchError(`comparison "${comparison.title}": "${item.label}" would clip`, 1);
          clips[clip] = data(encodeWav(audio, "pcm16"));
        }
        items.push({ label: item.label, clip });
      }
      comparisons.push({ title: comparison.title, question: comparison.question, items });
    }
  }

  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "audio.js"), `window.BENCH = ${JSON.stringify({ manifest, comparisons, clips })};\n`);
  writeFileSync(join(out, "index.html"), readFileSync(join(CODE_ROOT, "src", "listen.html"), "utf8"));
  return { index: join(out, "index.html"), clips: Object.keys(clips).length, comparisons: comparisons.length };
}

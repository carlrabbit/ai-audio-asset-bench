// What publication may delete or overwrite. A directory is bench-owned only if it sits where the
// bench puts asset output and its name is the digest of exactly the files in it.
import { lstatSync, readdirSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { isInside, linkOnPath } from "./paths.ts";

const sha256 = (data: Uint8Array | string) => new Bun.CryptoHasher("sha256").update(data).digest("hex");

export function directoryDigest(files: { name: string; sha256: string }[]): string {
  const lines = files.map((f) => `${f.name}\0${f.sha256}`).sort();
  return sha256(lines.join("\n")).slice(0, 12);
}

const OUTPUT_DIRECTORY = /^audio\/[a-z0-9]+([.-][a-z0-9]+)*\/[0-9a-f]{12}$/;

/** The files of a verified output directory, or why it may not be removed. */
function ownedFiles(out: string, directory: string): { files: string[] } | { reason: string } {
  if (!OUTPUT_DIRECTORY.test(directory)) return { reason: "not a bench output directory name" };
  const full = join(out, directory);
  if (!isInside(out, full)) return { reason: "outside the production destination" };
  if (linkOnPath(out, directory)) return { reason: "reached through a link or junction" };
  const names = readdirSync(full);
  const files = [];
  for (const name of names) {
    const path = join(full, name);
    if (!lstatSync(path).isFile()) return { reason: `contains something that is not a plain file: ${name}` };
    files.push({ name, sha256: sha256(readFileSync(path)) });
  }
  if (directoryDigest(files) !== directory.split("/").at(-1)) return { reason: "contents are not what the bench wrote there" };
  return { files: names };
}

/**
 * Remove an output directory if it verifies. Never recursive: the verified files are unlinked and
 * then the emptied directory, so anything that appears meanwhile makes the removal fail safely.
 */
export function removeOwned(out: string, directory: string): { removed: true } | { removed: false; reason: string } {
  try {
    const check = ownedFiles(out, directory);
    if ("reason" in check) return { removed: false, reason: check.reason };
    for (const name of check.files) unlinkSync(join(out, directory, name));
    rmdirSync(join(out, directory));
    const parent = join(out, directory, "..");
    if (readdirSync(parent).length === 0) rmdirSync(parent);
    return { removed: true };
  } catch (error) {
    return { removed: false, reason: (error as Error).message };
  }
}

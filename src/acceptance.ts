// Optional owner judgment on a reviewed authoring revision. Nothing in production reads this.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./env.ts";

export type Acceptance = { assetId: string; revision: string; date: string; note?: string };

const file = (id: string) => join(ROOT, "acceptance", `${id}.json`);

export function acceptanceOf(id: string, revision: string): { state: "none" | "current" | "stale"; record?: Acceptance } {
  if (!existsSync(file(id))) return { state: "none" };
  try {
    const record = JSON.parse(readFileSync(file(id), "utf8")) as Acceptance;
    return { state: record.revision === revision ? "current" : "stale", record };
  } catch {
    return { state: "none" };
  }
}

export function accept(id: string, revision: string, note?: string): Acceptance {
  const record: Acceptance = { assetId: id, revision, date: new Date().toISOString().slice(0, 10), note };
  mkdirSync(join(ROOT, "acceptance"), { recursive: true });
  writeFileSync(file(id), JSON.stringify(record, null, 2) + "\n");
  return record;
}

export function revoke(id: string): void {
  rmSync(file(id), { force: true });
}

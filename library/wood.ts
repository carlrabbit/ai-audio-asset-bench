// Shared authoring values for the wooden-floor footsteps (M0001 A4 parameters).
import type { OneShotAsset } from "../src/types.ts";

/** T60: floor decay at 200 Hz (s); SLOPE: how much faster highs die; HARD: heel contact low-pass (Hz). */
const base = { T60: 0.11, SLOPE: 0.45, TILT: 0.35, HARD: 3200, FLOOR: 0.55, BODY: 1.0, TICK: 0.12, SCUFF: 0.05, CREAK: 0.0, ROOM: 0.16 };

export const knock = { ...base, T60: 0.045, SLOPE: 0.75, TILT: -0.15, FLOOR: 0.8, TICK: 1.5, HARD: 4500, SCUFF: 0.3, ROOM: 0.08 };
export const soft = { ...base, T60: 0.038, ROOM: 0.08, SCUFF: 0.25 };

export function step(params: typeof base): Pick<OneShotAsset, "kind" | "source" | "score" | "trim"> {
  return {
    kind: "one-shot",
    source: { orchestra: ["library/csound/wood_floor.orc"], params },
    score: 'i "Room" 0 0.7\ni "Step" 0 0.7\ne',
    trim: { floorDb: -60, fadeSeconds: 0.01 },
  };
}

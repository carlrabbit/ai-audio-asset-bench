import type { LoopAsset } from "../../src/types.ts";

// Mean rotor speeds are multiples of 1/16 Hz and every correction LFO completes whole cycles in 16 s.
const rotors = [
  [187.5, 0.3125, 0.0, 0.3],
  [193.0625, 0.4375, 0.27, 0.7],
  [201.25, 0.375, 0.55, 0.4],
  [207.875, 0.25, 0.81, 0.6],
];

export default {
  kind: "loop",
  id: "amb.drone.quadcopter",
  title: "Quadcopter hovering",
  source: {
    orchestra: ["library/csound/quadcopter.orc"],
    params: { WOBBLE: 0.035, BRIGHT: 4500, WHINE: 1.0, WASH: 3.0, BLADE: 1.0 },
  },
  score: rotors.map((r) => `i "Rotor" 0 17 ${r.join(" ")}`).join("\n") + "\ne 17",
  seeds: [61],
  seconds: 16,
  crossfade: { seconds: 1, law: "linear" },
  gainDb: -2,
} satisfies LoopAsset;

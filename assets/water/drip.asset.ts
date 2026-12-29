import type { OneShotAsset } from "../../src/types.ts";

export default {
  kind: "one-shot",
  id: "sfx.water.drip",
  title: "Water drip in a cave",
  source: { orchestra: ["library/csound/water_drip.orc"], params: { SWEEP: 1.6, SPLASH: 1.0, CAVE: 1.0, DECAY: 0.07 } },
  score: 'i "Cave" 0 1.4\ni "Drop" 0 1.4',
  seeds: [11, 12, 13, 14],
  gainDb: 0,
  trim: { floorDb: -54, fadeSeconds: 0.03 },
} satisfies OneShotAsset;

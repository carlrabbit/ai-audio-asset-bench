import type { OneShotAsset } from "../src/types.ts";

export default {
  kind: "one-shot",
  id: "review.drip.first-attempt",
  title: "Water drip, first attempt",
  source: { orchestra: ["review/drip_v1.orc"], params: {} },
  score: 'i "Drip" 0 0.25',
  seeds: [11, 12, 13],
  gainDb: 0,
  trim: { floorDb: -60, fadeSeconds: 0.01 },
} satisfies OneShotAsset;

// Two intentional voicings and one creaking step. Seeds, per-take trims and family gains are the
// values selected in M0001 A4, stated here as authored data so production needs no re-selection.
import { knock, soft, step } from "../../library/wood.ts";
import type { OneShotAsset } from "../../src/types.ts";

export default [
  {
    ...step(knock),
    id: "sfx.footstep.wood.knock",
    title: "Footstep on wood, knock voicing",
    seeds: [101, 202, 505, 606, 707],
    trimDb: { 202: 0.586901 },
    gainDb: -10.827599,
  },
  {
    ...step(soft),
    id: "sfx.footstep.wood.soft",
    title: "Footstep on wood, soft voicing",
    seeds: [101, 202, 505, 606, 1111],
    trimDb: { 202: 1.534175, 1111: 3.857272 },
    gainDb: -5.997488,
  },
  {
    ...step({ ...knock, CREAK: 1.0 }),
    id: "sfx.footstep.wood.creak",
    title: "Creaking step on wood",
    seeds: [101],
    gainDb: -10.827599,
  },
] satisfies OneShotAsset[];

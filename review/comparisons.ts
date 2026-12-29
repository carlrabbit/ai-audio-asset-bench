// Before/after entries for the listening package.
import type { Comparison } from "../src/listen.ts";
import drip from "../assets/water/drip.asset.ts";
import firstDrip from "./drip_v1.ts";

export default [
  {
    title: "water drip, acoustic correction",
    question: "Does the revision read as a drop into water in a cave? Does it sound like a cartoon bloop?",
    items: [
      { label: "first attempt (decaying sine)", render: firstDrip },
      { label: "reflections too strong (pitch rise masked)", file: "evidence/m0002/drip/strong_reflections.wav" },
      { label: "current", render: drip },
    ],
  },
  {
    title: "footstep, accepted M0001 reference and production",
    question: "These should be indistinguishable apart from the reference's lossy encoding.",
    items: [
      { label: "M0001 original (rejected then)", file: "listening/m0001-a4/audio/footstep_wood_1.ogg" },
      { label: "accepted A4 reference A1", file: "listening/m0001-a4/audio/wood_a_1.ogg" },
    ],
  },
  {
    title: "quadcopter, accepted M0001 reference",
    question: "Compare with the production loop further down.",
    items: [{ label: "accepted A4 reference", file: "listening/m0001-a4/audio/drone_loop_a4.ogg" }],
  },
] satisfies Comparison[];

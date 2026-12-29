// A nonmusical synchronized composition: the fan spins up (entry), runs (loop) and spins down
// (ending) on a timeline in seconds. Motor and airflow are separate layers for consumer mixing.
import type { CompositionAsset, TextureTrack } from "../../src/types.ts";

const source = { orchestra: ["library/csound/vent_fan.orc"], params: {} };

const layer = (instr: string, id: string, seed: number, gainDb: number, law: TextureTrack["law"]): TextureTrack => ({
  id, type: "csound-texture", source, seed, gainDb, law,
  // spin-up starts with the file; spin-down starts one seam after the loop, so the exit blend is steady
  score: (seconds, at) => `i "${instr}" 0 ${seconds} ${at.start} ${at.start + at.entry + at.loop + 1} 2.8\ne`,
});

export default {
  kind: "composition",
  id: "amb.vent-fan",
  title: "Ventilation fan",
  timeline: {
    type: "seconds",
    entrySeconds: 4,
    loopSeconds: 6,
    endingSeconds: 4,
    markers: [{ name: "running", seconds: 4 }, { name: "shutdown", seconds: 11 }],
  },
  tailSeconds: 0.5,
  seamSeconds: 1,
  gainDb: 6,
  tracks: [layer("Motor", "motor", 21, 0, "linear"), layer("Airflow", "air", 22, 0, "power")],
} satisfies CompositionAsset;

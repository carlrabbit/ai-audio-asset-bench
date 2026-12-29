import type { CompositionAsset, TextureTrack } from "../../src/types.ts";

const source = { orchestra: ["library/csound/plant_room.orc"], params: {} };
const SEAM = 1; // file time 0 is render time SEAM

/** A held layer for the whole render. */
const held = (instr: string) => (seconds: number) => `i "${instr}" 0 ${seconds}\ne`;

/** A pump stroke every 1.5 s with a relay click every 3 s, locked to the loop. */
const machine = (seconds: number) => {
  const lines: string[] = [];
  for (let k = -1; SEAM + k * 1.5 < seconds; k++) {
    const at = SEAM + k * 1.5 + 0.25;
    if (at < 0) continue;
    lines.push(`i "Pump" ${at.toFixed(4)} 0.5 ${k % 2 ? 0.55 : 0.75}`);
    if (k % 2 === 0) lines.push(`i "Relay" ${(at + 1.1).toFixed(4)} 0.03 0.8`);
  }
  return lines.join("\n") + "\ne";
};

const layer = (id: string, seed: number, gainDb: number, law: TextureTrack["law"], score: TextureTrack["score"]): TextureTrack => ({
  id, type: "csound-texture", source, seed, gainDb, law, score,
});

export default {
  kind: "composition",
  id: "amb.plant-room",
  title: "Plant room",
  timeline: {
    type: "seconds",
    loopSeconds: 12,
    markers: [0, 3, 6, 9].map((seconds) => ({ name: `pump cycle ${seconds / 3 + 1}`, seconds })),
  },
  tailSeconds: 0,
  seamSeconds: SEAM,
  gainDb: 0,
  tracks: [
    layer("hum", 7, -6, "linear", held("Hum")),
    layer("air", 8, 6, "power", held("Air")),
    layer("machine", 9, -2, "linear", machine),
  ],
  intensityLevels: [["air"], ["hum"], ["machine"]],
} satisfies CompositionAsset;

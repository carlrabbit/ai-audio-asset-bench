// Manifest 1.0: everything a consumer needs. Frame positions are decoded sample frames (all
// channels of one instant) and intervals are half-open [start, end). Paths are relative to the
// manifest, with "/" separators.

export type Interval = { start: number; end: number };

export type ManifestFile = {
  path: string;
  format: "wav" | "ogg";
  encoding: "pcm16" | "pcm24" | "vorbis";
  sampleRate: number;
  channels: number;
  /** Authoritative length. Some Vorbis decoders return extra trailing samples; ignore them. */
  frames: number;
  bytes: number;
  sha256: string;
};

export type Playback = {
  type: "one-shot" | "loop" | "composition";
  /** Compositions only: "linear" plays once and has no loop. */
  form?: "linear" | "repeating";
  /** Loop assets and repeating compositions. */
  loop?: Interval;
  /** Repeating compositions with anything before or after the loop. */
  sections?: { entry: Interval; loop: Interval; ending: Interval };
  timeline?: { bpm: number; beatsPerBar: number };
  markers?: { frame: number; type: "bar" | "beat" | "transition"; name: string }[];
  /** Cumulative track sets for adaptive playback. */
  intensityLevels?: string[][];
};

export type ManifestAsset = {
  id: string;
  title: string;
  playback: Playback;
  /** One-shot and loop assets: interchangeable alternatives. */
  variations?: { id: string; seed: number; file: ManifestFile }[];
  /** Compositions: simultaneous layers of equal length. Balance is in the samples. */
  tracks?: { id: string; gainDb: number; file: ManifestFile }[];
  provenance: {
    revision: string;
    seedOffset: number;
    parameters: unknown;
    sources: { path: string; sha256: string }[];
    samples: { id: string; version: string; sha256: string; license: string }[];
    tools: Record<string, string>;
    notices: string[];
  };
};

export type Manifest = {
  schema: "ai-audio-asset-bench/manifest";
  version: "1.0";
  profile: { id: string; hash: string; sampleRate: number; levelDb: number };
  assets: ManifestAsset[];
  notices: { id: string; file: string; sha256: string }[];
};

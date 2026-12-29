// Authored asset definitions. Acoustic design only: nothing here chooses an export format or rate.

/** A Csound source: orchestra files (instruments only) plus macro values. */
export type CsoundSource = {
  /** Repo-relative orchestra files, concatenated in order. These are the declared source dependencies. */
  orchestra: string[];
  /** Values passed to the orchestra as $NAME macros. */
  params: Record<string, number>;
};

export type OneShotAsset = {
  kind: "one-shot";
  id: string;
  title: string;
  source: CsoundSource;
  /** Score text for one take. */
  score: string;
  /** Curated seeds, in variation order. More variations than listed derive further seeds. */
  seeds: number[];
  /** Per-seed level trim in dB, on top of gainDb. */
  trimDb?: Record<number, number>;
  /** Authored level of the whole family. Never normalized at production. */
  gainDb: number;
  /** End each take where it falls this far below its own peak, then fade. */
  trim: { floorDb: number; fadeSeconds: number };
  defaultVariations?: number;
};

export type LoopAsset = {
  kind: "loop";
  id: string;
  title: string;
  source: CsoundSource;
  score: string;
  seeds: number[];
  gainDb: number;
  seconds: number;
  crossfade: { seconds: number; law: "linear" | "power" };
  defaultVariations?: number;
};

/** A note on the musical timeline, in beats from the start of its section. */
export type Note = { beat: number; beats: number; pitch: number; velocity: number };

export type SectionNotes = { entry?: Note[]; loop: Note[]; ending?: Note[] };

/** A repeating composition has notes per section; a linear one is a single list. */
export type TrackNotes = SectionNotes | Note[];

export type MidiTrack = {
  id: string;
  type: "midi";
  program: number;
  channel: number;
  notes: TrackNotes;
  /** Fixed balance of this stem against the others. */
  gainDb: number;
};

export type CsoundNoteTrack = {
  id: string;
  type: "csound-notes";
  source: CsoundSource;
  seed: number;
  notes: TrackNotes;
  /** Turns one note (absolute seconds) into Csound score lines. */
  line: (note: { start: number; duration: number; pitch: number; velocity: number }) => string;
  gainDb: number;
};

/** Render-time positions in seconds. `start` is file time zero; the others are section lengths. */
export type TextureLayout = { start: number; entry: number; loop: number; ending: number; linear: number; tail: number };

export type TextureTrack = {
  id: string;
  type: "csound-texture";
  source: CsoundSource;
  seed: number;
  /**
   * Score for a continuous layer covering [0, seconds) of render time. `layout` says where the file
   * and its sections fall in that time, so an entry or ending can be authored.
   */
  score: (seconds: number, layout: TextureLayout) => string;
  law: "linear" | "power";
  gainDb: number;
};

export type Track = MidiTrack | CsoundNoteTrack | TextureTrack;

/**
 * The unit (beats or seconds) is independent of the form. Give the loop length for a repeating
 * composition, with optional entry and ending; give `bars` / `seconds` instead for a finite one.
 */
export type CompositionTimeline =
  | { type: "beats"; bpm: number; beatsPerBar: number; entryBars?: number; loopBars?: number; endingBars?: number; bars?: number }
  | { type: "seconds"; entrySeconds?: number; loopSeconds?: number; endingSeconds?: number; seconds?: number; markers?: { name: string; seconds: number }[] };

export type CompositionAsset = {
  kind: "composition";
  id: string;
  title: string;
  timeline: CompositionTimeline;
  /** Decay rendered after the last note or section. */
  tailSeconds: number;
  /** Sample-continuity blend at the loop point. Required when repeating, absent when linear. */
  seamSeconds?: number;
  tracks: Track[];
  /** Common gain applied to every track, so their balance is preserved. */
  gainDb: number;
  /** Optional authored points where a consumer may change intensity or leave the loop. */
  transitions?: { name: string; bar?: number; seconds?: number }[];
  /** Cumulative track sets for adaptive playback, e.g. [["strings"], ["pulse"]]. */
  intensityLevels?: string[][];
};

export type Asset = OneShotAsset | LoopAsset | CompositionAsset;

export type ExportFormat = {
  format: "wav" | "ogg";
  /** WAV only. */
  bitDepth?: 16 | 24;
  /** Ogg Vorbis only, -q:a. */
  quality?: number;
  channels: 1 | 2;
};

export type Profile = {
  id: string;
  sampleRate: number;
  levelDb: number;
  oneShot: ExportFormat;
  loop: ExportFormat;
  composition: ExportFormat;
  /** Variation counts by asset id; assets not listed use their own default. */
  variations?: Record<string, number>;
};

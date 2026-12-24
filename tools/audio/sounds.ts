/**
 * Every sound in the game, and how it is cut from a recording. `npm run assets` follows these recipes; the game reads
 * the lengths from here too, so this file must not import anything. docs/audio.md explains how to add one.
 *
 * Times are in seconds.
 */

export interface Filters {
  /** Hertz. */
  readonly highpass?: number;
  readonly lowpass?: number;
}

/** Plays round and round without a seam. */
export interface LoopRecipe extends Filters {
  readonly kind: 'loop';
  /** Length of one round. */
  readonly seconds: number;
  /** Parts of the recording to use. */
  readonly from: readonly (readonly [start: number, end: number])[];
  /**
   * Puts the loop together from pieces of this length, picked so that they fit each other. For a steady sound that the
   * recording has too little of. Without it, the loop is one piece.
   */
  readonly grain?: number;
  /** How long one piece fades into the next. */
  readonly seam: number;
  /** How far the last join may move to make the loop fit. Half a period of the pitch, unless it says otherwise. */
  readonly slack?: number;
  /** Picks other pieces. */
  readonly seed?: number;
  /** Evens out the volume over about this long. */
  readonly level?: number;
  /** Rounds off peaks higher than this many times the average volume. */
  readonly soft?: number;
  /**
   * For an engine: the firing frequency in the recording, at a few moments, in hertz. The pipeline follows it exactly
   * and stretches the sound to a steady `hertz`.
   */
  readonly pitch?: { readonly hertz: number; readonly guide: readonly (readonly [time: number, hertz: number])[] };
  readonly stereo?: boolean;
}

/** One or more takes, played once each time. Takes stand `slot` seconds apart in the file. */
export interface ShotRecipe extends Filters {
  readonly kind: 'shot';
  readonly slot: number;
  /** Where each take starts. */
  readonly takes: readonly number[];
  readonly fadeIn?: number;
  readonly fadeOut: number;
  readonly stereo?: boolean;
}

/** Made from noise, without a recording. */
export interface RumbleRecipe {
  readonly kind: 'rumble';
  readonly slot: number;
  /** One for each take. */
  readonly seeds: readonly number[];
}

export type SoundRecipe = LoopRecipe | ShotRecipe | RumbleRecipe;

/** Silence before a shot, and extra sound on both sides of a loop, so that the encoder cannot spoil an edge. */
export const MARGIN = 0.25;

const shot = (slot: number, takes: readonly number[], fadeOut: number, more: Partial<ShotRecipe> = {}): ShotRecipe => ({ kind: 'shot', slot, takes, fadeOut, ...more });

export const SOUNDS = {
  // Engines. The layers are named after how hard the engine works and how fast it turns.
  'engine-idle': { kind: 'loop', seconds: 6, from: [[12, 46]], seam: 0.4, highpass: 25 },
  'engine-diesel': { kind: 'loop', seconds: 6, from: [[10, 32]], seam: 0.4, highpass: 20 },
  'engine-pull-low': {
    kind: 'loop', seconds: 4, from: [[4.4, 5.4], [6.3, 7.8]], grain: 0.36, seam: 0.08, level: 0.15, highpass: 25,
    pitch: { hertz: 50, guide: [[4.3, 30], [4.76, 38], [5, 46], [5.4, 50], [6.2, 31], [6.44, 37], [6.68, 43], [6.92, 49], [7.16, 55], [7.4, 61], [7.64, 64], [7.88, 66]] },
  },
  'engine-pull-mid': {
    kind: 'loop', seconds: 4, from: [[0.7, 1.35], [2.8, 3.4]], grain: 0.26, seam: 0.06, seed: 3, level: 0.12, highpass: 40,
    pitch: { hertz: 105, guide: [[0.7, 79], [0.8, 83], [0.9, 87], [1, 92], [1.1, 98], [1.2, 103], [1.3, 110], [1.4, 119], [2.8, 91], [2.9, 102], [3, 109], [3.1, 114], [3.2, 119], [3.3, 123], [3.4, 131]] },
  },
  'engine-pull-high': {
    kind: 'loop', seconds: 4, from: [[1.35, 1.63], [3.35, 3.8]], grain: 0.16, seam: 0.04, level: 0.12, highpass: 40,
    pitch: { hertz: 148, guide: [[1.3, 110], [1.4, 119], [1.5, 130], [1.6, 141], [1.75, 138], [3.3, 123], [3.4, 131], [3.5, 142], [3.6, 151], [3.7, 159], [3.85, 162]] },
  },
  'engine-coast': {
    kind: 'loop', seconds: 4, from: [[1.85, 2.65], [4.3, 5.05]], grain: 0.22, seam: 0.06, level: 0.12, highpass: 40,
    pitch: { hertz: 105, guide: [[1.7, 138], [1.8, 132], [1.9, 124], [2, 116], [2.1, 111], [2.2, 103], [2.3, 97], [2.4, 91], [2.5, 86], [2.7, 80], [4.2, 136], [4.3, 130], [4.5, 114], [4.6, 108], [4.7, 102], [4.8, 96], [4.9, 91], [5, 84], [5.1, 77]] },
  },
  'engine-start': shot(1.9, [0], 0.5, { fadeIn: 0.01 }),
  'gear-change': shot(0.45, [0.02], 0.08),

  // Tyres and air.
  'tyre-road': { kind: 'loop', seconds: 9, from: [[16, 34]], seam: 0.6, level: 0.8, highpass: 60 },
  'tyre-wet': { kind: 'loop', seconds: 6, from: [[4.8, 7.4], [22.6, 25]], grain: 0.9, seam: 0.3, level: 0.3, highpass: 200 },
  'tyre-squeal': { kind: 'loop', seconds: 4, from: [[4.75, 6]], grain: 0.25, seam: 0.06, slack: 0.002, level: 0.15, highpass: 250 },
  'wind': { kind: 'loop', seconds: 20, from: [[2, 48]], seam: 2, level: 6, highpass: 30, stereo: true },

  // Vehicles, once.
  'car-horn': { kind: 'loop', seconds: 0.6, from: [[0.025, 0.165]], grain: 0.09, seam: 0.03, slack: 0.002 },
  'car-door-open': shot(0.75, [1.95, 6.02, 10.24], 0.1),
  'car-door-close': shot(0.9, [0.26, 4.36, 8.4, 12.62], 0.2),
  'crash-light': shot(0.35, [0], 0.1),
  'crash-heavy': shot(1.3, [0], 0.4),
  'glass-break': shot(0.9, [0.14, 1.93, 3.84, 6.2], 0.2),
  'siren': { kind: 'loop', seconds: 9, from: [[1, 19.5]], seam: 0.15 },

  // Weapons and weather.
  'explosion': shot(0.32, [0], 0.1),
  'rumble': { kind: 'rumble', slot: 6, seeds: [1, 2, 3] },
  'gun-pistol': shot(1.1, [0], 0.6),
  'gun-smg': shot(0.6, [0], 0.35),
  'gun-shotgun': shot(1, [0.045, 1.285, 2.45, 3.515, 4.885], 0.4),
  'gun-rifle': shot(1.5, [0.985], 0.8),
  'gun-cock': shot(0.18, [0.06, 1.44], 0.05),
  'gun-load': shot(0.5, [0.26], 0.15),
  'shell-case': shot(0.8, [0.06], 0.2),
  'hit-metal': shot(0.23, [1.6, 1.965, 6.955, 8.495, 10.375, 11.385, 11.625, 11.92], 0.08),
  'swing': shot(0.4, [0.05, 1.12, 2.29, 3.46, 4.61, 5.54, 6.5, 7.51, 8.52, 9.57], 0.1),
  'punch': shot(0.5, [0.18, 1.13, 2.2, 3.21, 5.275, 6.375, 7.405], 0.15),
  'fire-catch': shot(3, [0], 1, { fadeIn: 0.01 }),
  'fire': { kind: 'loop', seconds: 12, from: [[9, 46]], seam: 1, level: 2, soft: 5, highpass: 50 },

  // Feet.
  'step-hard': shot(0.42, [0.66, 1.91, 2.53, 3.14, 4.98, 9.81, 11.6, 13.92, 15.68, 17.5, 23.95, 27.4], 0.12, { highpass: 60 }),
  'step-loose': shot(0.5, [2.1, 8.13, 8.89, 15.64, 20.38, 21.78, 26.6, 37.25, 39.9, 41.37], 0.15, { highpass: 60 }),

  // The city.
  'rain': { kind: 'loop', seconds: 14, from: [[14, 46]], seam: 1, level: 2, soft: 4, stereo: true, highpass: 150 },
  'rain-roof': { kind: 'loop', seconds: 12, from: [[48, 80]], seam: 1, level: 2 },
  'river': { kind: 'loop', seconds: 12, from: [[4, 66]], seam: 1, level: 3, highpass: 80 },
  'gulls': { kind: 'loop', seconds: 40, from: [[1, 50]], seam: 1.5, highpass: 400, stereo: true },
  'crowd': { kind: 'loop', seconds: 30, from: [[2, 105]], seam: 2, level: 6, highpass: 100, stereo: true },
  'traffic': { kind: 'loop', seconds: 16, from: [[14, 46]], seam: 1.5, level: 1.5, highpass: 50, lowpass: 900 },
  'train-pass': shot(31, [0], 2, { fadeIn: 1 }),
  'train-horn': shot(3.5, [0], 1),
  'church-bells': shot(24, [0], 5, { fadeIn: 0.02 }),
} as const satisfies Readonly<Record<string, SoundRecipe>>;

export type SoundFile = keyof typeof SOUNDS;

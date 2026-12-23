import type { Settings } from './contracts.ts';

type Writable<T> = { -readonly [K in keyof T]: T[K] extends object ? Writable<T[K]> : T[K] };

/**
 * The player's preferences, starting at the defaults. Systems read them through `world.settings`.
 * Only the settings screen and the save system write to them.
 */
export const settings: Writable<Settings> = {
  graphics: { preset: 'medium', resolutionScale: 0.67 },
  audio: { master: 1, effects: 1, voices: 1, radio: 1 },
  controls: { lookSensitivity: 1, invertLookY: false },
  camera: { fieldOfView: 60, shake: 1 },
  accessibility: { subtitles: true, textScale: 1 },
};

/** How each sound behaves in the game. `tools/audio/sounds.ts` says what is in the files. */
import type { SoundBus, SoundName } from '../engine/sounds.ts';

export interface SoundLook {
  readonly bus: SoundBus;
  readonly volume: number;
  /** Metres within which it is at its loudest. */
  readonly near: number;
  /** Metres beyond which nobody hears it. */
  readonly reach: number;
  /** Who keeps their voice when there are too many. 1 is ordinary. */
  readonly priority: number;
  /** Largest random change of pitch, so that it never sounds the same twice. */
  readonly vary?: number;
  /** Arrives late from far away, at the speed of sound. */
  readonly late?: boolean;
}

export const LOOKS = {
  'car-door-open': { bus: 'vehicles', volume: 0.35, near: 2, reach: 35, priority: 1, vary: 0.05 },
  'car-door-close': { bus: 'vehicles', volume: 0.6, near: 2.5, reach: 60, priority: 1, vary: 0.05 },
  'engine-start': { bus: 'vehicles', volume: 0.55, near: 4, reach: 60, priority: 2 },
  'gear-change': { bus: 'vehicles', volume: 0.12, near: 4, reach: 20, priority: 0.5, vary: 0.08 },
  'crash-light': { bus: 'vehicles', volume: 0.8, near: 6, reach: 120, priority: 2, vary: 0.15 },
  'crash-heavy': { bus: 'vehicles', volume: 1, near: 10, reach: 220, priority: 3, vary: 0.12 },
  'glass-break': { bus: 'world', volume: 0.6, near: 4, reach: 80, priority: 1.5, vary: 0.1 },
  'explosion': { bus: 'weapons', volume: 1.4, near: 25, reach: 900, priority: 6, vary: 0.1, late: true },
  'rumble': { bus: 'weapons', volume: 1, near: 30, reach: 1500, priority: 5, vary: 0.15, late: true },
  'train-pass': { bus: 'world', volume: 0.9, near: 45, reach: 700, priority: 2 },
  'train-horn': { bus: 'world', volume: 0.8, near: 40, reach: 900, priority: 2 },
  'church-bells': { bus: 'world', volume: 0.7, near: 40, reach: 900, priority: 2 },
  'car-horn': { bus: 'vehicles', volume: 0.8, near: 6, reach: 160, priority: 2 },
  'siren': { bus: 'vehicles', volume: 0.8, near: 9, reach: 450, priority: 4 },
} as const satisfies Readonly<Record<SoundName, SoundLook>>;

export const STEP_LOOK: SoundLook = { bus: 'world', volume: 0.3, near: 2, reach: 30, priority: 0.4, vary: 0.08 };

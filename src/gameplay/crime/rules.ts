/** Every number of the wanted system. docs/crime.md explains them in words. */
import type { WantedLevel } from '../../engine/events.ts';
import type { Offence } from '../../engine/police.ts';

export interface OffenceRule {
  /** Points that it adds. */
  readonly points: number;
  /** It never takes the player above this many stars. */
  readonly most: WantedLevel;
  /** Done to an officer, it means at least this many stars. */
  readonly officer?: WantedLevel;
  /** Within so many seconds and metres it is still the same offence. Against someone, the place does not matter. */
  readonly same: { readonly seconds: number; readonly metres: number };
}

export const OFFENCES: Readonly<Record<Offence, OffenceRule>> = {
  trespass: { points: 10, most: 1, same: { seconds: 60, metres: 300 } },
  propertyDamage: { points: 4, most: 1, same: { seconds: 1, metres: 3 } },
  vehicleTheft: { points: 14, most: 2, same: { seconds: 5, metres: 5 } },
  assault: { points: 12, most: 3, officer: 2, same: { seconds: 20, metres: 5 } },
  hitAndRun: { points: 16, most: 3, officer: 2, same: { seconds: 20, metres: 5 } },
  robbery: { points: 35, most: 3, same: { seconds: 20, metres: 15 } },
  // Anywhere, because it goes on while someone drives.
  shooting: { points: 18, most: 4, same: { seconds: 8, metres: Infinity } },
  murder: { points: 40, most: 6, officer: 3, same: { seconds: 120, metres: 5 } },
  explosion: { points: 60, most: 6, same: { seconds: 3, metres: 15 } },
};

export interface LevelRule {
  /** Points at which it begins. */
  readonly points: number;
  /** Metres from the middle of the search area to its edge. */
  readonly radius: number;
  /** Seconds to stay outside it, unseen. */
  readonly escape: number;
}

/** By the number of stars. */
export const LEVELS: readonly [LevelRule, LevelRule, LevelRule, LevelRule, LevelRule, LevelRule, LevelRule] = [
  { points: 0, radius: 0, escape: 0 },
  { points: 10, radius: 100, escape: 8 },
  { points: 30, radius: 140, escape: 12 },
  { points: 70, radius: 190, escape: 16 },
  { points: 140, radius: 250, escape: 22 },
  { points: 240, radius: 320, escape: 28 },
  { points: 380, radius: 400, escape: 35 },
];

/** Seconds unseen inside the search area that cost the police one star's worth of interest. */
export const HIDE = 60;
/** In a vehicle that the police do not know, the player escapes this many times as fast. */
export const DISGUISED = 2;
/** Metres within which an officer knows the player in a vehicle that the police do not look for. */
export const RECOGNISED = 15;
/** Seconds that a respray must come after the last look that an officer had at the player. */
export const RESPRAY = 5;
/** Points that are forgotten each second by someone who is not wanted. */
export const FORGET = 0.1;
/** Seconds for which somebody can still report an offence. */
export const MEMORY = 150;

/** Pounds, by the number of stars, or whatever the player has. */
export const FINES: readonly [number, number, number, number, number, number, number] = [0, 50, 100, 200, 350, 500, 750];

export function levelOf(points: number): WantedLevel {
  let level: WantedLevel = 0;
  for (const each of [1, 2, 3, 4, 5, 6] as const) if (points >= LEVELS[each].points) level = each;
  return level;
}

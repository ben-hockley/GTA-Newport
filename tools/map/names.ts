/**
 * What places are called in the game. The data in `data/map/`, ids, file names and code keep the real names of Newport;
 * `data/map/names.json` is the one list of what the player sees and hears instead.
 */
import json from '../../data/map/names.json' with { type: 'json' };

export interface PlaceName {
  readonly english: string;
  /** Missing if the place has no Welsh name of its own. */
  readonly welsh?: string;
}

export type RealName = keyof typeof json;

const NAMES: Readonly<Record<string, PlaceName>> = json;

/** The name in the game of a place that the code knows by its real one. */
export const placeName = (real: RealName): string => json[real].english;

/** Undefined for a place that keeps its real name. */
export const newName = (real: string): PlaceName | undefined => (Object.hasOwn(NAMES, real) ? NAMES[real] : undefined);

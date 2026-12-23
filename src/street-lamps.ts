/**
 * Gives every street lamp on the map its light. The props that carry them do not say where they stand, so this
 * dresses the streets a second time from the same data. Outside the feature folders, because it joins two of them.
 */
import districts from '../data/map/districts.json';
import landmarks from '../data/map/landmarks.json';
import rail from '../data/map/rail.json';
import river from '../data/map/river.json';
import roads from '../data/map/roads.json';
import type { MapData } from '../tools/map/types.ts';
import { type LampOptions, lamps } from './engine/lamps.ts';
import type { PropName } from './world/props/catalogue.ts';
import { loadDistricts, override } from './world/props/districts.ts';
import type { Placement } from './world/props/field.ts';
import { dressStreets } from './world/props/streets.ts';
import { loadTerrain } from './world/terrain/load.ts';

interface Head extends Pick<LampOptions, 'colour' | 'candela' | 'range' | 'angle'> {
  /** Metres above the foot of the column and in front of it. */
  readonly height: number;
  readonly out: number;
}

/** Where `src/world/props/models/roadside.ts` puts the glass. */
const road = { height: 9.65, out: 1.99, colour: '#ffcf8a', candela: 62, range: 34, angle: 1.2 } as const;
const HEADS: Partial<Record<PropName, readonly Head[]>> = {
  'lamp-street': [{ height: 6.15, out: 1.19, colour: '#ffcf8a', candela: 30, range: 25, angle: 1.2 }],
  'lamp-road': [road],
  'lamp-road-double': [road, { ...road, out: -road.out }],
  'lamp-heritage': [{ height: 3.9, out: 0, colour: '#ffd9a0', candela: 13, range: 18, angle: 1.4 }],
};

/** The lights of one prop. None, if it is no lamp. `y` is the height of its foot. */
export function lightsOf({ prop, x, z, turn, scale = 1 }: Placement, y: number): LampOptions[] {
  return (HEADS[prop] ?? []).map(({ height, out, ...light }) => ({
    ...light,
    position: [x - Math.sin(turn) * out * scale, y + height * scale, z - Math.cos(turn) * out * scale],
  }));
}

export async function lightStreets(): Promise<void> {
  const [{ near }, { default: profiles }, changes] = await Promise.all([loadTerrain(), import('../data/terrain/profiles.json'), loadDistricts()]);
  const map = { districts, landmarks, rail, river, roads } as unknown as MapData;
  for (const placement of override(dressStreets(map, profiles).placements, changes)) {
    for (const light of lightsOf(placement, placement.y ?? near.heightAt(placement.x, placement.z))) lamps.add(light);
  }
}

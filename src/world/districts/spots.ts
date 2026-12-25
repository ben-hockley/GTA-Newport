/** The marked places of a district, for other systems: see `docs/districts.md`. Types only, so reading them costs nothing. */
import type { SpotKind } from './types.ts';

/** A heading is in radians about the y axis, as for vehicles and characters: 0 looks north. */
export interface Place {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface ShopDoor extends Place {
  /** Its street, as the id of a row in `plan.json`. `heading` looks out of the door. */
  row: string;
  /** Id in `src/world/buildings/signs.json`. Entrances without a name have none. */
  sign?: string;
  kind: 'shop' | 'entrance';
}

export interface Parking extends Place {
  where: 'car-park' | 'yard';
  /** For the car park: 0 is the ground floor and 4 the open top. */
  deck?: number;
  /** The chance of a car in it, where the plan gives one. */
  share?: number;
}

export interface Cover extends Place {
  /** `heading` looks at the cover. `low` hides someone who crouches. */
  height: 'low' | 'high';
}

export interface Activity extends Place {
  kind: SpotKind;
}

export interface Spots {
  /** Where the player may start or come back to life. */
  spawns: (Place & { id: string })[];
  doors: ShopDoor[];
  parking: Parking[];
  cover: Cover[];
  activities: Activity[];
  /** Pavements of streets that are not on the map. Left out where there are none. */
  footpaths?: { id: string; width: number; points: (readonly [x: number, y: number, z: number])[] }[];
}

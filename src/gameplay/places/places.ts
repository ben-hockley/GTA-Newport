/**
 * Every place where the player can spend, store or sleep. Doors are those of `data/districts/<id>/spots.json`, and
 * `tests/gameplay/places/places.test.ts` fails when one of them has moved.
 */
import { placeName } from '../../../tools/map/names.ts';
import type { MapMarkerKind } from '../../engine/contracts.ts';
import type { ShelfId } from './goods.ts';

interface Spot {
  readonly id: string;
  readonly name: string;
  /** The street or area. */
  readonly where: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Radians to the left of north, as for people: where someone looks who comes out. */
  readonly heading: number;
  /** Of the sign: what is painted, and what it is painted on. sRGB hex numbers. */
  readonly paint: number;
  readonly board: number;
}

export interface Shop extends Spot {
  readonly kind: 'shop';
  readonly district: string;
  /** The sign above the door, an id in `src/world/buildings/signs.json`. */
  readonly sign: string;
  readonly sells: ShelfId;
}

export interface Home extends Spot {
  readonly kind: 'home';
  readonly district: string;
}

/** Vehicles stop at x, z and look at the door. `heading` leads out. */
export interface Garage extends Spot {
  readonly kind: 'respray' | 'garage';
  /** Where the sign above the door hangs: metres from x, z to the wall, and up from the ground to its middle. */
  readonly wall: number;
  readonly up: number;
}

export type Place = Shop | Home | Garage;

export const PLACES: readonly Place[] = [
  // Pawnbrokers, who ask no questions
  { kind: 'shop', id: 'pawn-centre', name: 'Cash Dragon', where: 'Commercial Street', district: 'centre', sign: 'cash-dragon', sells: 'weapons', x: -29.08, y: 1.92, z: 462.24, heading: -1.37, paint: 0xb3262c, board: 0xd8d3c6 },
  { kind: 'shop', id: 'pawn-maindee', name: 'Cash Dragon', where: 'Chepstow Road', district: 'maindee', sign: 'cash-dragon', sells: 'weapons', x: 440.63, y: 0.05, z: 43.01, heading: 2.93, paint: 0xb3262c, board: 0xd8d3c6 },
  { kind: 'shop', id: 'pawn-stowhill', name: 'Cash Dragon', where: 'Cardiff Road', district: 'stowhill', sign: 'cash-dragon', sells: 'weapons', x: -228.41, y: 5.63, z: 678.86, heading: -1.91, paint: 0xb3262c, board: 0xd8d3c6 },
  // Clothes
  { kind: 'shop', id: 'clothes-centre', name: 'Northwharf', where: 'Bridge Street', district: 'centre', sign: 'northwharf', sells: 'clothes', x: -142.07, y: 9.65, z: 171.15, heading: 2.71, paint: 0xe6ddc8, board: 0x4a1620 },
  { kind: 'shop', id: 'clothes-maindee', name: 'Velvet Attic', where: 'Chepstow Road', district: 'maindee', sign: 'velvet-attic', sells: 'clothes', x: 669.83, y: 14.49, z: 60.38, heading: -2.88, paint: 0x1f2f2a, board: 0xb98a2a },
  { kind: 'shop', id: 'clothes-pill', name: 'Velvet Attic', where: 'Commercial Road', district: 'pill', sign: 'velvet-attic', sells: 'clothes', x: -53.24, y: -0.48, z: 851.1, heading: 1.53, paint: 0x1f2f2a, board: 0xb98a2a },
  // For vehicles
  { kind: 'respray', id: 'respray-centre', name: 'Dragon Resprays', where: 'Behind Commercial Street', x: 13.9, y: 1.44, z: 418.8, heading: -0.349, wall: 4.92, up: 3.55, paint: 0xe8e3d6, board: 0x9c1f1c },
  { kind: 'respray', id: 'respray-maindee', name: 'Dragon Resprays', where: 'Wharf Road', x: 544.9, y: -0.95, z: 248.6, heading: 1.238, wall: 4.15, up: 4.98, paint: 0xe8e3d6, board: 0x9c1f1c },
  { kind: 'garage', id: 'garage', name: 'Lock-up garage', where: 'Behind Wharf Road', x: 487, y: -1, z: 160.8, heading: 0, wall: 4.75, up: 2.72, paint: 0xe8e3d6, board: 0x24473a },
  // Homes
  { kind: 'home', id: 'flat', name: 'City-centre flat', where: placeName('Old Green'), district: 'centre', x: -24.7, y: 1.83, z: 29.64, heading: -1.03, paint: 0xf0ead9, board: 0x27405a },
  { kind: 'home', id: 'terrace', name: 'Terraced house', where: `Cardiff Road, by ${placeName('Belle Vue Park')}`, district: 'stowhill', x: -298.94, y: 2.38, z: 827.97, heading: -2.55, paint: 0xf0ead9, board: 0x27405a },
  { kind: 'home', id: 'suite', name: `${placeName('Celtic Manor')} suite`, where: placeName('Celtic Manor'), district: 'celtic', x: 1035.3, y: 51.5, z: -597.9, heading: -1.4, paint: 0xf0ead9, board: 0x27405a },
];

const MARKERS: Readonly<Record<Exclude<Place['kind'], 'shop'>, MapMarkerKind>> = { respray: 'garage', garage: 'garage', home: 'safehouse' };

/** How the maps show it. A shop has a marker for what it sells. */
export const markerOf = (place: Place): MapMarkerKind => (place.kind === 'shop' ? place.sells : MARKERS[place.kind]);

/** A unit vector along the ground, for a heading in radians to the left of north. */
export const wayOf = (heading: number): { readonly x: number; readonly z: number } => ({ x: -Math.sin(heading), z: -Math.cos(heading) });

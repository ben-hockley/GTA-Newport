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
  /** What one can do there, in one or two short sentences. The map shows it. */
  readonly description: string;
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
  /** The sign above the door, an id in `src/world/buildings/signs.json`. For a shop in one of the rows of buildings. */
  readonly sign?: string;
  /** The model in the district's `landmarks.json` that has its front. For a shop in a landmark. */
  readonly landmark?: string;
  readonly sells: ShelfId;
  /** Where its goods hang: metres to the right of the door, as seen from the street. See `fronts.ts`. */
  readonly window?: readonly [from: number, to: number];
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
  // Gun shops, one chain. `singles` in the plans of their districts give them the same paint
  { kind: 'shop', id: 'guns-centre', name: 'Bang to Rights', description: 'Guns, knives and stab vests, right in the middle of town. No questions, no refunds.', where: 'Commercial Street', district: 'centre', sign: 'bang-to-rights', sells: 'weapons', x: -29.75, y: 1.96, z: 458.89, heading: -1.3734, paint: 0xe8ab2a, board: 0x1e2022, window: [-7.36, -0.52] },
  { kind: 'shop', id: 'guns-maindee', name: 'Bang to Rights', description: 'Guns, knives and stab vests for the east bank. There is no loyalty card.', where: 'Chepstow Road', district: 'maindee', sign: 'bang-to-rights', sells: 'weapons', x: 440.63, y: 0.05, z: 43.01, heading: 2.9268, paint: 0xe8ab2a, board: 0x1e2022, window: [0.52, 5.2] },
  { kind: 'shop', id: 'guns-stowhill', name: 'Bang to Rights', description: 'Guns, knives and stab vests, handy for the hospital. They call it joined-up service.', where: 'Cardiff Road', district: 'stowhill', sign: 'bang-to-rights', sells: 'weapons', x: -228.41, y: 5.63, z: 678.86, heading: -1.9075, paint: 0xe8ab2a, board: 0x1e2022, window: [-5.61, -0.52] },
  // Clothes. Their fronts are parts of landmarks
  { kind: 'shop', id: 'clothes-sports', name: 'PC Sports', description: 'Tracksuits, trainers and caps. Dress for the gym, then never go.', where: placeName('Friars Walk'), district: 'centre', landmark: 'centre/friars-walk', sells: 'sportswear', x: 33.12, y: 4.1, z: 348.17, heading: 0.1222, paint: 0xf2d11b, board: 0x111214 },
  { kind: 'shop', id: 'clothes-club', name: 'Rowdy Parade Club Shop', description: 'Shirts and caps of the Wyverns and Port City Town. Wear your heart, and our losses, on your sleeve.', where: 'Rodney Road', district: 'riverfront', landmark: 'riverfront/club-shop', sells: 'club-shirts', x: 317.43, y: -0.55, z: 233.15, heading: 1.9373, paint: 0xe09a1a, board: 0x18181b },
  { kind: 'shop', id: 'clothes-smart', name: 'Previous', description: 'Shirts, jumpers, suits and sensible shoes. What to wear in court.', where: 'Spitty Retail Park', district: 'spytty', landmark: 'east/retail-terrace', sells: 'smart-clothes', x: 954.3, y: -1.28, z: 1005, heading: 1.5708, paint: 0xf1efe9, board: 0x23262b },
  // For vehicles
  { kind: 'respray', id: 'respray-centre', name: 'Dragon Resprays', description: 'New paint and no dents. The police forget a car that has changed colour, if they did not see it happen.', where: 'Behind Commercial Street', x: 13.9, y: 1.44, z: 418.8, heading: -0.349, wall: 4.92, up: 3.55, paint: 0xe8e3d6, board: 0x9c1f1c },
  { kind: 'respray', id: 'respray-maindee', name: 'Dragon Resprays', description: 'New paint and no dents, on the east bank. Drive in hot, drive out beige.', where: 'Wharf Road', x: 544.9, y: -0.95, z: 248.6, heading: 1.238, wall: 4.15, up: 4.98, paint: 0xe8e3d6, board: 0x9c1f1c },
  { kind: 'garage', id: 'garage', name: 'Lock-up garage', description: 'Keeps four cars dry, with every dent just as you left it. Drive one up to the door.', where: 'Behind Wharf Road', x: 487, y: -1, z: 160.8, heading: 0, wall: 4.75, up: 2.72, paint: 0xe8e3d6, board: 0x24473a },
  // Homes
  { kind: 'home', id: 'flat', name: 'City-centre flat', description: 'Your bed above the roundabout. Sleep off your wounds, or change your clothes.', where: placeName('Old Green'), district: 'centre', x: -24.7, y: 1.83, z: 29.64, heading: -1.03, paint: 0xf0ead9, board: 0x27405a },
  { kind: 'home', id: 'terrace', name: 'Terraced house', description: 'Your place by the park. Sleep off your wounds, change your clothes, ignore the neighbours.', where: `Cardiff Road, by ${placeName('Belle Vue Park')}`, district: 'stowhill', x: -298.94, y: 2.38, z: 827.97, heading: -2.55, paint: 0xf0ead9, board: 0x27405a },
  { kind: 'home', id: 'suite', name: `${placeName('Celtic Manor')} suite`, description: 'Your room at the top of the hill. Sleep, change, and leave the towels where they are.', where: placeName('Celtic Manor'), district: 'celtic', x: 1035.3, y: 51.5, z: -597.9, heading: -1.4, paint: 0xf0ead9, board: 0x27405a },
];

const MARKERS: Readonly<Record<Exclude<Place['kind'], 'shop'>, MapMarkerKind>> = { respray: 'respray', garage: 'garage', home: 'safehouse' };

/** How the maps show it. A shop has a marker for what it sells. */
export const markerOf = (place: Place): MapMarkerKind => (place.kind !== 'shop' ? MARKERS[place.kind] : place.sells === 'weapons' ? 'weapons' : 'clothes');

/** A unit vector along the ground, for a heading in radians to the left of north. */
export const wayOf = (heading: number): { readonly x: number; readonly z: number } => ({ x: -Math.sin(heading), z: -Math.cos(heading) });

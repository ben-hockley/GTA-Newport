/** Where people sit in each model, and what they take hold of. In the vehicle's space, in metres. */
import type { Vec3 } from '../../engine/contracts.ts';
import { LOOKS, type ModelName, type OpeningPart } from '../visual/catalogue.ts';

/** A front door, or what there is in its place. Seen from the driver, so `x` is positive; the passenger's door mirrors it. */
export interface DoorHold {
  /** Its handles outside and inside, while it is shut. */
  readonly outside: Vec3;
  readonly inside: Vec3;
  /** The middle of its window. */
  readonly window: Vec3;
}

export interface Cabin {
  /** The hip joints of whoever sits there. Seat 0 is the driver's, on the right, and seat 1 is beside it. */
  readonly seats: readonly Vec3[];
  readonly door: DoorHold;
  /** To the middle of the steering wheel's rim. Its place and tilt are in `LOOKS`. */
  readonly rim: number;
  /** Ankles of the driver: the left one at rest, and the right one on the accelerator. The brake is beside that. */
  readonly rest: Vec3;
  readonly pedal: Vec3;
  /** How far back and down someone moves to get their head under the top of the door. */
  readonly duck: { readonly back: number; readonly down: number };
}

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

export const CABINS: Readonly<Record<ModelName, Cabin>> = {
  'hatchback': {
    seats: [at(0.36, 0.53, 0.08), at(-0.36, 0.53, 0.08), at(0.36, 0.58, 1.02), at(-0.36, 0.58, 1.02), at(0, 0.58, 1.02)],
    door: { outside: at(0.86, 0.835, 0.18), inside: at(0.66, 0.74, 0.02), window: at(0.73, 1.13, -0.12) },
    rim: 0.185,
    rest: at(0.24, 0.36, -0.51),
    pedal: at(0.46, 0.37, -0.52),
    duck: { back: 0.18, down: 0.06 },
  },
  'saloon': {
    seats: [at(0.38, 0.53, 0.15), at(-0.38, 0.53, 0.15), at(0.38, 0.54, 0.89), at(-0.38, 0.54, 0.89), at(0, 0.54, 0.89)],
    door: { outside: at(0.91, 0.862, 0.24), inside: at(0.7, 0.76, 0.08), window: at(0.76, 1.13, -0.06) },
    rim: 0.195,
    rest: at(0.26, 0.36, -0.39),
    pedal: at(0.48, 0.37, -0.41),
    duck: { back: 0.2, down: 0.06 },
  },
  'van': {
    seats: [at(0.46, 0.92, -0.83), at(-0.62, 0.92, -0.83), at(-0.2, 0.92, -0.83)],
    door: { outside: at(1.03, 1.02, -0.5), inside: at(0.81, 1.02, -0.62), window: at(0.93, 1.55, -0.95) },
    rim: 0.205,
    rest: at(0.33, 0.54, -1.3),
    pedal: at(0.56, 0.55, -1.32),
    duck: { back: 0.1, down: 0 },
  },
  'golf-buggy': {
    seats: [at(0.27, 0.77, 0.22), at(-0.27, 0.77, 0.22)],
    // The front post of the roof, which they hold as they get in and out.
    door: { outside: at(0.55, 1.22, -0.41), inside: at(0.55, 1.22, -0.41), window: at(0.6, 1.35, 0.1) },
    rim: 0.175,
    rest: at(0.16, 0.43, -0.3),
    pedal: at(0.37, 0.44, -0.31),
    duck: { back: 0, down: 0 },
  },
};

/** 1 is the driver's side, on the right, and -1 the passenger's. */
export type Side = 1 | -1;
export const SIDES: readonly Side[] = [1, -1];
export const seatOn = (side: Side): 0 | 1 => (side > 0 ? 0 : 1);
export const doorOn = (side: Side): OpeningPart => (side > 0 ? 'door-front-right' : 'door-front-left');
/** Whether there is a door on this side to open, shut and break. */
export const hasDoor = (model: ModelName, side: Side): boolean => LOOKS[model].joints[doorOn(side)] !== undefined;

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
  /** They sit on it and not in it, with a leg on each side, and get on from either. */
  readonly astride?: boolean;
  readonly duck: { readonly back: number; readonly down: number };
}

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

const LORRY: Cabin = {
  seats: [at(0.6, 1.56, -2.45), at(-0.6, 1.56, -2.45)],
  door: { outside: at(1.19, 1.37, -2.29), inside: at(0.98, 1.5, -2.4), window: at(1.1, 1.9, -2.7) },
  rim: 0.23,
  rest: at(0.48, 1.18, -2.95),
  pedal: at(0.71, 1.19, -2.97),
  duck: { back: 0, down: 0 },
};

/** The same cab, higher up and with its nose nearer to the middle. */
const TRACTOR: Cabin = {
  seats: LORRY.seats.map(({ x, y, z }) => at(x, y + 0.22, z + 0.8)),
  door: { outside: at(1.28, 1.59, -1.49), inside: at(1.07, 1.72, -1.6), window: at(1.19, 2.12, -1.9) },
  rim: 0.23,
  rest: at(0.48, 1.4, -2.15),
  pedal: at(0.71, 1.41, -2.17),
  duck: { back: 0, down: 0 },
};

const VAN: Cabin = {
  seats: [at(0.46, 0.92, -0.83), at(-0.62, 0.92, -0.83), at(-0.2, 0.92, -0.83)],
  door: { outside: at(1.03, 1.02, -0.5), inside: at(0.81, 1.02, -0.62), window: at(0.93, 1.55, -0.95) },
  rim: 0.205,
  rest: at(0.33, 0.54, -1.3),
  pedal: at(0.56, 0.55, -1.32),
  duck: { back: 0.1, down: 0 },
};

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
  'van': VAN,
  'golf-buggy': {
    seats: [at(0.27, 0.77, 0.22), at(-0.27, 0.77, 0.22)],
    // The front post of the roof, which they hold as they get in and out.
    door: { outside: at(0.55, 1.22, -0.41), inside: at(0.55, 1.22, -0.41), window: at(0.6, 1.35, 0.1) },
    rim: 0.175,
    rest: at(0.16, 0.43, -0.3),
    pedal: at(0.37, 0.44, -0.31),
    duck: { back: 0, down: 0 },
  },
  'supermini': {
    seats: [at(0.34, 0.56, -0.02), at(-0.34, 0.56, -0.02), at(0.34, 0.6, 0.86), at(-0.34, 0.6, 0.86), at(0, 0.6, 0.86)],
    door: { outside: at(0.825, 0.87, 0.09), inside: at(0.62, 0.77, -0.07), window: at(0.7, 1.17, -0.23) },
    rim: 0.185,
    rest: at(0.22, 0.36, -0.58),
    pedal: at(0.44, 0.37, -0.59),
    duck: { back: 0.18, down: 0.06 },
  },
  'estate': {
    seats: [at(0.38, 0.54, 0.07), at(-0.38, 0.54, 0.07), at(0.38, 0.56, 0.94), at(-0.38, 0.56, 0.94), at(0, 0.56, 0.94)],
    door: { outside: at(0.925, 0.885, 0.2), inside: at(0.72, 0.785, 0.04), window: at(0.8, 1.185, -0.155) },
    rim: 0.185,
    rest: at(0.26, 0.35, -0.49),
    pedal: at(0.48, 0.36, -0.5),
    duck: { back: 0.2, down: 0.06 },
  },
  'suv': {
    seats: [at(0.4, 0.74, 0.05), at(-0.4, 0.74, 0.05), at(0.4, 0.76, 0.92), at(-0.4, 0.76, 0.92), at(0, 0.76, 0.92)],
    door: { outside: at(0.96, 1.03, 0.18), inside: at(0.755, 0.93, 0.02), window: at(0.835, 1.36, -0.175) },
    rim: 0.185,
    rest: at(0.28, 0.52, -0.51),
    pedal: at(0.5, 0.53, -0.52),
    duck: { back: 0.14, down: 0.03 },
  },
  'executive': {
    seats: [at(0.39, 0.51, 0.15), at(-0.39, 0.51, 0.15), at(0.39, 0.53, 1.02), at(-0.39, 0.53, 1.02), at(0, 0.53, 1.02)],
    door: { outside: at(0.955, 0.88, 0.29), inside: at(0.75, 0.78, 0.13), window: at(0.83, 1.18, -0.09) },
    rim: 0.185,
    rest: at(0.27, 0.34, -0.41),
    pedal: at(0.49, 0.35, -0.42),
    duck: { back: 0.2, down: 0.07 },
  },
  'sports': {
    seats: [at(0.37, 0.4, 0.35), at(-0.37, 0.4, 0.35)],
    door: { outside: at(0.915, 0.79, 0.61), inside: at(0.71, 0.69, 0.45), window: at(0.79, 1.065, 0.12) },
    rim: 0.175,
    rest: at(0.25, 0.31, -0.21),
    pedal: at(0.47, 0.32, -0.22),
    duck: { back: 0.2, down: 0.13 },
  },
  'hot-hatch': {
    seats: [at(0.36, 0.52, 0.09), at(-0.36, 0.52, 0.09), at(0.36, 0.57, 0.96), at(-0.36, 0.57, 0.96), at(0, 0.57, 0.96)],
    door: { outside: at(0.89, 0.85, 0.47), inside: at(0.685, 0.75, 0.31), window: at(0.765, 1.145, 0.01) },
    rim: 0.178,
    rest: at(0.24, 0.33, -0.47),
    pedal: at(0.46, 0.34, -0.48),
    duck: { back: 0.18, down: 0.07 },
  },
  'taxi': {
    seats: [at(0.37, 0.63, -0.09), at(-0.37, 0.63, -0.09), at(0.37, 0.64, 1.22), at(-0.37, 0.64, 1.22), at(0, 0.64, 1.22)],
    door: { outside: at(0.915, 0.965, 0.11), inside: at(0.71, 0.865, -0.05), window: at(0.79, 1.275, -0.22) },
    rim: 0.185,
    rest: at(0.25, 0.41, -0.65),
    pedal: at(0.47, 0.42, -0.66),
    duck: { back: 0.1, down: 0.0 },
  },
  'police-car': {
    seats: [at(0.38, 0.54, 0.07), at(-0.38, 0.54, 0.07), at(0.38, 0.56, 0.94), at(-0.38, 0.56, 0.94), at(0, 0.56, 0.94)],
    door: { outside: at(0.925, 0.885, 0.2), inside: at(0.72, 0.785, 0.04), window: at(0.8, 1.185, -0.155) },
    rim: 0.185,
    rest: at(0.26, 0.35, -0.49),
    pedal: at(0.48, 0.36, -0.5),
    duck: { back: 0.2, down: 0.06 },
  },
  // Nobody can sit beside the driver: that is where passengers get on.
  'bus': {
    seats: [at(0.62, 1.28, -4.2)],
    door: { outside: at(1.27, 1.24, -4.01), inside: at(1.05, 1.3, -4.1), window: at(1.2, 1.85, -4.4) },
    rim: 0.235,
    rest: at(0.5, 0.91, -4.68),
    pedal: at(0.73, 0.92, -4.7),
    duck: { back: 0, down: 0 },
  },
  'double-decker': {
    seats: [at(0.62, 1.28, -4)],
    door: { outside: at(1.27, 1.24, -3.81), inside: at(1.05, 1.3, -3.9), window: at(1.2, 1.7, -4.2) },
    rim: 0.235,
    rest: at(0.5, 0.91, -4.48),
    pedal: at(0.73, 0.92, -4.5),
    duck: { back: 0, down: 0 },
  },
  'box-lorry': LORRY,
  'flatbed': LORRY,
  'articulated-lorry': TRACTOR,
  'ambulance': VAN,
  'motorbike': {
    seats: [at(0, 0.945, 0.185)],
    door: { outside: at(0.32, 1.06, -0.2), inside: at(0.32, 1.06, -0.2), window: at(0.36, 1.3, 0.2) },
    rim: 0.32,
    // On the pegs.
    rest: at(-0.21, 0.45, 0.24),
    pedal: at(0.21, 0.45, 0.24),
    duck: { back: 0, down: 0 },
    astride: true,
  },
  // Nobody rides in it, and nobody opens it.
  'trailer': { ...LORRY, seats: [] },
};

/** 1 is the driver's side, on the right, and -1 the passenger's. */
export type Side = 1 | -1;
export const SIDES: readonly Side[] = [1, -1];
/** The seat that someone who comes from this side gets into. */
export const seatOn = (side: Side, astride = false): 0 | 1 => (side > 0 || astride ? 0 : 1);
export const doorOn = (side: Side): OpeningPart => (side > 0 ? 'door-front-right' : 'door-front-left');
/** Whether there is a door on this side to open, shut and break. */
export const hasDoor = (model: ModelName, side: Side): boolean => LOOKS[model].joints[doorOn(side)] !== undefined;

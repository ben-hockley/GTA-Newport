/** What the models do not say themselves: how their parts open, where their beams start, and what colours they come in. */
import type { Vec3 } from '../../engine/contracts.ts';

export const MODELS = [
  'hatchback', 'saloon', 'van', 'golf-buggy',
  'supermini', 'estate', 'suv', 'executive', 'sports', 'hot-hatch', 'taxi', 'police-car',
  'bus', 'double-decker', 'box-lorry', 'flatbed', 'articulated-lorry', 'trailer', 'ambulance', 'motorbike',
] as const;
export type ModelName = (typeof MODELS)[number];

/** Parts that open. Not every model has them all. The order is that of their instances in the batch. */
export const OPENING = [
  'bonnet', 'boot', 'door-front-left', 'door-front-right', 'door-rear-left', 'door-rear-right', 'door-side-left', 'door-back-left', 'door-back-right',
] as const;
export type OpeningPart = (typeof OPENING)[number];
/** Parts that can come off. */
export const BUMPERS = ['bumper-front', 'bumper-rear'] as const;
export const LOOSE = [...OPENING, ...BUMPERS] as const;
export type LoosePart = (typeof LOOSE)[number];
/** Windows, by the number that `model.ts` gives the glass of each. */
export const PANES = ['windscreen', 'rear', 'front-left', 'front-right', 'rear-left', 'rear-right'] as const;
export type Pane = (typeof PANES)[number];

/** A hinge turns the part about an axis through `at`. A slide pulls it out and then moves it. */
export type Joint =
  | { readonly kind: 'hinge'; readonly at: Vec3; readonly axis: 'x' | 'y'; readonly angle: number }
  | { readonly kind: 'slide'; readonly out: number; readonly along: number };

export type PlateStyle = 'prefix' | 'current';

export interface Look {
  readonly joints: Readonly<Partial<Record<OpeningPart, Joint>>>;
  /** The right headlight. The left one mirrors it. */
  readonly beam: Vec3;
  /**
   * `ratio` is the turn of the steering wheel for each radian that the front wheels steer. A real one is about 14, but
   * here full lock takes a third of a second, and no hands could follow that. So full lock is about 100 degrees, and the
   * hands never have to let go.
   */
  readonly steering: { readonly at: Vec3; readonly tilt: number; readonly ratio: number };
  /** The middle of the right grip of a motorbike's handlebars. Only motorbikes have it, and only one wheel on each axle. */
  readonly bars?: Vec3;
  readonly plates: PlateStyle;
  /** Their outlines from the side, as (z, y): the same as in `tools/blender/vehicles/`. Only those that can come off. */
  readonly bumpers: Readonly<Partial<Record<(typeof BUMPERS)[number], readonly (readonly [z: number, y: number])[]>>>;
  /** The windows it has, if not all. */
  readonly panes?: readonly Pane[];
  readonly colours: readonly Paint[];
}

export interface Paint {
  readonly name: string;
  readonly colour: string;
  /** 0 is a plain colour and 1 a metallic one. */
  readonly metallic: number;
  /** How common it is. */
  readonly share: number;
}

const paint = (name: string, colour: string, metallic: number, share: number): Paint => ({ name, colour, metallic, share });

const SILVER = paint('silver', '#a9adb0', 1, 5);
const GRAPHITE = paint('graphite', '#3b3f44', 1, 4);
const BLACK = paint('black', '#0a0a0b', 0, 3);
const WHITE = paint('white', '#dcdcd6', 0, 3);
const NAVY = paint('navy', '#14233f', 1, 3);

/** The green of Newport's buses, from a photograph of one. */
const NEWPORT = paint('Newport green', '#58b947', 0, 1);
const LORRY_BUMPER = [[-4.3, 0], [-3.02, 0], [-3.02, 0.7], [-3.54, 0.92], [-4.3, 0.92]] as const;

const door = (x: number, z: number, angle = 1.15): Joint => ({ kind: 'hinge', at: { x, y: 0, z }, axis: 'y', angle: x > 0 ? angle : -angle });
const lid = (y: number, z: number, angle: number): Joint => ({ kind: 'hinge', at: { x: 0, y, z }, axis: 'x', angle });

export const LOOKS: Readonly<Record<ModelName, Look>> = {
  'hatchback': {
    joints: {
      'bonnet': lid(0.93, -0.88, 0.95),
      'boot': lid(1.36, 1.45, -1.35),
      'door-front-left': door(-0.8, -0.69),
      'door-front-right': door(0.8, -0.69),
      'door-rear-left': door(-0.8, 0.31),
      'door-rear-right': door(0.8, 0.31),
    },
    beam: { x: 0.6, y: 0.68, z: -1.9 },
    steering: { at: { x: 0.36, y: 0.9, z: -0.23 }, tilt: 24, ratio: 2.8 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.4, 0], [-1.2, 0], [-1.2, 0.4], [-1.5, 0.585], [-1.66, 0.6], [-1.75, 0.725], [-2.4, 0.725]],
      'bumper-rear': [[2.4, 0], [1.2, 0], [1.2, 0.42], [1.5, 0.535], [2.4, 0.535]],
    },
    colours: [
      SILVER, GRAPHITE, BLACK, WHITE, NAVY,
      paint('flame red', '#a3130f', 0, 4), paint('sky blue', '#3f6f97', 1, 3), paint('lagoon', '#11595c', 1, 2), paint('mustard', '#b98312', 0, 1), paint('burgundy', '#4a0d16', 1, 2),
    ],
  },
  'saloon': {
    joints: {
      'bonnet': lid(0.95, -0.76, 0.9),
      'boot': lid(0.98, 1.68, -1.2),
      'door-front-left': door(-0.85, -0.65),
      'door-front-right': door(0.85, -0.65),
      'door-rear-left': door(-0.85, 0.385),
      'door-rear-right': door(0.85, 0.385),
    },
    beam: { x: 0.57, y: 0.68, z: -2.33 },
    steering: { at: { x: 0.38, y: 0.92, z: -0.14 }, tilt: 24, ratio: 2.65 },
    plates: 'prefix',
    bumpers: {
      'bumper-front': [[-2.7, 0], [-1.3, 0], [-1.3, 0.42], [-1.65, 0.565], [-2.7, 0.565]],
      'bumper-rear': [[2.7, 0], [1.3, 0], [1.3, 0.42], [1.65, 0.585], [2.7, 0.585]],
    },
    colours: [
      paint('silver', '#a3a49f', 1, 3), BLACK, NAVY,
      paint('racing green', '#0f2a1d', 1, 4), paint('maroon', '#4c1015', 1, 4), paint('champagne', '#8d8067', 1, 3), paint('steel blue', '#4b6076', 1, 3), paint('white', '#d3d1c6', 0, 2), paint('red', '#8c1713', 0, 1),
    ],
  },
  'van': {
    joints: {
      'bonnet': lid(1.17, -1.82, 0.85),
      'door-front-left': door(-0.93, -1.6),
      'door-front-right': door(0.93, -1.6),
      'door-side-left': { kind: 'slide', out: 0.075, along: 1.2 },
      'door-back-left': { kind: 'hinge', at: { x: -0.83, y: 0, z: 2.56 }, axis: 'y', angle: -1.75 },
      'door-back-right': { kind: 'hinge', at: { x: 0.83, y: 0, z: 2.56 }, axis: 'y', angle: 1.75 },
    },
    beam: { x: 0.69, y: 0.84, z: -2.55 },
    steering: { at: { x: 0.46, y: 1.17, z: -1.11 }, tilt: 38, ratio: 2.65 },
    plates: 'prefix',
    bumpers: {
      'bumper-front': [[-2.9, 0], [-1.5, 0], [-1.5, 0.5], [-1.9, 0.685], [-2.9, 0.685]],
      'bumper-rear': [[2.9, 0], [2.02, 0], [2.02, 0.52], [2.9, 0.52]],
    },
    colours: [
      { ...WHITE, share: 14 }, SILVER, NAVY, GRAPHITE,
      paint('post red', '#96150f', 0, 2), paint('depot blue', '#1c4f86', 0, 3), paint('works yellow', '#c79210', 0, 1), paint('council green', '#1d4b34', 0, 1),
    ],
  },
  // It has no doors and no lids, its bumpers are one with the wings, and there is glass only at the front.
  'golf-buggy': {
    joints: {},
    bumpers: {},
    panes: ['windscreen'],
    beam: { x: 0.32, y: 0.6, z: -1.1 },
    steering: { at: { x: 0.27, y: 1.06, z: -0.09 }, tilt: 40, ratio: 2.8 },
    // Never on a public road, so it has none to show.
    plates: 'current',
    colours: [paint('fairway green', '#0c2f2a', 1, 8), paint('ivory', '#cfcab8', 0, 2), paint('claret', '#4a0d16', 1, 1)],
  },
  'supermini': {
    joints: {
      'bonnet': lid(0.96, -1.02, 0.95),
      'boot': lid(1.41, 1.36, -1.35),
      'door-front-left': door(-0.75, -0.79),
      'door-front-right': door(0.75, -0.79),
      'door-rear-left': door(-0.75, 0.23),
      'door-rear-right': door(0.75, 0.23),
    },
    beam: { x: 0.55, y: 0.72, z: -1.7 },
    steering: { at: { x: 0.34, y: 0.94, z: -0.33 }, tilt: 24, ratio: 2.6 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.4, 0], [-1.15, 0], [-1.15, 0.4], [-1.4, 0.58], [-2.4, 0.585]],
      'bumper-rear': [[2.4, 0], [1.15, 0], [1.15, 0.42], [1.42, 0.5], [2.4, 0.5]],
    },
    colours: [
      SILVER, BLACK, WHITE,
      paint('mint', '#7fb8a4', 0, 3), paint('sherbet yellow', '#d9b63a', 0, 2), paint('cherry', '#a01722', 1, 4), paint('powder blue', '#86a9c4', 0, 3), paint('plum', '#3f1c3b', 1, 1),
    ],
  },
  'estate': {
    joints: {
      'bonnet': lid(0.965, -0.96, 0.95),
      'boot': lid(1.385, 1.9, -1.3),
      'door-front-left': door(-0.86, -0.75),
      'door-front-right': door(0.86, -0.75),
      'door-rear-left': door(-0.86, 0.34),
      'door-rear-right': door(0.86, 0.34),
    },
    beam: { x: 0.62, y: 0.69, z: -2.3 },
    steering: { at: { x: 0.38, y: 0.93, z: -0.23 }, tilt: 24, ratio: 2.7 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.8, 0], [-1.4, 0], [-1.4, 0.42], [-1.76, 0.58], [-2.8, 0.59]],
      'bumper-rear': [[2.8, 0], [1.4, 0], [1.4, 0.42], [1.8, 0.595], [2.8, 0.595]],
    },
    colours: [
      SILVER, GRAPHITE, BLACK, WHITE, NAVY,
      paint('forest', '#1c3327', 1, 2), paint('dark red', '#5a0f14', 1, 2), paint('sand', '#9a8e78', 1, 2),
    ],
  },
  'suv': {
    joints: {
      'bonnet': lid(1.125, -0.96, 0.95),
      'boot': lid(1.67, 1.95, -1.3),
      'door-front-left': door(-0.89, -0.77),
      'door-front-right': door(0.89, -0.77),
      'door-rear-left': door(-0.89, 0.32),
      'door-rear-right': door(0.89, 0.32),
    },
    beam: { x: 0.68, y: 0.89, z: -2.25 },
    steering: { at: { x: 0.4, y: 1.12, z: -0.25 }, tilt: 27, ratio: 2.75 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.8, 0], [-1.4, 0], [-1.4, 0.5], [-1.78, 0.7], [-2.8, 0.71]],
      'bumper-rear': [[2.8, 0], [1.4, 0], [1.4, 0.5], [1.78, 0.7], [2.8, 0.7]],
    },
    colours: [
      { ...BLACK, share: 4 }, { ...GRAPHITE, share: 5 }, SILVER, WHITE,
      paint('moss', '#3a4030', 1, 3), paint('copper', '#7a3a1c', 1, 2), paint('lake blue', '#1d3f58', 1, 3),
    ],
  },
  'executive': {
    joints: {
      'bonnet': lid(0.955, -0.88, 0.95),
      'boot': lid(1.0, 1.93, -1.15),
      'door-front-left': door(-0.89, -0.71),
      'door-front-right': door(0.89, -0.71),
      'door-rear-left': door(-0.89, 0.43),
      'door-rear-right': door(0.89, 0.43),
    },
    beam: { x: 0.62, y: 0.67, z: -2.42 },
    steering: { at: { x: 0.39, y: 0.9, z: -0.15 }, tilt: 24, ratio: 2.6 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.9, 0], [-1.5, 0], [-1.5, 0.42], [-1.86, 0.575], [-2.9, 0.59]],
      'bumper-rear': [[2.9, 0], [1.5, 0], [1.5, 0.42], [1.9, 0.63], [2.9, 0.645]],
    },
    colours: [
      { ...BLACK, metallic: 1, share: 7 }, { ...GRAPHITE, share: 5 }, SILVER, NAVY,
      paint('pearl', '#c9c6bc', 1, 2), paint('mulberry', '#33101c', 1, 1),
    ],
  },
  'sports': {
    joints: {
      'bonnet': lid(0.855, -0.68, 0.95),
      'boot': lid(0.925, 1.66, -1.1),
      'door-front-left': door(-0.85, -0.61),
      'door-front-right': door(0.85, -0.61),
    },
    beam: { x: 0.67, y: 0.58, z: -1.95 },
    steering: { at: { x: 0.37, y: 0.78, z: 0.04 }, tilt: 20, ratio: 2.75 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.6, 0], [-1.28, 0], [-1.28, 0.36], [-1.58, 0.48], [-2.6, 0.45]],
      'bumper-rear': [[2.6, 0], [1.28, 0], [1.28, 0.4], [1.64, 0.6], [2.6, 0.62]],
    },
    colours: [
      SILVER, BLACK,
      paint('signal red', '#b0120e', 0, 5), paint('acid yellow', '#c9b70c', 0, 2), paint('petrol', '#0d4550', 1, 3), paint('burnt orange', '#b8480e', 1, 3),
    ],
  },
  'hot-hatch': {
    joints: {
      'bonnet': lid(0.935, -0.88, 0.95),
      'boot': lid(1.33, 1.53, -1.35),
      'door-front-left': door(-0.825, -0.69),
      'door-front-right': door(0.825, -0.69),
    },
    beam: { x: 0.62, y: 0.67, z: -1.95 },
    steering: { at: { x: 0.36, y: 0.89, z: -0.21 }, tilt: 24, ratio: 2.75 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.5, 0], [-1.3, 0], [-1.3, 0.4], [-1.56, 0.56], [-2.5, 0.56]],
      'bumper-rear': [[2.5, 0], [1.3, 0], [1.3, 0.42], [1.6, 0.59], [2.5, 0.595]],
    },
    colours: [
      WHITE, BLACK,
      paint('dragon red', '#b5120d', 0, 5), paint('electric blue', '#1140a8', 1, 4), paint('lime', '#7fae1c', 1, 2),
    ],
  },
  'taxi': {
    joints: {
      'bonnet': lid(1.06, -0.96, 0.95),
      'boot': lid(1.7, 1.88, -1.3),
      'door-front-left': door(-0.84, -0.79),
      'door-front-right': door(0.84, -0.79),
      'door-rear-left': door(-0.84, 0.25),
      'door-rear-right': door(0.84, 0.25),
    },
    beam: { x: 0.595, y: 0.78, z: -2.2 },
    steering: { at: { x: 0.37, y: 1.02, z: -0.4 }, tilt: 24, ratio: 2.1 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.8, 0], [-1.45, 0], [-1.45, 0.42], [-1.8, 0.56], [-2.8, 0.56]],
      'bumper-rear': [[2.8, 0], [1.45, 0], [1.45, 0.42], [1.85, 0.59], [2.8, 0.59]],
    },
    colours: [
      { ...BLACK, share: 14 }, paint('bottle green', '#0d2a1e', 0, 1), paint('burgundy', '#3d0a12', 0, 1),
    ],
  },
  'police-car': {
    joints: {
      'bonnet': lid(0.965, -0.96, 0.95),
      'boot': lid(1.385, 1.9, -1.3),
      'door-front-left': door(-0.86, -0.75),
      'door-front-right': door(0.86, -0.75),
      'door-rear-left': door(-0.86, 0.34),
      'door-rear-right': door(0.86, 0.34),
    },
    beam: { x: 0.62, y: 0.69, z: -2.3 },
    steering: { at: { x: 0.38, y: 0.93, z: -0.23 }, tilt: 24, ratio: 2.7 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.8, 0], [-1.4, 0], [-1.4, 0.42], [-1.76, 0.58], [-2.8, 0.59]],
      'bumper-rear': [[2.8, 0], [1.4, 0], [1.4, 0.42], [1.8, 0.595], [2.8, 0.595]],
    },
    colours: [
      paint('police white', '#e2e2de', 0, 1),
    ],
  },
  // Only the driver has a door that opens. That of the passengers, on the left, is part of the body.
  'bus': {
    joints: { 'door-front-right': door(1.22, -4.88) },
    beam: { x: 0.87, y: 0.85, z: -5.4 },
    steering: { at: { x: 0.62, y: 1.54, z: -4.48 }, tilt: 40, ratio: 2.1 },
    plates: 'current',
    bumpers: { 'bumper-front': [[-6, 0], [-4.65, 0], [-4.65, 0.5], [-6, 0.5]], 'bumper-rear': [[6, 0], [4.8, 0], [4.8, 0.5], [6, 0.5]] },
    colours: [NEWPORT],
  },
  'double-decker': {
    joints: { 'door-front-right': door(1.22, -4.68) },
    beam: { x: 0.87, y: 0.85, z: -5.2 },
    steering: { at: { x: 0.62, y: 1.54, z: -4.28 }, tilt: 40, ratio: 2.1 },
    plates: 'current',
    bumpers: { 'bumper-front': [[-6, 0], [-4.45, 0], [-4.45, 0.5], [-6, 0.5]], 'bumper-rear': [[6, 0], [4.6, 0], [4.6, 0.5], [6, 0.5]] },
    colours: [NEWPORT],
  },
  'box-lorry': {
    joints: { 'door-front-left': door(-1.13, -3.55), 'door-front-right': door(1.13, -3.55) },
    beam: { x: 0.75, y: 0.74, z: -3.88 },
    steering: { at: { x: 0.6, y: 1.81, z: -2.75 }, tilt: 38, ratio: 2.2 },
    plates: 'current',
    bumpers: { 'bumper-front': LORRY_BUMPER },
    colours: [
      WHITE, NAVY,
      paint('haulage red', '#8f1511', 0, 4), paint('depot blue', '#1c4f86', 0, 4), paint('council green', '#1d4b34', 0, 2), paint('orange', '#b9540f', 0, 1),
    ],
  },
  'flatbed': {
    joints: { 'door-front-left': door(-1.13, -3.55), 'door-front-right': door(1.13, -3.55) },
    beam: { x: 0.75, y: 0.74, z: -3.88 },
    steering: { at: { x: 0.6, y: 1.81, z: -2.75 }, tilt: 38, ratio: 2.2 },
    plates: 'prefix',
    bumpers: { 'bumper-front': LORRY_BUMPER },
    colours: [
      paint('works yellow', '#c79210', 0, 4), paint('depot blue', '#1c4f86', 0, 3), paint('haulage red', '#8f1511', 0, 3), paint('council green', '#1d4b34', 0, 2),
    ],
  },
  'articulated-lorry': {
    joints: { 'door-front-left': door(-1.22, -2.75), 'door-front-right': door(1.22, -2.75) },
    beam: { x: 0.81, y: 0.74, z: -3.08 },
    steering: { at: { x: 0.6, y: 2.03, z: -1.95 }, tilt: 38, ratio: 2.2 },
    plates: 'current',
    bumpers: { 'bumper-front': [[-3.5, 0], [-2.51, 0], [-2.51, 0.7], [-2.74, 0.92], [-3.5, 0.92]] },
    colours: [
      NAVY,
      paint('haulage red', '#8f1511', 0, 5), paint('depot blue', '#1c4f86', 0, 4), paint('council green', '#1d4b34', 0, 2), paint('orange', '#b9540f', 0, 1),
    ],
  },
  // Nothing on it opens, comes off or breaks. Its words and bands have the colour of the lorry that pulls it.
  'trailer': {
    joints: {},
    beam: { x: 0, y: 1.2, z: -7.6 },
    steering: { at: { x: 0, y: 0, z: 0 }, tilt: 0, ratio: 0 },
    plates: 'current',
    bumpers: {},
    panes: [],
    colours: [NAVY],
  },
  'ambulance': {
    joints: {
      'bonnet': lid(1.17, -1.82, 0.85),
      'door-front-left': door(-0.93, -1.6),
      'door-front-right': door(0.93, -1.6),
      'door-side-left': { kind: 'slide', out: 0.075, along: 1.2 },
      'door-back-left': { kind: 'hinge', at: { x: -0.83, y: 0, z: 2.56 }, axis: 'y', angle: -1.75 },
      'door-back-right': { kind: 'hinge', at: { x: 0.83, y: 0, z: 2.56 }, axis: 'y', angle: 1.75 },
    },
    beam: { x: 0.69, y: 0.84, z: -2.55 },
    steering: { at: { x: 0.46, y: 1.17, z: -1.11 }, tilt: 38, ratio: 2.65 },
    plates: 'current',
    bumpers: {
      'bumper-front': [[-2.9, 0], [-1.5, 0], [-1.5, 0.5], [-1.9, 0.685], [-2.9, 0.685]],
      'bumper-rear': [[2.9, 0], [2.02, 0], [2.02, 0.52], [2.9, 0.52]],
    },
    colours: [paint('ambulance yellow', '#d8c81a', 0, 1)],
  },
  'motorbike': {
    joints: {},
    beam: { x: 0, y: 0.875, z: -0.62 },
    // About the fork, which leans back. The whole front turns with the wheel.
    steering: { at: { x: 0, y: 0.98, z: -0.385 }, tilt: 65, ratio: 1 },
    bars: { x: 0.32, y: 1.06, z: -0.2 },
    plates: 'current',
    bumpers: {},
    panes: [],
    colours: [
      paint('signal red', '#8c0f12', 0, 4), BLACK, paint('racing green', '#0d2f1f', 1, 2), paint('cobalt', '#12408f', 1, 2), paint('sunset orange', '#c2500c', 1, 1), SILVER,
    ],
  },
};

export const isModel = (name: string): name is ModelName => (MODELS as readonly string[]).includes(name);

/** A number from 0 to 1 that is always the same for a seed. */
export function chance(seed: number, salt: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

export function choosePaint({ colours }: Look, seed: number): Paint {
  let left = chance(seed, 1) * colours.reduce((sum, { share }) => sum + share, 0);
  for (const colour of colours) if ((left -= colour.share) < 0) return colour;
  throw new Error('There are no colours');
}

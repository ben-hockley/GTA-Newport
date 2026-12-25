/** What the models do not say themselves: how their parts open, where their beams start, and what colours they come in. */
import type { Vec3 } from '../../engine/contracts.ts';

export const MODELS = ['hatchback', 'saloon', 'van', 'golf-buggy'] as const;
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
  readonly plates: PlateStyle;
  /** Their outlines from the side, as (z, y): the same as in `tools/blender/vehicles/cars.py`. Only those that can come off. */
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

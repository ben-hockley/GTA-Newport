/**
 * Every prop: how it looks, what it weighs and what it takes to knock it over. The order gives each
 * its number, so scatter rules and overrides use names.
 */
import { Vector3 } from 'three/webgpu';
import type { Builder, P3 } from './builder.ts';
import { hedge, shrub, tree, type TreeName, TREES, tufts } from './models/plants.ts';
import * as road from './models/roadside.ts';
import * as street from './models/street.ts';
import * as works from './models/works.ts';

export type Shape =
  | { readonly box: P3; readonly at: P3 }
  /** Upright. `at` is its middle. */
  | { readonly post: readonly [radius: number, height: number]; readonly at: P3 };

export interface PropDef {
  readonly build: (b: Builder) => void;
  /** Empty for things to walk and drive through. */
  readonly solid: readonly Shape[];
  /** Left out if nothing can move it. */
  readonly breaks?: {
    /** Speed of a vehicle that knocks it over, in m/s. */
    readonly speed: number;
    /** Kilograms, once loose. */
    readonly mass: number;
    /** Damage from bullets and explosions that breaks it. */
    readonly health: number;
    /** Flies apart instead of falling over. */
    readonly shatters?: boolean;
    /** Breaking it is a crime. */
    readonly crime?: boolean;
  };
  /** Colours to pick from. Multiplies the parts that take a tint. */
  readonly tints?: readonly string[];
  /** Furthest distance it is drawn at, in metres. Worked out from its size if left out. */
  readonly range?: number;
  /** Radius of the ground it needs. Worked out from `solid` if left out. */
  readonly footprint?: number;
}

const box = (w: number, h: number, d: number, at: P3 = [0, h / 2, 0]): Shape => ({ box: [w, h, d], at });
const post = (radius: number, height: number, at: P3 = [0, height / 2, 0]): Shape => ({ post: [radius, height], at });

const COLUMN = { speed: 9, mass: 110, health: 400, crime: true } as const;
const SIGN = { speed: 5, mass: 22, health: 120, crime: true } as const;
const FENCE = { speed: 5, mass: 35, health: 120, crime: true } as const;
const LIGHT = { speed: 1.5, mass: 9, health: 40 } as const;

const PAINTS = ['#ffffff', '#c9cfd0', '#e0d8c8'] as const;
const WHEELIE = ['#23402f', '#23402f', '#20262a', '#2b3a52', '#5a4530'] as const;

type Signs = Parameters<typeof road.signPost>[2];
const sign = (height: number, signs: Signs): PropDef => ({
  build: (b) => { road.signPost(b, height, signs); },
  solid: [post(0.04, height)],
  breaks: SIGN,
});
const fence = (build: (b: Builder) => void, height: number, breaks: PropDef['breaks'] = FENCE, tints?: readonly string[]): PropDef => ({
  build,
  solid: [box(2, height, 0.12)],
  breaks,
  footprint: 0.15,
  ...(tints ? { tints } : {}),
});

const trees = Object.fromEntries(
  (Object.keys(TREES) as TreeName[]).map((name, row): [TreeName, PropDef] => {
    const shape = TREES[name];
    return [name, {
      build: (b) => { tree(b, shape, row); },
      solid: [post(shape.trunk, 3)],
      range: 900,
      footprint: Math.max(0.4, shape.trunk * 1.5),
    }];
  }),
) as Record<TreeName, PropDef>;

const plant = (build: (b: Builder) => void, range: number, footprint: number): PropDef => ({ build, solid: [], range, footprint });

export const PROPS = {
  // Lighting
  'lamp-street': { build: (b) => { road.lampColumn(b, 6, 0.9); }, solid: [post(0.08, 6)], breaks: COLUMN, range: 420 },
  'lamp-road': { build: (b) => { road.lampColumn(b, 9.5, 1.7); }, solid: [post(0.09, 9.5)], breaks: COLUMN, range: 550 },
  'lamp-road-double': { build: (b) => { road.lampColumn(b, 9.5, 1.7, 2); }, solid: [post(0.09, 9.5)], breaks: COLUMN, range: 550 },
  'lamp-heritage': { build: road.lampHeritage, solid: [post(0.12, 4.4)], breaks: { ...COLUMN, speed: 10, mass: 160 }, range: 320 },
  // Traffic
  signal: { build: road.signal, solid: [post(0.06, 3.4)], breaks: { ...COLUMN, speed: 7, mass: 60 }, range: 260 },
  'signal-crossing': { build: road.signalCrossing, solid: [post(0.06, 3.4)], breaks: { ...COLUMN, speed: 7, mass: 60 }, range: 260 },
  belisha: { build: road.belisha, solid: [post(0.05, 2.9)], breaks: { ...COLUMN, speed: 6, mass: 40 }, range: 260 },
  'bollard-iron': { build: road.bollardIron, solid: [post(0.1, 1)], breaks: { speed: 11, mass: 45, health: 600, crime: true }, tints: ['#ffffff', '#6fa58c'] },
  'bollard-steel': { build: road.bollardSteel, solid: [post(0.06, 0.95)], breaks: { speed: 11, mass: 25, health: 600, crime: true } },
  'bollard-island': { build: road.bollardIsland, solid: [box(0.4, 0.85, 0.24)], breaks: { speed: 3, mass: 12, health: 60, crime: true } },
  // Signs
  'sign-20': sign(2.75, [['limit-20', 'circle', 0.6, 0.6]]),
  'sign-30': sign(2.75, [['limit-30', 'circle', 0.6, 0.6]]),
  'sign-40': sign(2.75, [['limit-40', 'circle', 0.6, 0.6]]),
  'sign-zone-20': sign(2.75, [['zone-20', 'board', 0.55, 0.77]]),
  'sign-no-entry': sign(2.75, [['no-entry', 'circle', 0.6, 0.6]]),
  'sign-give-way': sign(2.7, [['give-way', 'give-way', 0.75, 0.75]]),
  'sign-stop': sign(2.7, [['stop', 'octagon', 0.72, 0.72]]),
  'sign-ahead': sign(2.75, [['ahead-only', 'circle', 0.6, 0.6]]),
  'sign-no-left': sign(2.75, [['no-left', 'circle', 0.6, 0.6]]),
  'sign-one-way': sign(2.7, [['one-way', 'board', 0.9, 0.3]]),
  'sign-no-waiting': sign(2.4, [['no-waiting', 'circle', 0.4, 0.4]]),
  'sign-cycles': sign(2.6, [['cycles', 'circle', 0.45, 0.45], ['bilingual', 'board', 0.45, 0.22]]),
  'sign-bus-lane': sign(2.75, [['bus-lane', 'board', 0.7, 0.7]]),
  'sign-parking': sign(2.6, [['parking', 'board', 0.42, 0.59]]),
  'sign-roundabout': sign(2.9, [['warn-roundabout', 'triangle', 0.75, 0.75]]),
  'sign-children': sign(2.9, [['warn-children', 'triangle', 0.75, 0.75], ['limit-20', 'circle', 0.45, 0.45]]),
  'sign-humps': sign(2.8, [['warn-humps', 'triangle', 0.7, 0.7]]),
  'sign-direction-1': { build: (b) => { road.directionSign(b, 'direction-1'); }, solid: [post(0.06, 3.5, [-0.95, 1.75, 0.07]), post(0.06, 3.5, [0.95, 1.75, 0.07])], breaks: { ...SIGN, speed: 9, mass: 90 }, range: 380 },
  'sign-direction-2': { build: (b) => { road.directionSign(b, 'direction-2'); }, solid: [post(0.06, 3.5, [-0.95, 1.75, 0.07]), post(0.06, 3.5, [0.95, 1.75, 0.07])], breaks: { ...SIGN, speed: 9, mass: 90 }, range: 380 },
  'finger-post': { build: road.fingerPost, solid: [post(0.09, 3)], breaks: { ...COLUMN, mass: 80 } },
  'plate-high-street': { build: (b) => { road.namePlate(b, 'plate-1'); }, solid: [box(1.24, 0.75, 0.08)], breaks: SIGN },
  'plate-commercial-street': { build: (b) => { road.namePlate(b, 'plate-2'); }, solid: [box(1.24, 0.75, 0.08)], breaks: SIGN },
  'plate-chepstow-road': { build: (b) => { road.namePlate(b, 'plate-3'); }, solid: [box(1.24, 0.75, 0.08)], breaks: SIGN },
  'plate-commercial-road': { build: (b) => { road.namePlate(b, 'plate-4'); }, solid: [box(1.24, 0.75, 0.08)], breaks: SIGN },
  // Railings and fences, each 2 m long
  'guard-rail': fence(road.guardRail, 1.1, { ...FENCE, speed: 7, mass: 40 }),
  'railing-iron': fence(road.ironRailing, 1.35, { ...FENCE, speed: 10, mass: 90 }, ['#ffffff', '#6fa58c']),
  'fence-timber': fence(road.timberFence, 1.8, { ...FENCE, speed: 4, mass: 45 }, PAINTS),
  'fence-palisade': fence(road.palisade, 2.2, { ...FENCE, speed: 9, mass: 70 }, ['#ffffff', '#5f8f78']),
  /** One leaf of a park gate. Two close an opening of 3.6 m. */
  'gate-iron': { ...fence(road.ironGate, 2.3, { speed: 5, mass: 95, health: 400, crime: true }), solid: [box(1.76, 2.3, 0.1)] },
  'knee-rail': fence(road.kneeRail, 0.55, { ...FENCE, speed: 4, mass: 30 }),
  // Pavement
  'bin-litter': { build: street.litterBin, solid: [post(0.26, 1.1)], breaks: { speed: 4, mass: 45, health: 120, crime: true }, tints: ['#ffffff', '#6fa58c'] },
  'bin-post': { build: street.postBin, solid: [box(0.36, 1.05, 0.34, [0, 0.53, -0.17])], breaks: { ...LIGHT, speed: 3, mass: 12, crime: true }, tints: ['#ffffff', '#8b8f92'] },
  'bin-twin': { build: street.twinBin, solid: [box(1.18, 1.18, 0.54)], breaks: { speed: 6, mass: 95, health: 250, crime: true } },
  'bin-wheelie': { build: (b) => { street.wheelieBin(b); }, solid: [box(0.54, 1.02, 0.66)], breaks: { speed: 1.5, mass: 22, health: 60 }, tints: WHEELIE },
  'bin-wheelie-full': { build: (b) => { street.wheelieBin(b, true); }, solid: [box(0.54, 1.02, 0.66)], breaks: { speed: 1.5, mass: 35, health: 60 }, tints: WHEELIE },
  'bin-shop': { build: street.eurobin, solid: [box(1.32, 1.3, 1.06)], breaks: { speed: 3, mass: 110, health: 200 }, tints: ['#23402f', '#2b3a52', '#4a4f52'] },
  'bottle-bank': { build: street.bottleBank, solid: [post(0.65, 1.65)], breaks: { speed: 7, mass: 260, health: 500, crime: true }, tints: ['#ffffff', '#c98a50'] },
  'grit-bin': { build: street.gritBin, solid: [box(1.05, 0.74, 0.7)], breaks: { speed: 5, mass: 190, health: 250, crime: true } },
  'bench-timber': { build: street.benchTimber, solid: [box(1.8, 0.45, 0.55), box(1.8, 0.45, 0.1, [0, 0.66, 0.25])], breaks: { speed: 7, mass: 70, health: 250, crime: true }, tints: PAINTS },
  'bench-steel': { build: street.benchSteel, solid: [box(1.75, 0.45, 0.5), box(1.75, 0.45, 0.1, [0, 0.66, 0.27])], breaks: { speed: 7, mass: 80, health: 250, crime: true } },
  'bench-stone': { build: street.benchStone, solid: [box(1.9, 0.44, 0.5)] },
  'bus-shelter': { build: street.busShelter, solid: [box(3.7, 0.12, 0.08, [0, 2.4, 0]), box(0.1, 2.4, 0.1, [1.8, 1.2, 0.67]), box(0.1, 2.4, 0.1, [0, 1.2, 0.67]), box(0.14, 2.3, 1.2, [-1.8, 1.15, 0.1]), box(0.1, 2.4, 0.1, [1.8, 1.2, -0.42]), box(2.2, 0.5, 0.26, [-0.5, 0.27, 0.42])], range: 260, footprint: 0.85 },
  'bus-shelter-glass': { build: street.shelterGlass, solid: [box(3.55, 2, 0.04, [0, 1.24, 0.675]), box(0.04, 2, 1, [1.8, 1.24, 0.12])], breaks: { speed: 2, mass: 30, health: 15, shatters: true, crime: true }, range: 160, footprint: 0.85 },
  'bus-flag': { build: street.busFlag, solid: [post(0.04, 2.9)], breaks: SIGN },
  'phone-box': { build: street.phoneBox, solid: [box(0.94, 2.5, 0.94)], breaks: { speed: 11, mass: 450, health: 700, crime: true }, range: 220 },
  'phone-kiosk': { build: street.phoneKiosk, solid: [box(0.95, 2.25, 0.9)], breaks: { speed: 8, mass: 160, health: 350, crime: true } },
  'post-box': { build: street.postBox, solid: [post(0.27, 1.5)], breaks: { speed: 13, mass: 320, health: 900, crime: true } },
  'cabinet-green': { build: street.cabinetWide, solid: [box(1.26, 1.25, 0.44)], breaks: { speed: 7, mass: 120, health: 300, crime: true }, tints: ['#ffffff', '#cfd6cf'] },
  'cabinet-power': { build: street.cabinetPower, solid: [box(0.64, 1.3, 0.4)], breaks: { speed: 7, mass: 90, health: 300, crime: true } },
  'pay-machine': { build: street.payMachine, solid: [box(0.38, 1.65, 0.34)], breaks: { speed: 7, mass: 120, health: 300, crime: true } },
  'info-board': { build: street.infoBoard, solid: [box(1.05, 1.95, 0.08, [0, 0.98, 0])], breaks: { ...SIGN, speed: 6, mass: 50 } },
  'cycle-stand': { build: road.cycleStand, solid: [box(0.76, 0.76, 0.06)], breaks: { speed: 8, mass: 14, health: 200, crime: true } },
  'aboard-breakfast': { build: (b) => { street.aBoard(b, 'aboard-1'); }, solid: [box(0.62, 1, 0.5)], breaks: LIGHT },
  'aboard-phones': { build: (b) => { street.aBoard(b, 'aboard-2'); }, solid: [box(0.62, 1, 0.5)], breaks: LIGHT },
  'aboard-barber': { build: (b) => { street.aBoard(b, 'aboard-3'); }, solid: [box(0.62, 1, 0.5)], breaks: LIGHT },
  planter: { build: (b) => { street.planter(b); shrub(b, 0.52, ['hedge-1', 'hedge-2'], '#c6c9ae', 40, 0.42); }, solid: [post(0.6, 0.58)], breaks: { speed: 9, mass: 380, health: 900, crime: true } },
  'planter-box': { build: (b) => { street.planterBox(b); tufts(b, ['stalks', 'grass'], 9, [1.2, 0, 0.3], 0.62, '#cfd0b2', 17, 0.46); }, solid: [box(1.52, 0.62, 0.6)], breaks: { speed: 7, mass: 160, health: 250, crime: true }, tints: PAINTS },
  // Rubbish and yards
  'bin-bag': { build: (b) => { street.binBag(b, 0); }, solid: [post(0.26, 0.45)], breaks: { ...LIGHT, speed: 0.5 } },
  'bin-bag-blue': { build: (b) => { street.binBag(b, 1); }, solid: [post(0.26, 0.45)], breaks: { ...LIGHT, speed: 0.5 } },
  cardboard: { build: street.cardboard, solid: [box(0.5, 0.5, 0.4)], breaks: { ...LIGHT, speed: 0.5, mass: 3 } },
  crates: { build: street.milkCrates, solid: [box(0.36, 0.82, 0.36)], breaks: { ...LIGHT, mass: 6 }, tints: ['#2d5f8a', '#7f2a2a', '#3b3f42'] },
  trolley: { build: street.trolley, solid: [box(0.52, 0.95, 0.95)], breaks: { ...LIGHT, mass: 25 } },
  tyres: { build: works.tyres, solid: [post(0.33, 0.57)], breaks: { ...LIGHT, speed: 2, mass: 28 } },
  'oil-drum': { build: works.oilDrum, solid: [post(0.3, 0.88)], breaks: { speed: 2, mass: 30, health: 80 }, tints: ['#3f5f7a', '#6d3a2a', '#5d6a55'] },
  pallets: { build: works.pallets, solid: [box(1.2, 0.58, 1)], breaks: { speed: 3, mass: 70, health: 120 } },
  'cable-drum': { build: works.cableDrum, solid: [post(0.6, 0.75)], breaks: { speed: 4, mass: 90, health: 200 } },
  'gas-bottles': { build: works.gasBottles, solid: [box(0.62, 0.75, 0.6, [0, 0.38, -0.08])], breaks: { speed: 3, mass: 60, health: 120 } },
  // Works
  cone: { build: works.cone, solid: [post(0.15, 0.72)], breaks: { ...LIGHT, speed: 0.5, mass: 4 } },
  barrier: { build: works.barrier, solid: [box(1.95, 1.05, 0.1)], breaks: { ...LIGHT, mass: 12 } },
  'barrier-water': { build: works.waterBarrier, solid: [box(1.46, 0.8, 0.45)], breaks: { speed: 5, mass: 180, health: 300 }, tints: ['#a53322', '#c9c9c4'] },
  'barrier-concrete': { build: road.concreteBarrier, solid: [box(2.4, 0.81, 0.5)] },
  'works-sign': { build: (b) => { works.worksSign(b, 'warn-works'); }, solid: [box(0.72, 1, 0.5, [0, 0.5, 0.15])], breaks: { ...LIGHT, mass: 14 } },
  'works-closed': { build: (b) => { works.worksSign(b, 'closed'); }, solid: [box(1.05, 0.75, 0.5, [0, 0.38, 0.15])], breaks: { ...LIGHT, mass: 14 } },
  'works-footway': { build: (b) => { works.worksSign(b, 'footway'); }, solid: [box(0.75, 0.75, 0.5, [0, 0.38, 0.15])], breaks: { ...LIGHT, mass: 14 } },
  skip: { build: works.skip, solid: [box(3.2, 1.2, 1.8)], tints: ['#ffffff', '#6f93b8'], range: 260, footprint: 1.1 },
  scaffold: { build: works.scaffold, solid: [post(0.05, 5.4, [-1.2, 2.7, -0.625]), post(0.05, 5.4, [1.2, 2.7, -0.625]), post(0.05, 5.4, [-1.2, 2.7, 0.625]), post(0.05, 5.4, [1.2, 2.7, 0.625]), box(2.4, 0.06, 1.2, [0, 2.2, 0]), box(2.4, 0.06, 1.2, [0, 4.3, 0])], range: 300, footprint: 0.8 },
  'fence-site': fence(works.siteFence, 1.95, { speed: 3, mass: 40, health: 100 }),
  'sand-bag': { build: works.sandBag, solid: [box(1.05, 0.9, 1.05)], breaks: { speed: 8, mass: 600, health: 900 } },
  // Planting
  ...trees,
  'hedge-low': { build: (b) => { hedge(b, 0.95); }, solid: [box(2, 0.9, 0.5)], range: 260, footprint: 0.35 },
  'hedge-tall': { build: (b) => { hedge(b, 1.75); }, solid: [box(2, 1.65, 0.5)], range: 320, footprint: 0.35 },
  /** The hedges of a formal garden, which a car goes through. */
  'hedge-box': { build: (b) => { hedge(b, 0.72); }, solid: [box(2, 0.68, 0.5)], breaks: { speed: 3, mass: 55, health: 300, crime: true }, range: 220, footprint: 0.35 },
  'hedge-yew': { build: (b) => { hedge(b, 1.9); }, solid: [box(2, 1.8, 0.5)], breaks: { speed: 5, mass: 130, health: 600, crime: true }, range: 300, footprint: 0.35 },
  shrub: plant((b) => { shrub(b, 0.8, ['hedge-1', 'hedge-2', 'lime-1'], '#bcc2a4', 77); }, 200, 0.6),
  ivy: plant((b) => { shrub(b, 0.55, ['ivy'], '#b4b99c', 91); }, 120, 0.4),
  grass: plant((b) => { tufts(b, ['grass'], 11, [1.1, 0, 1.1], 0.34, '#c3c6a2', 5); }, 60, 0.1),
  'grass-long': plant((b) => { tufts(b, ['grass', 'stalks', 'stalks'], 12, [1.2, 0, 1.2], 0.72, '#d2cda6', 6); }, 100, 0.1),
  weeds: plant((b) => { tufts(b, ['plantain', 'grass'], 5, [0.5, 0, 0.2], 0.24, '#bcc49c', 7); }, 45, 0.1),
  'weeds-tall': plant((b) => { tufts(b, ['stalks', 'plantain', 'grass'], 7, [0.7, 0, 0.25], 0.5, '#c6c79f', 9); }, 70, 0.1),
  // Used by the game itself, never scattered
  shard: { build: (b) => { b.pane('#c6d6d2').at([0, 0, 0], () => { b.face([[-0.09, -0.07], [0.1, -0.05], [0.02, 0.11]].map(([x = 0, y = 0]) => new Vector3(x, y, 0))); }); }, solid: [], range: 60 },
} as const satisfies Record<string, PropDef>;

export type PropName = keyof typeof PROPS;
export const PROP_NAMES = Object.keys(PROPS) as PropName[];
export const PROP_LIST: readonly PropDef[] = Object.values(PROPS);
const NUMBERS = new Map(PROP_NAMES.map((name, i) => [name, i]));

/** The number that stands for a prop in the arrays. */
export function propNumber(name: PropName): number {
  const number = NUMBERS.get(name);
  if (number === undefined) throw new Error(`There is no prop called ${name}`);
  return number;
}

/** Radius of the ground a prop stands on. */
export function footprintOf({ solid, footprint }: PropDef): number {
  if (footprint !== undefined) return footprint;
  return Math.max(0.1, ...solid.map((shape) => {
    const reach = Math.hypot(shape.at[0], shape.at[2]);
    return reach + ('box' in shape ? Math.max(shape.box[0], shape.box[2]) / 2 : shape.post[0]);
  }));
}

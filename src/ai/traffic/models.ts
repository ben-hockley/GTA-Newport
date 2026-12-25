/// <reference types="vite/client" />
/** What drivers know about their vehicle, from `data/handling/`, and which model stands for each kind of traffic. */
import spawns from '../../../data/vehicle-spawns.json';

interface HandlingFile {
  readonly mass: number;
  readonly size: { readonly length: number; readonly width: number; readonly height: number };
  readonly wheelbase: number;
  readonly wheelRadius: number;
  readonly shift?: number;
  readonly hitch?: { readonly z: number; readonly load: number; readonly trailer?: string };
  readonly brakes: { readonly torque: number };
  readonly steering: { readonly lock: number; readonly slip: number };
  readonly tyres: { readonly grip: { readonly front: number }; readonly peakSlip: number };
}

export interface Size {
  readonly length: number;
  readonly width: number;
  readonly height: number;
  readonly wheelbase: number;
  /** From its middle to its tail, or to that of its trailer. */
  readonly back: number;
  /** How far the middle of its body lies behind that of its axles. */
  readonly shift: number;
  /** Deceleration with the pedal on the floor, in m/s². */
  readonly braking: number;
  /** Furthest that the front wheels turn, in radians, and what limits them at speed: see `#steer` in `vehicle.ts`. */
  readonly lock: number;
  readonly bend: number;
  readonly slip: number;
}

const files = import.meta.glob<HandlingFile>('../../../data/handling/*.json', { eager: true, import: 'default' });

const HANDLING = new Map(Object.entries(files).map(([path, file]) => [path.replace(/^.*\/|\.json$/g, ''), file]));

export const SIZES: ReadonlyMap<string, Size> = new Map(
  Array.from(HANDLING, ([model, { mass, size, wheelbase, wheelRadius, brakes, steering, tyres, hitch, shift = 0 }]) => {
    const trailer = HANDLING.get(hitch?.trailer ?? '');
    const force = brakes.torque / wheelRadius + (trailer ? trailer.brakes.torque / trailer.wheelRadius : 0);
    return [model, {
      ...size,
      wheelbase,
      shift,
      back: trailer ? (hitch?.z ?? 0) - (trailer.hitch?.z ?? 0) + (trailer.shift ?? 0) + trailer.size.length / 2 : size.length / 2,
      braking: force / (mass + (trailer?.mass ?? 0)),
      lock: (steering.lock * Math.PI) / 180,
      bend: wheelbase * tyres.grip.front * 9.81,
      slip: ((tyres.peakSlip * Math.PI) / 180) * steering.slip,
    }];
  }),
);

/** Too long for bays, side streets and sharp corners. */
export const isLong = (size: Size | undefined): boolean => size !== undefined && size.length / 2 + size.back > 6.5;
/** Where those go: roads with at least this limit, in m/s. */
export const MAIN_ROAD = 12;

type Weights = Readonly<Record<string, number>>;
/** The kinds in `data/map/districts.json`, and how often each model stands for them. */
const KINDS: Readonly<Record<string, Weights>> = spawns.traffic;

/** These keep to private ground, or belong to others: the police drive their own, and a trailer comes with its lorry. */
const OFF_ROAD: readonly string[] = ['golf-buggy', 'police-car', 'trailer'];

export const roadModels = (models: readonly string[]): string[] => models.filter((name) => !OFF_ROAD.includes(name));

/** One of those that exist, by weight. `pick` is from 0 to 1. */
function choose(weights: Weights, models: readonly string[], pick: number): string | undefined {
  let total = 0;
  for (const name in weights) if (models.includes(name)) total += weights[name] ?? 0;
  let left = pick * total;
  let last: string | undefined;
  for (const name in weights) {
    if (!models.includes(name)) continue;
    last = name;
    if ((left -= weights[name] ?? 0) < 0) return name;
  }
  return last;
}

/** The model for a kind of vehicle. */
export const modelFor = (kind: string, models: readonly string[], pick: number): string =>
  choose(KINDS[kind] ?? { [kind]: 1 }, models, pick) ?? models[0] ?? 'hatchback';

/** The model that stands in a bay beside a road. */
export const parkedModel = (models: readonly string[], pick: number): string => choose(spawns.kerbside, models, pick) ?? models[0] ?? 'hatchback';

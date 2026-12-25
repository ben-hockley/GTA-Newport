/// <reference types="vite/client" />
/** What drivers know about their vehicle, from `data/handling/`, and which model stands for each kind of traffic. */

interface HandlingFile {
  readonly mass: number;
  readonly size: { readonly length: number; readonly width: number; readonly height: number };
  readonly wheelbase: number;
  readonly wheelRadius: number;
  readonly brakes: { readonly torque: number };
  readonly steering: { readonly lock: number; readonly slip: number };
  readonly tyres: { readonly grip: { readonly front: number }; readonly peakSlip: number };
}

export interface Size {
  readonly length: number;
  readonly width: number;
  readonly height: number;
  readonly wheelbase: number;
  /** Deceleration with the pedal on the floor, in m/s². */
  readonly braking: number;
  /** Furthest that the front wheels turn, in radians, and what limits them at speed: see `#steer` in `vehicle.ts`. */
  readonly lock: number;
  readonly bend: number;
  readonly slip: number;
}

const files = import.meta.glob<HandlingFile>('../../../data/handling/*.json', { eager: true, import: 'default' });

export const SIZES: ReadonlyMap<string, Size> = new Map(
  Object.entries(files).map(([path, { mass, size, wheelbase, wheelRadius, brakes, steering, tyres }]) => [
    path.replace(/^.*\/|\.json$/g, ''),
    {
      ...size,
      wheelbase,
      braking: brakes.torque / wheelRadius / mass,
      lock: (steering.lock * Math.PI) / 180,
      bend: wheelbase * tyres.grip.front * 9.81,
      slip: ((tyres.peakSlip * Math.PI) / 180) * steering.slip,
    },
  ]),
);

/** The kinds in `data/map/districts.json`, and the models that will do, best first. New models need no change here if named after the kind. */
const STAND_INS: Readonly<Record<string, readonly string[]>> = {
  'small-car': ['hatchback'],
  taxi: ['saloon'],
  'luxury-car': ['saloon'],
  bus: ['van'],
  lorry: ['van'],
  ambulance: ['van'],
  tractor: ['van'],
  motorbike: ['hatchback'],
  'golf-buggy': ['hatchback'],
};

/** These keep to private ground. */
const OFF_ROAD: readonly string[] = ['golf-buggy'];

export const roadModels = (models: readonly string[]): string[] => models.filter((name) => !OFF_ROAD.includes(name));

/** The model for a kind of vehicle, out of those that exist. */
export function modelFor(kind: string, models: readonly string[]): string {
  const found = [kind, ...(STAND_INS[kind] ?? [])].find((name) => models.includes(name));
  return found ?? models[0] ?? 'hatchback';
}

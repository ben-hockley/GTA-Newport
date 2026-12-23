/** Changes that districts make by hand, from `data/districts/<id>/props.json`. See `docs/props.md`. */
import { type PropName, PROPS } from './catalogue.ts';
import type { Placement } from './field.ts';

export interface DistrictProps {
  /** Circles to empty before adding. `props` limits it to some kinds. */
  clear?: readonly { x: number; z: number; radius: number; props?: readonly PropName[] }[];
  /** Props to add. Turns are in degrees here, clockwise seen from above; 0 faces north. */
  add?: readonly (Omit<Placement, 'turn'> & { turn: number })[];
}

const FILES = import.meta.glob<DistrictProps>('../../../data/districts/*/props.json', { import: 'default' });

/** Says what is wrong with a district's file, or gives it back. */
export function checked(file: DistrictProps, name: string): DistrictProps {
  const known = (prop: string): void => {
    if (!(prop in PROPS)) throw new Error(`${name}: there is no prop called ${prop}`);
  };
  file.clear?.forEach(({ x, z, radius, props }) => {
    if (![x, z, radius].every(Number.isFinite)) throw new Error(`${name}: each circle to clear needs x, z and radius`);
    props?.forEach(known);
  });
  file.add?.forEach(({ prop, x, z, turn }) => {
    known(prop);
    if (![x, z, turn].every(Number.isFinite)) throw new Error(`${name}: ${prop} needs x, z and turn`);
  });
  return file;
}

export async function loadDistricts(): Promise<DistrictProps[]> {
  return Promise.all(Object.entries(FILES).map(async ([name, load]) => checked(await load(), name)));
}

/** What the rules placed, with the districts' changes made to it. */
export function override<T extends Placement>(placed: readonly T[], files: readonly DistrictProps[]): (T | Placement)[] {
  const circles = files.flatMap(({ clear = [] }) => clear);
  const kept = placed.filter(({ prop, x, z }) => !circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius && (!c.props || c.props.includes(prop))));
  const added = files.flatMap(({ add = [] }) => add.map((item): Placement => ({ ...item, turn: (-item.turn * Math.PI) / 180 })));
  return [...kept, ...added];
}

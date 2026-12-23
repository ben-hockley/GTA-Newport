import { type Batches, Builder, type Level } from './builder.ts';
import { Design } from './design.ts';
import type { Kit } from './kit.ts';
import type { Look } from './looks.ts';
import type { BuildingStyle, LitWindow, Plot, Solid } from './plot.ts';
import { mix, Random } from './random.ts';
import { civicStone } from './styles/civic.ts';
import { highStreet } from './styles/high-street.ts';
import { industrialShed, warehouse } from './styles/industrial.ts';
import { concreteBlock, modernRetail } from './styles/modern.ts';
import { semiDetached } from './styles/semi.ts';
import { bayTerrace, victorianTerrace } from './styles/terrace.ts';

const STYLES: Record<BuildingStyle, (design: Design) => void> = {
  'victorian-terrace': victorianTerrace,
  'bay-terrace': bayTerrace,
  'high-street': highStreet,
  'concrete-block': concreteBlock,
  'modern-retail': modernRetail,
  warehouse,
  'industrial-shed': industrialShed,
  'semi-detached': semiDetached,
  'civic-stone': civicStone,
};

/**
 * One building at one level of detail, in its own axes: x runs from 0 at its left end, as seen from the
 * street, y up from the ground, and z from 0 at the front wall to minus its depth.
 */
export interface Building {
  plot: Plot;
  level: Level;
  /** Triangles by material. */
  batches: Batches;
  /** The night-light mask: every window, with when it is lit. In the building's axes. */
  windows: LitWindow[];
  /** What bodies bump into. The same at every level. */
  solids: Solid[];
  /** What a passer-by would notice, for telling neighbours apart. */
  features: ReadonlyMap<string, string>;
  /** The names over its doors, as ids in signs.json. */
  signs: ReadonlySet<string>;
}

/** The same plot always gives the same building, and its levels match each other. */
export function generateBuilding(plot: Plot, level: Level, kit: Kit): Building {
  const look: Look = {};
  const features = new Map<string, string>();
  const slide = new Random(mix(plot.seed, 4)).between(0, 50);
  const builder = new Builder(level, kit, look, slide);
  STYLES[plot.style](new Design(plot, builder, look, features));
  const { batches, windows, solids, signs } = builder;
  return { plot, level, batches, windows, solids, features, signs };
}

/** How many features of two buildings differ. */
export function differences(a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): number {
  return [...new Set([...a.keys(), ...b.keys()])].filter((key) => a.get(key) !== b.get(key)).length;
}

export function triangles(batches: Batches): number {
  let sum = 0;
  for (const { index } of batches.values()) sum += index.length / 3;
  return sum;
}

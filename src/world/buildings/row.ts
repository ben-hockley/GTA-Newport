import { type Building, differences, generateBuilding } from './generate.ts';
import type { BuildingStyle, Plot } from './plot.ts';
import { mix, Random } from './random.ts';
import { chooseSign } from './signs.ts';

export interface RowOptions {
  /** Ends of the line that the front walls stand on, from left to right as seen from the street. */
  from: readonly [x: number, z: number];
  to: readonly [x: number, z: number];
  /** One style, or several with their weights. */
  style: BuildingStyle | readonly (readonly [BuildingStyle, number])[];
  seed: number;
  /** Narrowest and widest plot. Every house of a terrace gets the same width. */
  width?: readonly [number, number];
  depth?: number;
  /** Height of the ground. */
  ground?: (x: number, z: number) => number;
  wear?: number;
  storeys?: number;
  /** Shop names already used nearby, such as across the street. This row avoids them and adds its own. */
  names?: Set<string>;
}

const WIDTHS: Record<BuildingStyle, readonly [number, number]> = {
  'victorian-terrace': [4.4, 5.2],
  'bay-terrace': [5.6, 6.4],
  'high-street': [5.4, 8.5],
  'concrete-block': [16, 28],
  'modern-retail': [14, 30],
  warehouse: [12, 18],
  'industrial-shed': [18, 32],
  'semi-detached': [13.5, 15.5],
  'civic-stone': [16, 24],
};
const DEPTHS: Record<BuildingStyle, number> = {
  'victorian-terrace': 7.6,
  'bay-terrace': 8.6,
  'high-street': 11,
  'concrete-block': 14,
  'modern-retail': 22,
  warehouse: 20,
  'industrial-shed': 32,
  'semi-detached': 8.2,
  'civic-stone': 16,
};
/** Free ground beside each building. 0 means that they touch. */
const GAPS: Record<BuildingStyle, number> = {
  'victorian-terrace': 0,
  'bay-terrace': 0,
  'high-street': 0,
  'concrete-block': 0,
  'modern-retail': 0,
  warehouse: 1.2,
  'industrial-shed': 5,
  'semi-detached': 3.2,
  'civic-stone': 0,
};
/** How many visible things neighbours must differ in, at least. */
export const LEAST_DIFFERENCES = 3;

const NO_KIT = new Map<never, never>();

/** Doors are at eye level, so a second one of the same kind and colour is noticed at once. */
function alike(before: Building | undefined, { features }: Building): boolean {
  if (!before) return false;
  const door = (from: Building['features']): string => `${from.get('door') ?? ''} ${from.get('door type') ?? ''}`;
  return differences(before.features, features) < LEAST_DIFFERENCES || (features.has('door') && door(before.features) === door(features));
}

const repeats = ({ signs }: Building, names: ReadonlySet<string>, own?: string): boolean => [...signs].some((sign) => sign !== own && names.has(sign));

/** Fills one side of a street. No two neighbours look the same, and no two shops share a name. */
export function buildingRow({ from, to, style, seed, width, depth, ground = () => 0, wear = 0.45, storeys, names = new Set() }: RowOptions): Plot[] {
  const random = new Random(mix(seed, 11));
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const turn = Math.atan2(dz, -dx);
  const styles = typeof style === 'string' ? [[style, 1] as const] : style;
  const single = styles.length === 1 ? styles[0]?.[0] : undefined;

  // First the widths, then stretched a little to fill the line exactly.
  const lots: { style: BuildingStyle; width: number; gap: number }[] = [];
  const shared = single && random.between(...(width ?? WIDTHS[single]));
  let used = 0;
  for (;;) {
    const chosen = random.weighted(styles);
    const terrace = chosen.endsWith('terrace') && shared !== undefined;
    const wide = terrace ? shared : random.between(...(width ?? WIDTHS[chosen]));
    const gap = GAPS[chosen];
    if (used + wide + gap > length + wide * 0.4 && lots.length > 0) break;
    lots.push({ style: chosen, width: wide, gap });
    used += wide + gap;
    if (used >= length) break;
  }
  const scale = length / used;

  const plots: Plot[] = [];
  let at = 0;
  let before: Building | undefined;
  lots.forEach((lot, i) => {
    const full = (lot.width + lot.gap) * scale;
    const own = full - lot.gap * scale;
    const middle = at + full / 2;
    at += full;
    const [x, z] = [from[0] + dx * middle, from[1] + dz * middle];
    const heights = [-0.5, 0, 0.5].map((share) => ground(x + dx * own * share, z + dz * own * share));
    const y = Math.max(...heights);
    const plot: Plot = {
      style: lot.style,
      x,
      y,
      z,
      turn,
      // Walls that touch overlap by a hair, or the sky would show between them.
      width: own + (lot.gap === 0 ? 0.008 : 0),
      depth: depth ?? DEPTHS[lot.style],
      seed: mix(seed, 100 + i),
      street: mix(seed, 7),
      wear: Math.min(1, Math.max(0, wear + random.between(-0.22, 0.22))),
      joinedLeft: lot.gap === 0 && i > 0,
      joinedRight: lot.gap === 0 && i < lots.length - 1,
      mirror: i % 2 === 1,
      drop: 0.6 + y - Math.min(...heights),
      ...(storeys === undefined ? {} : { storeys }),
    };
    if (lot.style === 'high-street') {
      plot.trade = random.weighted([['food', 26], ['shop', 30], ['service', 20], ['cafe', 10], ['fashion', 8], ['pub', 6]] as const);
      for (let tries = 0; tries < 24; tries++) {
        plot.sign = chooseSign(random, plot.trade).id;
        if (!names.has(plot.sign)) break;
      }
      if (plot.sign !== undefined) names.add(plot.sign);
    }
    let building = generateBuilding(plot, 3, NO_KIT);
    for (let tries = 0; tries < 30 && (alike(before, building) || repeats(building, names, plot.sign)); tries++) {
      plot.seed = mix(plot.seed, 13);
      building = generateBuilding(plot, 3, NO_KIT);
    }
    for (const sign of building.signs) names.add(sign);
    before = building;
    plots.push(plot);
  });
  return plots;
}

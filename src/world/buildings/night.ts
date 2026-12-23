import { uniform } from 'three/tsl';

/**
 * When windows are lit. Every building shares it, so changing a value costs nothing. `buildings.system.ts`
 * follows the game's clock and weather; a page without a clock calls `setBuildingHour` itself.
 */
export const windowLight = {
  /** 0 by day, 1 at night. */
  dark: uniform(0),
  /** Share of the windows in each group that are lit, 0 to 1. */
  home: uniform(0.05),
  shop: uniform(1),
  office: uniform(0.6),
  /** 0 dry to 1 soaked, for walls seen from far away. */
  wetness: uniform(0),
};

type Curve = readonly (readonly [hour: number, share: number])[];

const HOME: Curve = [[0, 0.14], [1.5, 0.05], [5.5, 0.05], [7, 0.4], [9, 0.08], [15.5, 0.08], [17.5, 0.5], [21, 0.6], [23, 0.35], [24, 0.14]];
const SHOP: Curve = [[0, 0.22], [7, 0.25], [8.5, 1], [17.5, 1], [19, 0.5], [23, 0.35], [24, 0.22]];
const OFFICE: Curve = [[0, 0.06], [6.5, 0.08], [8.5, 0.75], [17, 0.75], [19, 0.25], [22, 0.08], [24, 0.06]];
const DARK: Curve = [[0, 1], [6, 1], [8, 0], [16, 0], [18, 1], [24, 1]];

function read(curve: Curve, hour: number): number {
  let [last = [0, 0] as const] = curve;
  for (const point of curve) {
    if (hour <= point[0]) {
      const span = point[0] - last[0];
      return span <= 0 ? point[1] : last[1] + ((point[1] - last[1]) * (hour - last[0])) / span;
    }
    last = point;
  }
  return last[1];
}

/** `hour` is from 0 to 24. `dark` is how dark it is outside, 0 to 1, if something knows better than a typical day. */
export function setBuildingHour(hour: number, dark = read(DARK, hour)): void {
  windowLight.dark.value = dark;
  windowLight.home.value = read(HOME, hour);
  windowLight.shop.value = read(SHOP, hour);
  windowLight.office.value = read(OFFICE, hour);
}

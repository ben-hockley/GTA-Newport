/** What a district asks for, and what it gets back. */

export const BUILDING_STYLES = [
  'victorian-terrace',
  'bay-terrace',
  'high-street',
  'concrete-block',
  'modern-retail',
  'warehouse',
  'industrial-shed',
  'semi-detached',
  'civic-stone',
] as const;

export type BuildingStyle = (typeof BUILDING_STYLES)[number];

/** What a shop sells. It decides the sign and the look of the front. */
export type Trade = 'food' | 'cafe' | 'pub' | 'shop' | 'service' | 'fashion' | 'office' | 'trade' | 'retail';

export interface Plot {
  style: BuildingStyle;
  /** Middle of the front wall, on the ground, in world metres. */
  x: number;
  y: number;
  z: number;
  /** Radians about the y axis. At 0 the front faces -z (north). */
  turn: number;
  /** Along the front. */
  width: number;
  /** From the front to the back wall of the main block, away from the street. */
  depth: number;
  /** The same seed always gives the same building. */
  seed: number;
  /**
   * Shared by houses that were built together. It sets what a terrace has in common: its brick,
   * storey heights, roof and stonework. The plot's own seed by default.
   */
  street?: number;
  storeys?: number;
  /** Puts a shop on the ground floor, or leaves it out where the style would have one. */
  shopfront?: boolean;
  trade?: Trade;
  /** The id of a sign in signs.json. By default the seed picks one that suits the trade. */
  sign?: string;
  /** 0 is freshly done up, 0.5 normal and 1 neglected, with boards, stains and graffiti. */
  wear?: number;
  /** The neighbour's wall touches this side, as seen from the street, so nothing sticks out there. */
  joinedLeft?: boolean;
  joinedRight?: boolean;
  /** Swaps left and right, so that neighbours' doors come in pairs. */
  mirror?: boolean;
  /** How far the ground may fall below `y` anywhere under the building. Its walls reach down that far. */
  drop?: number;
}

/** When a window is lit. Kept in this order in the shaders. */
export const LIGHT_GROUPS = ['home', 'shop', 'office', 'always', 'never'] as const;
export type LightGroup = (typeof LIGHT_GROUPS)[number];

/** Part of the night-light mask: one window, for lights and reflections that need its place. */
export interface LitWindow {
  /** Middle of the glass, in world metres. */
  x: number;
  y: number;
  z: number;
  /** Outwards, in the x-z plane. */
  outX: number;
  outZ: number;
  width: number;
  height: number;
  group: LightGroup;
  /** It is lit while the group's share is above this. See `windowLight` in night.ts. */
  threshold: number;
}

/** Simple solids, relative to the building: x to the viewer's right, y up, z towards the street. */
export type Solid =
  | { shape: 'box'; min: readonly [number, number, number]; max: readonly [number, number, number] }
  /** Corners of a convex shape, x, y and z in turn. */
  | { shape: 'hull'; points: readonly number[] };

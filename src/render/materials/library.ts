import type { MaterialName } from '../../engine/materials.ts';

/** How a material is calibrated and how it takes tint, dirt and water. */
export interface MaterialSettings {
  family: Family;
  /** Average colour when dry and clean. The shader moves the source's average onto it. */
  albedo: string;
  /** Average roughness when dry. */
  roughness: number;
  /** Strength of the source's light and dark, 1 being as photographed. */
  contrast: number;
  /** Share of that strength left from about 55 m on. 0.4 by default; less for a blotchy source. */
  distant?: number;
  /** How much of the source's own colour differences to keep. 0 makes it one hue, for paint. */
  chroma: number;
  /** Has no courses, joints or streaks, so a second, turned copy can be mixed in to hide the repeat. */
  loose?: boolean;
  /**
   * How many equal parts, such as roof tiles or ribs, the picture has across and down. Far patches
   * then move by whole parts, so that rows still meet. 0 means that this direction has none.
   */
  grid?: readonly [across: number, down: number];
  /**
   * Only for a tile whose courses are all the same height: how many there are, and where the first
   * joint lies, from 0 to 1 down the picture. Each course then slides sideways by its own amount.
   */
  courses?: { count: number; first: number };
  /** Strength of the large, slow changes in tone, as a share of the colour. */
  variation: number;
  /** How much water darkens it: 0 for metal and gloss paint, 1 for bare brick. */
  porosity: number;
  /** Strength of the fine normal map seen within a few metres. */
  detail: number;
}

/**
 * Lowest and highest average albedo (linear luminance) allowed for each kind of surface. Paint is
 * wide because its colour is free.
 */
export const ALBEDO_RANGE = {
  brick: [0.06, 0.4],
  stone: [0.1, 0.5],
  render: [0.25, 0.65],
  concrete: [0.15, 0.4],
  roof: [0.03, 0.2],
  metal: [0.03, 0.6],
  asphalt: [0.04, 0.15],
  paving: [0.08, 0.35],
  ground: [0.04, 0.2],
  timber: [0.08, 0.6],
} as const satisfies Record<string, readonly [number, number]>;

export type Family = keyof typeof ALBEDO_RANGE;

const brick = { family: 'brick', roughness: 0.88, contrast: 0.8, chroma: 0.7, variation: 0.16, porosity: 0.9, detail: 0.3 } as const;
const stone = { family: 'stone', roughness: 0.88, contrast: 0.85, chroma: 0.75, variation: 0.18, porosity: 0.8, detail: 0.3 } as const;
const render = { family: 'render', roughness: 0.9, contrast: 0.9, chroma: 0.6, variation: 0.12, porosity: 0.6, detail: 0.35 } as const;
const concrete = { family: 'concrete', roughness: 0.86, contrast: 0.9, chroma: 0.6, variation: 0.18, porosity: 0.8, detail: 0.3 } as const;
const roof = { family: 'roof', roughness: 0.72, contrast: 0.85, chroma: 0.7, variation: 0.2, porosity: 0.6, detail: 0.15 } as const;
const paint = { family: 'metal', roughness: 0.5, contrast: 0.7, chroma: 0.15, variation: 0.08, porosity: 0.05, detail: 0.06 } as const;
const asphalt = { family: 'asphalt', roughness: 0.9, contrast: 0.85, chroma: 0.4, loose: true, variation: 0.2, porosity: 0.7, detail: 0.3 } as const;
const paving = { family: 'paving', roughness: 0.85, contrast: 0.85, chroma: 0.6, variation: 0.18, porosity: 0.8, detail: 0.25 } as const;
const ground = { family: 'ground', roughness: 0.95, contrast: 0.9, chroma: 0.85, loose: true, variation: 0.25, porosity: 0.8, detail: 0 } as const;

export const LIBRARY: Readonly<Record<MaterialName, MaterialSettings>> = {
  'red-brick': { ...brick, albedo: '#86604c', chroma: 0.55 },
  'red-brick-modern': { ...brick, albedo: '#885f4e' },
  'red-brick-old': { ...brick, albedo: '#6e5145' },
  'yellow-brick': { ...brick, albedo: '#a08a66' },
  'brown-brick': { ...brick, albedo: '#786456' },
  // The paint hides the brick, so it reflects like painted render.
  'painted-brick': { ...brick, family: 'render', albedo: '#b9b4a8', roughness: 0.75, porosity: 0.4 },
  'blue-brick': { ...brick, albedo: '#4c4a50', roughness: 0.6, porosity: 0.4 },

  'bath-stone': { ...stone, albedo: '#b3a382' },
  'bath-stone-rough': { ...stone, albedo: '#a4977d', contrast: 0.75 },
  'bath-stone-weathered': { ...stone, albedo: '#8d856f', contrast: 0.65, distant: 0.1, courses: { count: 4, first: 0.07 } },
  'rubble-stone': { ...stone, albedo: '#77736a' },
  'dressed-stone': { ...stone, albedo: '#756b60' },

  pebbledash: { ...render, albedo: '#a39d90', loose: true, contrast: 0.7 },
  render: { ...render, albedo: '#c4beb0', chroma: 0.3 },
  'render-rough': { ...render, albedo: '#b7b3a8', chroma: 0.4 },
  'render-worn': { ...render, albedo: '#9a978c', contrast: 0.55 },
  'concrete-board': { ...concrete, albedo: '#8b8982' },
  'concrete-cast': { ...concrete, albedo: '#96938a' },
  'concrete-ribbed': { ...concrete, albedo: '#837f76', grid: [9, 0] },
  'concrete-block': { ...concrete, albedo: '#85837d', grid: [5, 8] },

  'slate-roof': { ...roof, albedo: '#53575d', distant: 0.2, roughness: 0.6, grid: [8, 8] },
  'clay-roof': { ...roof, albedo: '#7c5042', roughness: 0.85, grid: [12, 8] },
  'concrete-tile-roof': { ...roof, albedo: '#6a5c53', roughness: 0.88, grid: [11, 6] },
  'roofing-felt': { ...roof, albedo: '#43444a', roughness: 0.9, loose: true, contrast: 0.7 },

  'corrugated-steel': { ...paint, albedo: '#8b9093', roughness: 0.5, chroma: 0.4, grid: [14, 0] },
  'corrugated-rusty': { ...paint, albedo: '#7a6052', roughness: 0.7, contrast: 0.8, chroma: 0.6, porosity: 0.3, grid: [16, 0] },
  'steel-cladding': { ...paint, albedo: '#8d949a', grid: [10, 0] },
  'painted-metal': { ...paint, albedo: '#5f6b72' },
  'rusted-paint': { ...paint, albedo: '#77645a', roughness: 0.75, contrast: 0.55, distant: 0.05, chroma: 0.6, porosity: 0.3 },
  rust: { ...paint, albedo: '#6a4431', roughness: 0.85, contrast: 0.6, chroma: 0.6, loose: true, porosity: 0.4 },
  'roller-shutter': { ...paint, albedo: '#8a8d8e', grid: [0, 31] },

  asphalt: { ...asphalt, albedo: '#4c4a47' },
  'asphalt-worn': { ...asphalt, albedo: '#625f5b' },
  'asphalt-footway': { ...asphalt, albedo: '#565250' },
  'paving-slabs': { ...paving, albedo: '#7f7a70', grid: [3, 6] },
  'paving-granite': { ...paving, albedo: '#807e7b', roughness: 0.65, chroma: 0.4, grid: [5, 5] },
  'block-paving': { ...paving, albedo: '#726258', grid: [6, 6] },
  'granite-setts': { ...paving, albedo: '#74726f', roughness: 0.7 },
  'tactile-paving': { ...paving, albedo: '#998668', grid: [8, 8] },
  'concrete-ground': { ...concrete, albedo: '#85827a', loose: true },
  gravel: { ...ground, albedo: '#6b6864', roughness: 0.92, chroma: 0.6 },

  grass: { ...ground, albedo: '#4c5730', chroma: 0.7 },
  'grass-rough': { ...ground, albedo: '#625f3d' },
  'river-mud': { ...ground, albedo: '#6b6052', roughness: 0.6, chroma: 0.5, porosity: 0.6 },
  earth: { ...ground, albedo: '#61503f' },
  rock: { ...ground, albedo: '#67615a', detail: 0.3 },

  'timber-weathered': { ...stone, family: 'timber', albedo: '#786c5e', roughness: 0.85 },
  'timber-painted': { ...paint, family: 'timber', albedo: '#bdb8ab', roughness: 0.6, porosity: 0.15, grid: [21, 0] },
};

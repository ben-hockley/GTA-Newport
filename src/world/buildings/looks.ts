import type { MaterialName } from '../../engine/materials.ts';
import { hex, type Rgb } from './colour.ts';

/**
 * What building meshes are made of: library materials, and four of this folder's own. `glass` shows
 * the room behind it, `sign` is lettering, `decal` comes from the shared atlas and `far` draws whole
 * buildings from a distance.
 */
export type SurfaceName = MaterialName | 'glass' | 'sign' | 'decal' | 'far';

export interface Surface {
  material: SurfaceName;
  /** Average colour, linear. */
  color: Rgb;
}

/**
 * The colour each library material is asked for. A building's own colour is stored in its mesh as a
 * share of this, so one material serves every colour in a single draw call. Paint starts out pale,
 * because a share cannot pass 2.
 */
export const BASE_COLOURS = {
  'red-brick': '#86604c',
  'red-brick-modern': '#885f4e',
  'red-brick-old': '#6e5145',
  'yellow-brick': '#a08a66',
  'brown-brick': '#786456',
  'blue-brick': '#4c4a50',
  'painted-brick': '#b9b4a8',
  'bath-stone': '#b3a382',
  'bath-stone-rough': '#a4977d',
  'bath-stone-weathered': '#8d856f',
  'rubble-stone': '#77736a',
  pebbledash: '#a39d90',
  render: '#c4beb0',
  'render-rough': '#b7b3a8',
  'concrete-board': '#8b8982',
  'concrete-cast': '#96938a',
  'concrete-ribbed': '#837f76',
  'concrete-block': '#85837d',
  'concrete-ground': '#85827a',
  'slate-roof': '#53575d',
  'clay-roof': '#7c5042',
  'concrete-tile-roof': '#6a5c53',
  'roofing-felt': '#43444a',
  'corrugated-steel': '#a0a4a6',
  'corrugated-rusty': '#7a6052',
  'steel-cladding': '#b4b8ba',
  'painted-metal': '#bcbcb8',
  'timber-painted': '#bdb8ab',
  'roller-shutter': '#a4a7a8',
} as const satisfies Partial<Record<MaterialName, string>>;

export type BuildingMaterial = keyof typeof BASE_COLOURS;

const bases = new Map<string, Rgb>(Object.entries(BASE_COLOURS).map(([name, colour]) => [name, hex(colour)]));

/** Colours that are already absolute, such as those of glass and signs, are shares of white. */
const WHITE: Rgb = [1, 1, 1];
export const baseColour = (name: SurfaceName): Rgb => bases.get(name) ?? WHITE;

/**
 * From about 30 m on, materials that look alike there are drawn as one of them, in their own colours.
 * That halves the draw calls of a mixed street.
 */
const STAND_INS: Partial<Record<SurfaceName, BuildingMaterial>> = {
  'red-brick-modern': 'red-brick',
  'red-brick-old': 'red-brick',
  'yellow-brick': 'red-brick',
  'brown-brick': 'red-brick',
  'blue-brick': 'red-brick',
  'painted-brick': 'render',
  pebbledash: 'render',
  'bath-stone': 'render',
  'bath-stone-weathered': 'render',
  'render-rough': 'render',
  'concrete-board': 'render',
  'concrete-cast': 'render',
  'concrete-block': 'render',
  'concrete-ground': 'render',
  'roofing-felt': 'render',
  'bath-stone-rough': 'rubble-stone',
  'concrete-tile-roof': 'clay-roof',
  'steel-cladding': 'corrugated-steel',
  'timber-painted': 'painted-metal',
  'roller-shutter': 'corrugated-steel',
};
export const standIn = (name: SurfaceName): SurfaceName => STAND_INS[name] ?? name;

/** A library material, in its own colour unless another is given. */
export function surface(material: BuildingMaterial, colour?: string | Rgb): Surface {
  if (colour === undefined) return { material, color: baseColour(material) };
  return { material, color: typeof colour === 'string' ? hex(colour) : colour };
}

const paint = (colour: string): Surface => surface('painted-metal', colour);

/** What a slot is made of unless the building says otherwise. */
export const DEFAULT_LOOK = {
  wall: surface('red-brick'),
  /** The walls that visitors do not see. */
  rear: surface('red-brick-old'),
  /** The lower part of a wall. */
  plinth: surface('blue-brick'),
  roof: surface('slate-roof'),
  flat: surface('roofing-felt'),
  ridge: paint('#5b4a42'),
  stack: surface('red-brick-old'),
  stone: surface('bath-stone'),
  /** Contrasting brick: arches, bands and dentils. */
  band: surface('yellow-brick'),
  mortar: paint('#7d7a72'),
  pot: paint('#9a6a4c'),
  lead: paint('#5a5d61'),
  frame: paint('#c9c6bc'),
  door: paint('#2d4639'),
  planks: surface('timber-painted', '#3c4a44'),
  gutter: paint('#24272a'),
  metal: paint('#2a2d30'),
  steel: paint('#8f9496'),
  brass: paint('#8a7444'),
  dark: paint('#17191b'),
  white: paint('#c4c4be'),
  shopfront: paint('#2b3a4a'),
  fascia: paint('#2b3a4a'),
  signboard: paint('#2b3a4a'),
  awning: paint('#7a2f2c'),
  alarm: paint('#b08f2e'),
  dish: paint('#a9a9a4'),
  bulb: paint('#d8d0b8'),
  obscure: paint('#6d7678'),
  glazing: paint('#2c343a'),
  shutter: surface('roller-shutter', '#7b8082'),
  boards: surface('timber-painted', '#8a765a'),
  cladding: surface('steel-cladding'),
  yard: surface('concrete-ground'),
} as const satisfies Record<string, Surface>;

export type Slot = keyof typeof DEFAULT_LOOK;
export type Look = Partial<Record<Slot, Surface>>;

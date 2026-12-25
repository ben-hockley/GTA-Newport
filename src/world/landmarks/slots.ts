/** What the slots of the landmarks' models are made of. A slot's name is a material and, after a space, its colour. */
import { MATERIAL_NAMES, type MaterialName } from '../../engine/materials.ts';
import { hex, type Rgb } from '../buildings/colour.ts';
import { BASE_COLOURS, baseColour, standIn } from '../buildings/looks.ts';

/**
 * The shared materials that one landmark is drawn with. `building` ones carry a colour in the mesh, so that one
 * serves many slots. `library` ones come as they are. `window` has a room behind it, `pane` can be seen
 * through, and `glow` is lit from within. `mural` shows the `mural.ktx2` in the model's folder.
 */
export type Drawn =
  | { readonly kind: 'building' | 'library'; readonly name: MaterialName; readonly colour: Rgb }
  | { readonly kind: 'mural'; /** The folder of its picture. */ readonly name: string; readonly colour: Rgb }
  | { readonly kind: 'window'; readonly name: 'home' | 'shop' | 'office' | 'store'; readonly colour: Rgb }
  | { readonly kind: 'pane' | 'glow'; readonly name: string; readonly colour: Rgb; readonly alpha: number; /** By day and by night. */ readonly glow: readonly [number, number] };

interface Special {
  kind: 'pane' | 'glow';
  colour: string;
  alpha?: number;
  glow?: readonly [number, number];
}

const SPECIAL: Record<string, Special> = {
  'glass-clear': { kind: 'pane', colour: '#a9bcbc', alpha: 0.2 },
  'glass-roof': { kind: 'pane', colour: '#76868a', alpha: 0.7 },
  /** Clear cushions with air in them, which catch the sky. */
  'glass-cushion': { kind: 'pane', colour: '#d3e2e6', alpha: 0.34 },
  'glass-stained': { kind: 'pane', colour: '#5560b0', alpha: 0.86, glow: [0.3, 0.8] },
  /** Cushions of thin plastic, which let the light of the hall out at night. */
  etfe: { kind: 'glow', colour: '#c3cbce', glow: [0, 0.3] },
  /** White steel that floodlights pick out at night. */
  'steel-floodlit': { kind: 'glow', colour: '#ccd2d5', glow: [0, 0.045] },
  'light-lantern': { kind: 'glow', colour: '#ffe3b8', glow: [0.12, 4] },
  'light-tube': { kind: 'glow', colour: '#fff1d6', glow: [1.2, 3] },
  'light-sign': { kind: 'glow', colour: '#e6e1d2', glow: [0.3, 0.8] },
  /** For signs in deep shade. They are dimmer at night, when eyes are used to the dark. */
  'light-board': { kind: 'glow', colour: '#f2efe4', glow: [1.2, -0.8] },
};

/** Slots whose own material would cost a draw call for a few triangles. */
const PLAIN: Partial<Record<string, readonly [MaterialName, string]>> = {
  'glass-none': ['painted-metal', '#12110f'],
  'clay-roof': ['painted-metal', '#8a5844'],
  'timber-weathered': ['painted-metal', '#8a7961'],
  'timber-painted': ['painted-metal', '#5a4a3a'],
  'roofing-felt': ['concrete-cast', '#48494c'],
  'dressed-stone': ['bath-stone', '#8a7f70'],
};

/** From this level on, one plain material serves everything solid. */
const PLAIN_LEVEL = 2;

/** `folder` is the model's, in `assets/landmarks/`. */
export function drawn(slot: string, level: number, folder = ''): Drawn {
  const [name = '', colour] = slot.split(' ');
  const special = SPECIAL[name];
  if (special) return { kind: special.kind, name: special.kind, colour: hex(colour ?? special.colour), alpha: special.alpha ?? 1, glow: special.glow ?? [0, 0] };
  if (name === 'mural') return { kind: 'mural', name: folder, colour: [1, 1, 1] };
  if (name.startsWith('glass-') && name !== 'glass-none') {
    const room = name.slice(6);
    if (room !== 'home' && room !== 'shop' && room !== 'office' && room !== 'store') throw new Error(`No glass is called ${name}`);
    return { kind: 'window', name: room, colour: [0.4, 0.38, 0.33] };
  }
  const plain = PLAIN[name];
  const material = plain?.[0] ?? (name as MaterialName);
  if (!MATERIAL_NAMES.includes(material)) throw new Error(`There is no material called ${name}`);
  if (!(material in BASE_COLOURS)) return { kind: 'library', name: material, colour: [1, 1, 1] };
  const shade = colour ?? plain?.[1];
  const own = shade === undefined ? baseColour(material) : hex(shade);
  if (level >= PLAIN_LEVEL) return { kind: 'building', name: 'render', colour: own };
  return { kind: 'building', name: level === 0 ? material : (standIn(material) as MaterialName), colour: own };
}

/** Slots with the same key are drawn together. */
export const keyOf = ({ kind, name }: Drawn): string => (kind === 'window' || kind === 'pane' || kind === 'glow' ? kind : `${kind} ${name}`);

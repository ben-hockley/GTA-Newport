/** What the player wears, for `src/engine/wardrobe.ts`. Plain data in, plain data out. */
import type { Garment } from '../../engine/wardrobe.ts';
import type { Worn } from '../appearance/assemble.ts';
import { KITS } from '../appearance/kit.ts';

const { pieces } = KITS.player;
const slotOf = (piece: string): string | undefined => pieces[piece]?.slot;

/** The player's kit has one way to paint each piece, which need not be called `plain`. */
function dressed({ piece, colours }: Garment): Worn {
  const [look = 'plain'] = Object.keys(pieces[piece]?.looks ?? {});
  return { piece, look, colors: colours };
}

/** Everything but the hair. */
export function garmentsOf(worn: readonly Worn[]): Garment[] {
  return worn.filter(({ piece }) => slotOf(piece) !== 'hair').map(({ piece, colors }) => ({ piece, colours: colors }));
}

/** Long hair would stick out of a hat, so it is cropped below one. */
function withHair(worn: readonly Worn[]): Worn[] {
  const hat = worn.some(({ piece }) => slotOf(piece) === 'hat');
  return worn.map((each) => (slotOf(each.piece) === 'hair' ? { ...each, piece: hat ? 'crop' : 'short' } : each));
}

/** Puts these on, each in the place of what was worn there. Unknown pieces and hair are left out. */
export function putOn(worn: readonly Worn[], garments: readonly Garment[]): Worn[] {
  let now = [...worn];
  for (const garment of garments) {
    const slot = slotOf(garment.piece);
    if (slot === undefined || slot === 'hair') continue;
    now = [...now.filter((each) => slotOf(each.piece) !== slot), dressed(garment)];
  }
  return withHair(now);
}

/** Only hats come off, because nobody walks through Newport without trousers. */
export function takeOff(worn: readonly Worn[], piece: string): Worn[] {
  return withHair(worn.filter((each) => each.piece !== piece || slotOf(piece) !== 'hat'));
}

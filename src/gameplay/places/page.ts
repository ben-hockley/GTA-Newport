/** What a menu shows, without how it looks. A page is made anew after every choice, so it is always up to date. */
import type { Damageable } from '../../engine/contracts.ts';
import type { WeaponId } from '../weapons/catalogue.ts';

export type Picture = WeaponId | 'vest';

export interface Outcome {
  /** Told to the player in one sentence. */
  readonly say?: string;
  /** It did not work. */
  readonly refused?: boolean;
  /** Goes to another page, or out of the door. */
  readonly next?: Screen;
  readonly leave?: boolean;
}

export interface Choice {
  readonly label: string;
  /** What sort of thing it is, beside its name. */
  readonly type?: string;
  /** A small drawing of it: an id that `screen/pictures.ts` knows. */
  readonly picture?: Picture;
  readonly note?: string;
  /** Pounds. */
  readonly price?: number;
  /** Instead of a price, such as "Yours". */
  readonly mark?: string;
  /** Shows a colour, as an sRGB hex number. */
  readonly swatch?: number;
  /** Heading above the first choice that has it. */
  readonly group?: string;
  choose(): Outcome;
  /** The player looks at it, before they choose. */
  look?(): void;
}

export interface Page {
  readonly title: string;
  readonly under: string;
  readonly choices: readonly Choice[];
  /** Where "back" leads. Out of the door if left out. */
  readonly back?: Screen;
}

export type Screen = () => Page;

/** Who the customer is. */
export type Body = () => Pick<Damageable, 'health' | 'maxHealth' | 'armour'> | undefined;

export const refuse = (say: string): Outcome => ({ say, refused: true });

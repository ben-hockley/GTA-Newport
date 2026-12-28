/** The clothes that the player owns, and trying on others. */
import { type Garment, wardrobe } from '../../engine/wardrobe.ts';
import { type Clothing, CLOTHES } from './goods.ts';

export class Closet {
  readonly #own = new Set<string>();

  constructor() {
    this.restore([]);
  }

  has(id: string): boolean {
    return this.#own.has(id);
  }

  add(id: string): void {
    this.#own.add(id);
  }

  get clothes(): readonly Clothing[] {
    return CLOTHES.filter(({ id }) => this.#own.has(id));
  }

  get saved(): string[] {
    return this.clothes.map(({ id }) => id);
  }

  /** What the player begins with is always theirs. */
  restore(data: unknown): void {
    this.#own.clear();
    const ids: unknown[] = Array.isArray(data) ? data : [];
    for (const { id, price } of CLOTHES) if (price === 0 || ids.includes(id)) this.#own.add(id);
  }
}

export const closet = new Closet();

/** In front of the mirror. Whatever is tried on goes back, unless it is kept. */
export class Fitting {
  #own: readonly Garment[] = wardrobe.worn;

  isWorn({ piece, colours }: Garment): boolean {
    return this.#own.some((garment) => garment.piece === piece && garment.colours[0] === colours[0]);
  }

  tryOn(garment: Garment): void {
    this.#show(garment);
  }

  keep(garment: Garment): void {
    this.#show(garment);
    this.#own = wardrobe.worn;
  }

  takeOff({ piece }: Garment): void {
    this.#own = this.#own.filter((garment) => garment.piece !== piece);
    this.#show();
  }

  end(): void {
    this.#show();
  }

  /** What they own, and over it what they try on. */
  #show(extra?: Garment): void {
    wardrobe.wear(extra ? [...this.#own, extra] : this.#own);
    for (const { piece } of wardrobe.worn) if (piece !== extra?.piece && !this.#own.some((garment) => garment.piece === piece)) wardrobe.remove(piece);
  }
}

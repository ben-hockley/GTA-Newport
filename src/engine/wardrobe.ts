/**
 * How any folder changes the player's clothes:
 *
 *     wardrobe.wear([{ piece: 'hoodie', colours: [0x7a1f24, 0xc0c0bc] }]);
 *
 * Each piece takes the place of what was worn there, and the rest stays. `src/characters/player/` supplies it.
 */
export interface Garment {
  /** A piece of the player's kit in `assets/characters/kit.json`. */
  readonly piece: string;
  /** Main and second colour, as sRGB hex numbers. */
  readonly colours: readonly [number, number];
}

export interface WardrobeSource {
  /** What the player wears, without their hair. */
  readonly worn: readonly Garment[];
  /** Pieces that do not exist are left out. */
  wear(garments: readonly Garment[]): void;
  /** Takes off whatever is worn there. */
  remove(piece: string): void;
}

class Wardrobe implements WardrobeSource {
  #source: WardrobeSource | undefined;

  /** Called by `src/characters/player/`. */
  provide(source: WardrobeSource | undefined): void {
    this.#source = source;
  }

  get worn(): readonly Garment[] {
    return this.#source?.worn ?? [];
  }

  wear(garments: readonly Garment[]): void {
    this.#source?.wear(garments);
  }

  remove(piece: string): void {
    this.#source?.remove(piece);
  }
}

export const wardrobe = new Wardrobe();

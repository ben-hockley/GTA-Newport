/**
 * How fast the world goes by, for slow motion:
 *
 *     const normal = pace.slow(0.4);     // Two fifths of the usual speed.
 *     normal();                          // As before. May be called twice.
 *
 * Everything that the game simulates or moves slows down together. The controls and the menus do not. Whoever slows it
 * down has to end it again, also when the player dies or loads a game meanwhile.
 */
export class Pace {
  readonly #holds = new Set<{ readonly scale: number }>();
  #scale = 1;

  /** 1 is normal. The game multiplies its time by this. */
  get scale(): number {
    return this.#scale;
  }

  /** `scale` is above 0 and at most 1. The slowest of several counts. Returns a function that ends it. */
  slow(scale: number): () => void {
    const hold = { scale: Math.min(1, Math.max(0.05, scale)) };
    this.#holds.add(hold);
    this.#work();
    return () => {
      this.#holds.delete(hold);
      this.#work();
    };
  }

  #work(): void {
    this.#scale = 1;
    for (const { scale } of this.#holds) this.#scale = Math.min(this.#scale, scale);
  }
}

export const pace = new Pace();

/**
 * Only one activity at a time that has a beginning and an end: a race, the taxi, the vigilante.
 *
 *     const done = running.begin('race');   // Undefined if there is another.
 *     done?.();                             // May be called twice.
 */
export class Running {
  #now: { readonly id: string } | undefined;

  get id(): string | undefined {
    return this.#now?.id;
  }

  begin(id: string): (() => void) | undefined {
    if (this.#now) return undefined;
    const mine = { id };
    this.#now = mine;
    return () => {
      if (this.#now === mine) this.#now = undefined;
    };
  }
}

export const running = new Running();

/** Seconds for which a button is held before it counts. */
const HOLD = 0.7;

/** Counts once each time that a button has been held long enough. */
export class Held {
  #seconds = 0;

  step(dt: number, down: boolean): boolean {
    const before = this.#seconds;
    this.#seconds = down ? before + dt : 0;
    return before < HOLD && this.#seconds >= HOLD;
  }
}

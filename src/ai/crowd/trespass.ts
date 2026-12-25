/** Whether the player is somewhere they should not be, and what the guards do about it. Knows nothing of the world. */

/** Seconds that the player has to leave after a guard has told them to. */
export const GRACE = 20;
/** Seconds before that is over at which a guard says so again. */
const LAST = 8;
/** Seconds until guards who called the police do it again, if the player is still there. */
const AGAIN = 75;
/** Seconds outside after which the guards forget it. */
const FORGET = 25;

/** What a guard does now: tells the player to leave, tells them once more, or calls the police. */
export type Answer = 'warn' | 'insist' | 'report';

export class Trespass {
  #state: 'calm' | 'warned' | 'insisted' | 'reported' = 'calm';
  #left = 0;
  #outside = 0;

  /** Whether the guards have a trespasser to look out for. */
  get active(): boolean {
    return this.#state !== 'calm';
  }

  /** `inside`: the player is on the premises. `seen`: and a guard sees them now. */
  step(dt: number, inside: boolean, seen: boolean): Answer | undefined {
    if (!inside) {
      if (this.active && (this.#outside += dt) >= FORGET) this.reset();
      return undefined;
    }
    this.#outside = 0;
    if (this.#state === 'calm') {
      if (!seen) return undefined;
      this.#state = 'warned';
      this.#left = GRACE;
      return 'warn';
    }
    // It runs on while nobody sees them, so hiding does not win more time to look round.
    this.#left -= dt;
    if (!seen) return undefined;
    if (this.#left <= 0) {
      this.#state = 'reported';
      this.#left = AGAIN;
      return 'report';
    }
    if (this.#state === 'warned' && this.#left <= LAST) {
      this.#state = 'insisted';
      return 'insist';
    }
    return undefined;
  }

  reset(): void {
    this.#state = 'calm';
    this.#left = this.#outside = 0;
  }
}

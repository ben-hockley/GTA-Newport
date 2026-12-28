/** Money on the ground: what people drop, and what lies hidden in the city. Knows nothing of pictures. */
import type { Vec3 } from '../../engine/contracts.ts';
import { DAY, hiddenIn, LASTS, REACH, STEP } from './loot.ts';

export interface Cash {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Radians. */
  readonly turn: number;
  readonly pounds: number;
  /** Seconds until it is gone. */
  left: number;
}

export interface HidingPlace extends Readonly<Vec3> {
  readonly id: string;
}

interface Hidden {
  readonly id: string;
  readonly cash: Cash;
  /** Hour, counted from the first midnight, from which it is there. */
  from: number;
}

/** Most drops at a time. The oldest goes first. */
export const MOST_DROPS = 32;

export class CashOnGround {
  readonly #drops: Cash[] = [];
  readonly #hidden: readonly Hidden[];
  /** Goes up whenever something comes or goes. */
  version = 0;

  constructor(places: readonly HidingPlace[]) {
    this.#hidden = places.map(({ id, x, y, z }) => ({ id, from: 0, cash: { x, y, z, turn: x * 7 + z, pounds: hiddenIn(id), left: Infinity } }));
  }

  /** Everything that lies there at this hour. */
  *all(hour: number): Generator<Cash> {
    yield* this.#drops;
    for (const { cash, from } of this.#hidden) if (hour >= from) yield cash;
  }

  drop({ x, y, z }: Readonly<Vec3>, pounds: number, turn = 0): void {
    if (!(pounds > 0)) return;
    if (this.#drops.length >= MOST_DROPS) this.#drops.shift();
    this.#drops.push({ x, y, z, turn, pounds, left: LASTS });
    this.version++;
  }

  step(dt: number): void {
    for (let i = this.#drops.length - 1; i >= 0; i--) {
      const drop = this.#drops[i];
      if (!drop || (drop.left -= dt) > 0) continue;
      this.#drops.splice(i, 1);
      this.version++;
    }
  }

  /** Takes away all that lies at someone's feet, and returns how much it was. */
  take(feet: Readonly<Vec3>, hour: number): number {
    let pounds = 0;
    for (let i = this.#drops.length - 1; i >= 0; i--) {
      const drop = this.#drops[i];
      if (!drop || !within(drop, feet)) continue;
      this.#drops.splice(i, 1);
      pounds += drop.pounds;
    }
    for (const hidden of this.#hidden) {
      if (hour < hidden.from || !within(hidden.cash, feet)) continue;
      hidden.from = hour + DAY;
      pounds += hidden.cash.pounds;
    }
    if (pounds > 0) this.version++;
    return pounds;
  }

  /** When each hiding place that the player has emptied is full again. */
  get taken(): Record<string, number> {
    return Object.fromEntries(this.#hidden.filter(({ from }) => from > 0).map(({ id, from }) => [id, from]));
  }

  restore(taken: Readonly<Record<string, unknown>>): void {
    for (const hidden of this.#hidden) {
      const from = taken[hidden.id];
      hidden.from = typeof from === 'number' && Number.isFinite(from) ? from : 0;
    }
    this.#drops.length = 0;
    this.version++;
  }
}

function within(cash: Readonly<Vec3>, feet: Readonly<Vec3>): boolean {
  return Math.abs(cash.y - feet.y) < STEP && Math.hypot(cash.x - feet.x, cash.z - feet.z) < REACH;
}

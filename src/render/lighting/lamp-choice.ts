/** Which of the city's lamps to light. Runs without a graphics card. */
import type { Lamp } from '../../engine/lamps.ts';
import type { Vec3 } from '../../engine/contracts.ts';

/** Lamps further away than this never light anything: their glass still glows, and haze hides the rest. */
export const LAMP_REACH = 190;

interface Candidate {
  lamp: Lamp | undefined;
  away: number;
}

/** Keeps its arrays, so choosing allocates nothing once it has seen the busiest place. */
export class LampChoice {
  readonly #limit: number;
  readonly #found: Candidate[] = [];
  /** The lamps to light, closest first. Only the first `count` entries count. */
  readonly lamps: (Lamp | undefined)[] = [];
  count = 0;
  /** Metres at which lamps must have faded out, so that none vanishes when it is dropped from the list. */
  reach = LAMP_REACH;

  constructor(limit: number) {
    this.#limit = limit;
  }

  choose(all: readonly Lamp[], eye: Readonly<Vec3>, dark: boolean): void {
    const found = this.#found;
    let n = 0;
    for (const lamp of all) {
      if (!lamp.on || !(dark || lamp.always)) continue;
      const { x, y, z } = lamp.position;
      const away = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
      if (away > LAMP_REACH ** 2) continue;
      const slot = (found[n] ??= { lamp: undefined, away: 0 });
      slot.lamp = lamp;
      slot.away = away;
      n++;
    }
    // Leftovers of a busier place go to the end.
    for (let i = n; i < found.length; i++) {
      const slot = found[i];
      if (!slot) continue;
      slot.lamp = undefined;
      slot.away = Infinity;
    }
    found.sort((a, b) => a.away - b.away || 0);
    this.count = Math.min(n, this.#limit);
    for (let i = 0; i < this.count; i++) this.lamps[i] = found[i]?.lamp;
    this.reach = n > this.#limit ? Math.sqrt(found[this.#limit]?.away ?? LAMP_REACH ** 2) : LAMP_REACH;
  }
}

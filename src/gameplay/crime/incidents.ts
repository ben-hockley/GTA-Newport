/** What the player has done lately, whether or not anyone knows. */
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import type { Offence } from '../../engine/police.ts';
import { MEMORY, OFFENCES } from './rules.ts';

export interface Incident {
  readonly offence: Offence;
  readonly victim: EntityId | null;
  readonly position: Readonly<Vec3>;
  /** Seconds on the clock of whoever records it. */
  readonly at: number;
  /** The vehicle that the player was in, or stole. */
  vehicle: EntityId | undefined;
  /** The police know of it, and it counts no more. */
  known: boolean;
}

/** A caller says roughly where it was, in metres. */
const NEAR = 30;

const distance = (a: Readonly<Vec3>, b: Readonly<Vec3>): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class Incidents {
  readonly #all: Incident[] = [];

  /** Returns the one that it belongs to, if it is only more of the same. */
  record(offence: Offence, victim: EntityId | null, position: Readonly<Vec3>, now: number, vehicle?: EntityId): Incident {
    while (this.#all[0] && now - this.#all[0].at > MEMORY) this.#all.shift();
    const { same } = OFFENCES[offence];
    const old = this.#all.findLast((each) => each.offence === offence && each.victim === victim && now - each.at < same.seconds && (victim !== null || distance(each.position, position) < same.metres));
    if (old) return old;
    const { x, y, z } = position;
    const incident: Incident = { offence, victim, position: { x, y, z }, at: now, vehicle, known: false };
    this.#all.push(incident);
    return incident;
  }

  /**
   * What someone means who tells the police about it: the oldest that they do not know. Returns undefined if they know
   * all of it. Something that was never recorded, such as a threat, is recorded now.
   */
  told(offence: Offence, position: Readonly<Vec3>, now: number): Incident | undefined {
    let any = false;
    for (const each of this.#all) {
      if (each.offence !== offence || now - each.at > MEMORY || distance(each.position, position) > NEAR) continue;
      if (!each.known) return each;
      any = true;
    }
    return any ? undefined : this.record(offence, null, position, now);
  }

  /** The player has got into a vehicle that they stole just now. */
  stole(vehicle: EntityId, now: number): Incident | undefined {
    const theft = this.#all.findLast(({ offence, at }) => offence === 'vehicleTheft' && now - at < 20);
    if (theft) theft.vehicle = vehicle;
    return theft;
  }

  /** The player has paid for all of it. Late callers change nothing. */
  settle(): void {
    for (const each of this.#all) each.known = true;
  }
}

/**
 * How a folder gets someone to chase:
 *
 *     const suspect = suspects.send({ model: 'saloon', near: car.position, top: 24, nerve: 4.5 });
 *     if (suspect?.out) ...                   // Out of the car, dead, or the car is a wreck.
 *     suspect?.release();                     // Nobody needs them any more. They go once nobody looks.
 *
 * `src/ai/racing/` supplies them.
 */
import type { Vec3 } from './contracts.ts';
import type { Person } from './people.ts';
import type { Vehicle } from './vehicles.ts';

export interface SuspectPlan {
  readonly model: string;
  /** They come on to a road some way from here, and flee from the player. */
  readonly near: Readonly<Vec3>;
  /** Metres a second on a straight, and m/s² to the side in a bend. */
  readonly top: number;
  readonly nerve: number;
}

export interface Suspect {
  readonly vehicle: Vehicle;
  /** Whoever drives. Undefined before somebody sits there, and once they are out of the car. */
  readonly person: Person | undefined;
  readonly out: boolean;
  /** Stops where they are, and stays in the car. */
  yield(): void;
  release(): void;
}

export interface SuspectSource {
  /** Undefined if there is no road, or the roads are still loading. Ask again in the next step. */
  send(plan: SuspectPlan): Suspect | undefined;
}

class Suspects implements SuspectSource {
  #source: SuspectSource | undefined;

  /** Called by `src/ai/racing/`. */
  provide(source: SuspectSource | undefined): void {
    this.#source = source;
  }

  send(plan: SuspectPlan): Suspect | undefined {
    return this.#source?.send(plan);
  }
}

export const suspects = new Suspects();

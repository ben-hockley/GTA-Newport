/**
 * Who sees what, for folders that may not import `src/ai/`, such as the wanted system:
 *
 *     if (witnesses.see(position) > 0) …            // Someone is looking at the place now.
 *     witnesses.onCall(({ offender, crime }) => …)  // Someone has told the police about it.
 *
 * `src/ai/perception/` supplies them. docs/pedestrians.md explains the rest.
 */
import type { EntityId, Vec3 } from './contracts.ts';
import type { CrimeType } from './events.ts';

/** Someone who saw a crime has told the police on the phone. */
export interface PoliceCall {
  readonly caller: EntityId;
  readonly crime: CrimeType;
  readonly offender: EntityId;
  /** Where it happened. */
  readonly position: Readonly<Vec3>;
}

export interface WitnessSource {
  /** How many people see a place at this moment. `except` is not counted. It casts rays, so do not ask in every step. */
  see(position: Readonly<Vec3>, except?: EntityId): number;
}

class Witnesses implements WitnessSource {
  #source: WitnessSource | undefined;
  #handlers: readonly ((call: PoliceCall) => void)[] = [];

  /** Called by `src/ai/perception/`. */
  provide(source: WitnessSource | undefined): void {
    this.#source = source;
  }

  see(position: Readonly<Vec3>, except?: EntityId): number {
    return this.#source?.see(position, except) ?? 0;
  }

  /** Returns a function that stops it. */
  onCall(handler: (call: PoliceCall) => void): () => void {
    this.#handlers = [...this.#handlers, handler];
    return () => {
      this.#handlers = this.#handlers.filter((each) => each !== handler);
    };
  }

  /** Called when a call has come through. Whoever is stopped before that has told nobody. */
  call(call: PoliceCall): void {
    for (const handler of this.#handlers) handler(call);
  }
}

export const witnesses = new Witnesses();

/**
 * How a folder gets others to race against:
 *
 *     const race = racing.enter(line, [{ model: 'hot-hatch', start: 12, aside: 1.8, skill: 0.95 }]);
 *     race.go();                              // Until then they wait on the line.
 *     race.lead = metresOfThePlayer;          // Once per fixed step.
 *     race.racers[0]?.metres;
 *     race.end();                             // They are gone.
 *
 * `src/ai/racing/` supplies them. docs/activities.md explains the rest.
 */
import type { Vec3 } from './contracts.ts';
import type { Vehicle } from './vehicles.ts';

/** Metres between two points of a line. */
export const LINE_STRIDE = 2.5;

export interface RacerPlan {
  readonly model: string;
  /** Metres along the line where it waits, and to the right of it. */
  readonly start: number;
  readonly aside: number;
  /** 1 takes every bend as fast as it can be taken. */
  readonly skill: number;
}

export interface Racer {
  readonly vehicle: Vehicle;
  /** Metres along the line. */
  readonly metres: number;
  /** Its driver has died or been thrown out, or it is a wreck. */
  readonly out: boolean;
}

export interface RaceField {
  readonly racers: readonly Racer[];
  /** Where the player is, in metres along the line. Those far behind try harder, and those far ahead less. */
  lead: number;
  go(): void;
  /** Takes the vehicles and their drivers away, unless the player sits in one. May be called twice. */
  end(): void;
}

export interface RacingSource {
  /** `line` goes from behind the start to the finish, and some way beyond it, with a point every `LINE_STRIDE` metres. */
  enter(line: readonly Readonly<Vec3>[], racers: readonly RacerPlan[]): RaceField;
}

class Racing implements RacingSource {
  /** How much of the usual traffic is on the roads. Whoever holds a race sets it, and puts it back to 1. */
  traffic = 1;
  #source: RacingSource | undefined;

  /** Called by `src/ai/racing/`. */
  provide(source: RacingSource | undefined): void {
    this.#source = source;
  }

  /** Without a source, nobody comes. */
  enter(line: readonly Readonly<Vec3>[], racers: readonly RacerPlan[]): RaceField {
    return this.#source?.enter(line, racers) ?? { racers: [], lead: 0, go: () => undefined, end: () => undefined };
  }
}

export const racing = new Racing();

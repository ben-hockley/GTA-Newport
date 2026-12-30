/**
 * What the police know about the player, for any folder:
 *
 *     police.level;                                   // Stars, 0 to 6.
 *     police.report('trespass', guard.position);      // A guard tells them. Nobody else has to see it.
 *     if (police.respray()) wallet.spend(200);        // The car looks different, and nobody was watching.
 *     const leave = police.join(officer);             // This one sees crimes and makes arrests from now on.
 *
 * `src/gameplay/crime/` supplies it. The names live here because feature folders may import only from `src/engine/`.
 * docs/crime.md has the rules.
 */
import type { EntityId, Vec3 } from './contracts.ts';
import type { CrimeType, WantedLevel } from './events.ts';

/** Everything that the police want to know about. Only `trespass` has no `crime` event: a guard reports it. */
export type Offence = CrimeType | 'trespass';

/** Someone who works for the police. Read in every step, so all of it may change. */
export interface Officer {
  readonly entity: EntityId;
  /** Where their feet are, or their vehicle. */
  readonly position: Readonly<Vec3>;
  /** On their feet or at the wheel, and able to notice anything. */
  readonly awake: boolean;
  /** Only officers on foot arrest anyone. */
  readonly onFoot: boolean;
  /** Whether they see a place now. It is asked about four times a second, and at once when there is a crime. */
  sees(place: Readonly<Vec3>): boolean;
}

export interface SearchArea {
  readonly centre: Readonly<Vec3>;
  readonly radius: number;
}

export interface PoliceSource {
  readonly level: WantedLevel;
  /** An officer sees the player, and knows who it is. */
  readonly seen: boolean;
  /** Outside the search area with nobody watching. Soon it is over. */
  readonly escaping: boolean;
  /** The player has their hands up. Whoever is fair stops hitting and shooting, and walks up to them. */
  readonly surrendering: boolean;
  /** Where the police look for the player. The middle is where they were last seen. Undefined if they are not wanted. */
  readonly area: SearchArea | undefined;
  /** The vehicle that the police look for. In any other, officers know the player only from close by. */
  readonly vehicle: EntityId | undefined;
  /** Tells the police that the player has done something. The same offence counts once in a while, however often it is told. */
  report(offence: Offence, position: Readonly<Vec3>): void;
  /** Makes the player wanted at least this much, where they are now. */
  raise(level: WantedLevel): void;
  /** The player's vehicle has a new colour. Ends the search and returns true, unless an officer has just seen the player. */
  respray(): boolean;
  /** Ends the search. */
  clear(): void;
}

class Police implements PoliceSource {
  #source: PoliceSource | undefined;
  readonly #officers = new Set<Officer>();
  readonly #outlaws = new Set<EntityId>();
  #deputy: object | undefined;

  /** Called by `src/gameplay/crime/`. */
  provide(source: PoliceSource | undefined): void {
    this.#source = source;
  }

  get officers(): ReadonlySet<Officer> {
    return this.#officers;
  }

  /** Returns a function that takes them off duty. Call it once they are gone, and leave the dead in until then. */
  join(officer: Officer): () => void {
    this.#officers.add(officer);
    return () => {
      this.#officers.delete(officer);
    };
  }

  /** Nobody minds what the player does to them, such as someone whom a vigilante chases, and their car. Returns a function that ends it. */
  outlaw(entity: EntityId): () => void {
    this.#outlaws.add(entity);
    return () => {
      this.#outlaws.delete(entity);
    };
  }

  get outlaws(): ReadonlySet<EntityId> {
    return this.#outlaws;
  }

  isOutlaw(entity: EntityId): boolean {
    return this.#outlaws.has(entity);
  }

  /**
   * The player works for the police, such as a vigilante: whatever they were wanted for is forgotten, and nothing that they
   * do makes them wanted. Returns a function that ends it, which may be called twice.
   */
  deputise(): () => void {
    const mine = {};
    this.#deputy = mine;
    this.clear();
    return () => {
      if (this.#deputy === mine) this.#deputy = undefined;
    };
  }

  get isDeputy(): boolean {
    return this.#deputy !== undefined;
  }

  get level(): WantedLevel {
    return this.#source?.level ?? 0;
  }

  get seen(): boolean {
    return this.#source?.seen ?? false;
  }

  get escaping(): boolean {
    return this.#source?.escaping ?? false;
  }

  get surrendering(): boolean {
    return this.#source?.surrendering ?? false;
  }

  get area(): SearchArea | undefined {
    return this.#source?.area;
  }

  get vehicle(): EntityId | undefined {
    return this.#source?.vehicle;
  }

  report(offence: Offence, position: Readonly<Vec3>): void {
    this.#source?.report(offence, position);
  }

  raise(level: WantedLevel): void {
    this.#source?.raise(level);
  }

  respray(): boolean {
    return this.#source?.respray() ?? true;
  }

  clear(): void {
    this.#source?.clear();
  }
}

export const police = new Police();

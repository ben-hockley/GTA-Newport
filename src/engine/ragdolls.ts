/**
 * How any folder knocks someone over:
 *
 *     ragdolls.drop(entity, { velocity, impulse, point });   // Goes limp, lands, and gets up again.
 *     ragdolls.drop(entity, { stays: true });                // Stays down: dead.
 *     ragdolls.stumble(entity, velocity);                    // A few steps, still on their feet.
 *
 * `src/characters/ragdoll/` supplies it, and takes hold of the person's actor meanwhile. The names live here because
 * feature folders may import only from `src/engine/`. Harm is up to `Damageable`: `src/gameplay/health/` calls these.
 */
import type { Landing } from './actors.ts';
import type { BodyPart, EntityId, Vec3 } from './contracts.ts';

export interface Knock {
  /** Metres a second of the whole body. As they were moving, if left out. */
  readonly velocity?: Readonly<Vec3>;
  /** A push in kg m/s, at `point` in the world. */
  readonly impulse?: Readonly<Vec3>;
  readonly point?: Readonly<Vec3>;
  /** What was hit. The nearest part if left out. */
  readonly part?: BodyPart | undefined;
  /** Never gets up by themselves. */
  readonly stays?: boolean;
}

export interface RagdollSource {
  /** Returns false if they cannot fall, such as someone who sits in a car. Someone who is limp already is only pushed. */
  drop(entity: EntityId, knock: Readonly<Knock>): boolean;
  /** Returns false if they cannot, such as someone who is on the ground. */
  stumble(entity: EntityId, velocity: Readonly<Vec3>): boolean;
  /** On the ground or in the air, and not yet getting up. */
  limp(entity: EntityId): boolean;
  /** Limp, and in the river. */
  wet(entity: EntityId): boolean;
  /** Puts someone who was dropped back on their feet at once, somewhere else. */
  release(entity: EntityId, landing: Readonly<Landing>): void;
}

class Ragdolls implements RagdollSource {
  #source: RagdollSource | undefined;
  /** Set by `src/gameplay/health/`. Someone limp has lost this many m/s at once, against the ground or a wall. */
  onLand: (entity: EntityId, speed: number, point: Readonly<Vec3>) => void = () => undefined;

  /** Called by `src/characters/ragdoll/`. */
  provide(source: RagdollSource | undefined): void {
    this.#source = source;
  }

  drop(entity: EntityId, knock: Readonly<Knock>): boolean {
    return this.#source?.drop(entity, knock) ?? false;
  }

  stumble(entity: EntityId, velocity: Readonly<Vec3>): boolean {
    return this.#source?.stumble(entity, velocity) ?? false;
  }

  limp(entity: EntityId): boolean {
    return this.#source?.limp(entity) ?? false;
  }

  wet(entity: EntityId): boolean {
    return this.#source?.wet(entity) ?? false;
  }

  release(entity: EntityId, landing: Readonly<Landing>): void {
    this.#source?.release(entity, landing);
  }
}

export const ragdolls = new Ragdolls();

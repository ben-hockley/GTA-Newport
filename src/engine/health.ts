/**
 * How any folder makes someone better, or gives them a vest:
 *
 *     health.heal(world.player, 60);      // A pasty.
 *     health.protect(world.player, 100);  // A new stab vest.
 *
 * To hurt someone, use the `damageable` of their entity. `src/gameplay/health/` supplies both for the player and for
 * everyone whom `people.create` makes. docs/health.md explains the rest.
 */
import type { EntityId } from './contracts.ts';

export interface HealthSource {
  /** Gives back health points, up to the most that they can have. Does nothing for the dead. */
  heal(entity: EntityId, points: number): void;
  /** Adds armour, up to 100. */
  protect(entity: EntityId, armour: number): void;
}

class Health implements HealthSource {
  #source: HealthSource | undefined;

  /** Called by `src/gameplay/health/`. */
  provide(source: HealthSource | undefined): void {
    this.#source = source;
  }

  heal(entity: EntityId, points: number): void {
    this.#source?.heal(entity, points);
  }

  protect(entity: EntityId, armour: number): void {
    this.#source?.protect(entity, armour);
  }
}

export const health = new Health();

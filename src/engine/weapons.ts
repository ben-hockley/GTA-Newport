import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { EntityId, Vec3 } from './contracts.ts';

/**
 * How any folder fires a gun, or gives the player one:
 *
 *     armoury.shoot({ shooter: officer, weapon: 'pistol', origin: muzzle, direction, body });
 *     armoury.give('shotgun', 14);
 *
 * `src/gameplay/weapons/` supplies it. The names live here because feature folders may import only from
 * `src/engine/`. docs/weapons.md explains the rest.
 */
export interface Shot {
  readonly shooter: EntityId;
  /** Id of a gun from `data/weapons.json`. */
  readonly weapon: string;
  /** Where the bullet begins. */
  readonly origin: Readonly<Vec3>;
  /** Unit vector. */
  readonly direction: Readonly<Vec3>;
  /** Where the flash and the sound are, if not at `origin`. */
  readonly muzzle?: Readonly<Vec3>;
  /** Half the angle in radians that it may stray by. The gun's own when aimed, if left out. */
  readonly spread?: number;
  /** The shooter's own body, or the vehicle that they are in, which the bullet does not hit. */
  readonly body?: RigidBody | undefined;
}

export interface CarriedWeapon {
  readonly weapon: string;
  /** Rounds in it, or null if it uses none. */
  readonly loaded: number | null;
  readonly spare: number | null;
}

export interface ArmourySource {
  /** One pull of the trigger: bullets, damage, marks, flash, sound and events. Whoever fires counts the rounds. */
  shoot(shot: Readonly<Shot>): void;
  /** Gives the player a weapon with this many rounds, or only the rounds if they have it. */
  give(weapon: string, rounds?: number): void;
  /** Takes one weapon from the player, or all of them. */
  take(weapon?: string): void;
  /** Puts one of the player's weapons in their hands. */
  hold(weapon: string): void;
  /** What the player has. */
  carried(): readonly CarriedWeapon[];
}

class Armoury implements ArmourySource {
  #source: ArmourySource | undefined;

  /** Called by `src/gameplay/weapons/`. */
  provide(source: ArmourySource | undefined): void {
    this.#source = source;
  }

  shoot(shot: Readonly<Shot>): void {
    this.#source?.shoot(shot);
  }

  give(weapon: string, rounds?: number): void {
    this.#source?.give(weapon, rounds);
  }

  take(weapon?: string): void {
    this.#source?.take(weapon);
  }

  hold(weapon: string): void {
    this.#source?.hold(weapon);
  }

  carried(): readonly CarriedWeapon[] {
    return this.#source?.carried() ?? [];
  }
}

export const armoury = new Armoury();

/** How well someone is. The same for the player and for everyone else. */
import type { BodyPart, Damageable, DamageHit, DamageType, EntityId, World } from '../../engine/contracts.ts';
import type { PersonRole } from '../../engine/people.ts';
import { numberIn, record } from '../../engine/saves.ts';

export const PLAYER_HEALTH = 200;
export const PERSON_HEALTH = 100;
const MOST_ARMOUR = 100;
/** What people wear to work. */
export const VESTS: Readonly<Partial<Record<PersonRole, number>>> = { police: 50, armedPolice: 100 };

/** Multiplies bullets and blows. The player survives a bullet to the head. */
const PARTS: Readonly<Record<BodyPart, number>> = { head: 4, torso: 1, arm: 0.6, leg: 0.7 };
const PLAYER_HEAD = 2;
/** What a vest helps against. It does not cover the head. */
const STOPPED: ReadonlySet<DamageType> = new Set<DamageType>(['bullet', 'melee', 'explosion']);
/** A fire burns every part of a body on its own. Within these seconds they count once. */
const BURN = 0.2;
/** The player recovers this many points a second, until nothing is missing, after so many seconds of peace. */
const REST = { after: 7, rate: 4 } as const;

export class Vitals implements Damageable {
  readonly entity: EntityId;
  readonly maxHealth: number;
  health: number;
  armour: number;
  readonly #world: World;
  readonly #isPlayer: boolean;
  readonly #react: (vitals: Vitals, hit: Readonly<DamageHit>, lost: number) => void;
  /** Seconds since they were last hurt, and burnt. */
  #peace = Infinity;
  #burnt = Infinity;
  /** Seconds in the river without being able to swim. */
  soaked = 0;
  /** Seconds until a vehicle can hit them again. */
  spared = 0;
  /** Seconds in which being run over again is no new crime. */
  wronged = 0;

  /** `react` shows it, before the others hear of it. */
  constructor(world: World, entity: EntityId, armour: number, react: (vitals: Vitals, hit: Readonly<DamageHit>, lost: number) => void) {
    this.#world = world;
    this.entity = entity;
    this.#isPlayer = entity === world.player;
    this.health = this.maxHealth = this.#isPlayer ? PLAYER_HEALTH : PERSON_HEALTH;
    this.armour = armour;
    this.#react = react;
  }

  applyDamage(hit: Readonly<DamageHit>): void {
    if (this.health <= 0 || !(hit.amount > 0)) return;
    const { type, bodyPart: part, source, point } = hit;
    if (type === 'fire') {
      if (this.#burnt < BURN) return;
      this.#burnt = 0;
    }
    let harm = hit.amount;
    if (part && (type === 'bullet' || type === 'melee')) harm *= part === 'head' && this.#isPlayer ? PLAYER_HEAD : PARTS[part];
    if (STOPPED.has(type) && part !== 'head') {
      const stopped = Math.min(this.armour, harm);
      this.armour -= stopped;
      harm -= stopped;
    }
    const lost = Math.min(this.health, harm);
    this.health -= lost;
    // Nobody lives on with less than one point, which would show as none.
    if (this.health < 0.5) this.health = 0;
    this.#peace = 0;
    this.#react(this, hit, lost);
    const { events } = this.#world;
    events.emit('damage', { target: this.entity, hit, healthLost: lost });
    if (this.health <= 0) events.emit('death', { entity: this.entity, killer: source, cause: type, position: this.#world.get(this.entity, 'transform')?.position ?? point });
  }

  heal(points: number): void {
    if (this.health > 0) this.health = Math.min(this.maxHealth, this.health + Math.max(0, points));
  }

  protect(armour: number): void {
    if (this.health > 0) this.armour = Math.min(MOST_ARMOUR, this.armour + Math.max(0, armour));
  }

  /** After death: as good as new, without a vest. */
  revive(): void {
    this.health = this.maxHealth;
    this.armour = this.soaked = this.spared = this.wronged = 0;
    this.#peace = Infinity;
  }

  /** From a saved game, in which nobody is dead. */
  restore(data: unknown): void {
    const { health, armour } = record(data);
    this.revive();
    this.health = numberIn(health, 1, this.maxHealth, this.maxHealth);
    this.armour = numberIn(armour, 0, MOST_ARMOUR, 0);
  }

  fixedUpdate(dt: number): void {
    this.#peace += dt;
    this.#burnt += dt;
    if (this.spared > 0) this.spared -= dt;
    if (this.wronged > 0) this.wronged -= dt;
    if (this.#isPlayer && this.health > 0 && this.#peace > REST.after) this.heal(REST.rate * dt);
  }
}

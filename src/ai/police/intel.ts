/** What the police know about the player, as opposed to where the player really is. */
import { Vector3 } from 'three/webgpu';
import { actors } from '../../engine/actors.ts';
import type { Drivable, EntityId, World } from '../../engine/contracts.ts';
import type { WantedLevel } from '../../engine/events.ts';
import { police } from '../../engine/police.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { gameState } from '../../engine/state.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';

/** Seconds for which they guess where the player went. */
const GUESS = 4;
/** Seconds after the first star in which people phone in where the player went, and seconds between two calls. */
const [CALLS, CALL] = [14, 2];

export class Intel {
  level: WantedLevel = 0;
  /** An officer sees the player now, so `at` is the truth. */
  seen = false;
  /** Seconds since one did. */
  unseen = Infinity;
  /** The feet or the vehicle of the player, when they were last seen, and m/s. */
  readonly at = new Vector3();
  readonly velocity = new Vector3();
  /** Which way their vehicle points, or they go. */
  fx = 0;
  fz = -1;
  speed = 0;
  /** The vehicle that they were seen in. */
  vehicle: Vehicle | undefined;
  /** Seconds for which that has hardly moved. */
  halted = 0;
  /** Where the search has its middle, and how far it reaches. */
  readonly centre = new Vector3();
  radius = 0;
  surrendering = false;
  /** Lies on the ground. */
  down = false;
  /** Dead or arrested: nothing more to do. */
  over = false;
  /** Seconds left in which they count as dangerous, because they have hurt or shot at somebody. */
  violent = 0;
  /** Where the player is, for what must be true whatever the police know, such as that nobody appears in view. */
  readonly truth = new Vector3();
  inside: Vehicle | undefined;
  readonly #guess = new Vector3();
  /** Seconds since the first star, and whether an officer has seen the player since. */
  #wanted = 0;
  #met = false;
  #driven: EntityId | undefined;
  #player: EntityId | undefined;

  readonly #find = ({ occupants }: Drivable, entity: EntityId): void => {
    if (this.#player !== undefined && occupants.includes(this.#player)) this.#driven = entity;
  };

  get #car(): Vehicle | undefined {
    return this.#driven === undefined ? undefined : vehicles.of(this.#driven);
  }

  /** Once per fixed step. Returns false before there is a player. */
  update(world: World, dt: number): boolean {
    const at = world.get(world.player, 'transform')?.position;
    if (!at) return false;
    this.#player = world.player;
    this.#driven = undefined;
    world.each('drivable', this.#find);
    const car = this.#car;
    this.inside = car;
    this.truth.copy(car?.position ?? at);
    this.level = police.level;
    this.over = gameState.controlsLocked;
    this.surrendering = police.surrendering;
    this.down = ragdolls.limp(world.player);
    this.violent = Math.max(0, this.violent - dt);
    const { area } = police;
    if (area) {
      this.centre.copy(area.centre);
      this.radius = area.radius;
    }
    const before = this.level > 0 && this.unseen !== Infinity;
    this.seen = police.seen;
    if (this.level === 0) {
      this.unseen = Infinity;
      this.halted = this.#wanted = 0;
      this.#met = false;
      this.vehicle = undefined;
      return true;
    }
    this.#wanted += dt;
    this.#met ||= this.seen;
    if (this.seen || !before) {
      this.unseen = 0;
      // The first call says where it happened, not where the player is by now.
      this.at.copy(this.seen ? this.truth : this.centre);
      const velocity = car?.velocity ?? actors.of(world.player)?.animator.velocity;
      if (this.seen && velocity) this.velocity.copy(velocity).setY(0);
      else this.velocity.set(0, 0, 0);
      this.vehicle = this.seen ? car : undefined;
      this.speed = this.velocity.length();
      if (this.speed > 1.5) {
        this.fx = this.velocity.x / this.speed;
        this.fz = this.velocity.z / this.speed;
      } else if (car) {
        const { x, y, z, w } = car.rotation;
        this.fx = -2 * (x * z + w * y);
        this.fz = -(1 - 2 * (x * x + y * y));
      }
      this.halted = this.speed < 1.5 ? this.halted + dt : 0;
    } else {
      this.unseen += dt;
      this.halted = 0;
      if (!this.#met && this.#wanted < CALLS) {
        if (this.#wanted % CALL >= dt) return true;
        this.at.copy(this.truth);
        this.unseen = 0;
        return true;
      }
      // Somebody has called and told them.
      if (this.centre.distanceToSquared(this.at) > 30 * 30 && this.unseen > 1) {
        this.at.copy(this.centre);
        this.velocity.set(0, 0, 0);
      }
    }
    return true;
  }

  /** Where the player is, or must be by now if they have gone on as they were. The same object every time. */
  get here(): Vector3 {
    return this.#guess.copy(this.at).addScaledVector(this.velocity, Math.min(this.unseen, GUESS));
  }
}

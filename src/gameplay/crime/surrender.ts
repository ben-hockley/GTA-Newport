/** Whether an officer has got the player: with their hands up, on the ground, or in a vehicle that has stopped. */
import { actors } from '../../engine/actors.ts';
import type { InputAction, InputAxis, World } from '../../engine/contracts.ts';
import { police } from '../../engine/police.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { armoury } from '../../engine/weapons.ts';

/** Metres to an officer: close enough to give up to, to put handcuffs on, and to open the door of a car. */
export const REACH = { shout: 10, hands: 2.6, down: 4, door: 3.4 } as const;
/** Seconds: to stand still before the hands go up, and for an officer to be there in each case. */
export const HOLD = { still: 1.2, hands: 1.2, down: 0.9, door: 2.5 } as const;
/** Someone on a bridge above is not near. */
const HIGH = 2.5;
/** Metres a second below which a vehicle has stopped. */
const STOPPED = 0.7;
/** Seconds before they say it again. */
const REPEAT = 15;
const ACTIONS: readonly InputAction[] = ['sprint', 'jump', 'crouch', 'cover', 'enterVehicle', 'fire', 'aim', 'reload', 'weaponWheel'];
const AXES: readonly InputAxis[] = ['moveX', 'moveY'];

export class Surrender {
  readonly #world: World;
  #still = 0;
  #caught = 0;
  #shouted = Infinity;
  /** The hands are up. */
  up = false;

  constructor(world: World) {
    this.#world = world;
  }

  /** Metres to the nearest officer who could make an arrest. */
  #nearest(): number {
    const at = this.#world.get(this.#world.player, 'transform')?.position;
    let nearest = Infinity;
    if (!at) return nearest;
    for (const { awake, onFoot, position } of police.officers) {
      if (!awake || !onFoot || Math.abs(position.y - at.y) > HIGH) continue;
      nearest = Math.min(nearest, Math.hypot(position.x - at.x, position.z - at.z));
    }
    return nearest;
  }

  /** Returns true in the step in which the player is arrested. `seen` is by an officer. */
  step(dt: number, seen: boolean, vehicle: Vehicle | undefined): boolean {
    this.#shouted += dt;
    const near = this.#nearest();
    const { player } = this.#world;
    if (vehicle) {
      this.lower();
      return this.#count(dt, seen && near < REACH.door && Math.abs(vehicle.speed) < STOPPED && this.#world.input.axis('accelerate') === 0, HOLD.door);
    }
    if (ragdolls.limp(player)) {
      this.lower();
      return this.#count(dt, near < REACH.down, HOLD.down);
    }
    const close = seen && near < REACH.shout;
    if (close) this.#shout();
    if (!close || !this.#idle()) this.lower();
    else if (!this.up && (this.#still += dt) >= HOLD.still) this.#raise();
    return this.#count(dt, this.up && near < REACH.hands, HOLD.hands);
  }

  /** How long an officer has been there. It is lost as fast as it is won. */
  #count(dt: number, holds: boolean, seconds: number): boolean {
    this.#caught = holds ? this.#caught + dt : Math.max(0, this.#caught - dt);
    return holds && this.#caught >= seconds;
  }

  #idle(): boolean {
    const { input, player } = this.#world;
    if (!(actors.of(player)?.ready ?? false)) return false;
    for (const axis of AXES) if (input.axis(axis) !== 0) return false;
    for (const action of ACTIONS) if (input.held(action)) return false;
    return true;
  }

  #shout(): void {
    if (this.#shouted < REPEAT) return;
    this.#shouted = 0;
    this.#world.events.emit('subtitle', { speaker: 'Officer', text: 'Police! Stand still and put your hands up!', seconds: 4 });
  }

  #raise(): void {
    this.up = true;
    armoury.hold('fists');
    actors.of(this.#world.player)?.animator.play('hands-up', { over: 'upper', hold: true, blend: 0.3 });
  }

  /** They changed their mind, or it is over. */
  lower(): void {
    this.#still = 0;
    if (!this.up) return;
    this.up = false;
    const animator = actors.of(this.#world.player)?.animator;
    if (animator?.isPlaying('hands-up')) animator.stop('layer');
  }

  reset(): void {
    this.lower();
    this.#caught = 0;
    this.#shouted = Infinity;
  }
}

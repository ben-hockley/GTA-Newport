/**
 * Taking cover: running to it, leaning on it, moving along it, and coming out to shoot. It leads the player through
 * `Actor.walk` and `Actor.guard`, and says what the weapon may do.
 */
import type { RigidBody, World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { Actor } from '../../engine/actors.ts';
import type { Vec3 } from '../../engine/contracts.ts';
import { CoverFinder, createSpot, LEAN, type Spot } from './finder.ts';

/** Metres within which Q finds something, on foot and from one cover to the next. */
const REACH = 4;
const NEXT = 11;
/** Metres from the end of a cover at which one can lean round it. */
const NEAR_END = 0.75;
/** How far past the end someone comes out. */
const PAST = 0.3;
const FANS = [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.3, -2.3, Math.PI] as const;

/** What the player wants, for one step. Directions are in the world. */
export interface CoverWish {
  /** Where the stick or the keys point, no longer than 1. */
  readonly x: number;
  readonly z: number;
  /** The way the camera looks, in radians to the left of north. */
  readonly yaw: number;
  /** The cover key goes down. */
  readonly press: boolean;
  /** Something else is wanted, such as a jump. */
  readonly leave: boolean;
  readonly aim: boolean;
  readonly fire: boolean;
}

/** `lean` is in cover, `peek` out of it to aim, and `blind` in it with only the weapon out. */
export type CoverStage = 'none' | 'run' | 'lean' | 'peek' | 'blind';

export class Cover {
  stage: CoverStage = 'none';
  readonly spot: Spot = createSpot();
  /** The end of the cover that is close: 1 on the left of someone with their back to it, -1 on the right, or 0. */
  end = 0;
  /** Out over the top of it, not round its end. */
  over = false;
  /** Far enough out to shoot. */
  out = false;
  readonly finder: CoverFinder;
  readonly #next = createSpot();
  readonly #way = new Vector3();
  readonly #look = new Vector3();
  readonly #along = new Vector3();
  readonly #step = { x: 0, z: 0 };
  /** Where they lean, to come back to. */
  readonly #home = new Vector3();
  readonly #goal = new Vector3();
  readonly #before = new Vector3();
  #time = 0;
  #away = 0;
  #blind = 0;

  constructor(physics: PhysicsWorld) {
    this.finder = new CoverFinder(physics);
  }

  get active(): boolean {
    return this.stage !== 'none';
  }

  /** Lets go of the player. */
  drop(actor: Actor): void {
    if (this.stage === 'none') return;
    this.stage = 'none';
    this.end = 0;
    this.over = this.out = false;
    const { guard } = actor;
    if (guard) {
      guard.braced = false;
      guard.low = guard.face = undefined;
    }
    if (!actor.held) actor.walk(undefined);
  }

  /** Once in each fixed step. */
  step(dt: number, actor: Actor, wish: CoverWish, body?: RigidBody): void {
    const { guard } = actor;
    if (!guard) return;
    this.#look.set(-Math.sin(wish.yaw), 0, -Math.cos(wish.yaw));
    if (this.stage !== 'none' && (!actor.ready || wish.leave)) {
      this.drop(actor);
      return;
    }
    if (wish.press && actor.ready) {
      if (this.#seek(actor.feet, wish, body)) return;
      if (this.stage !== 'none') this.drop(actor);
      return;
    }
    this.#time += dt;
    if (this.stage === 'run') this.#run(dt, actor);
    else if (this.stage !== 'none') this.#hold(dt, actor, wish, body);
  }

  // --- Getting there --------------------------------------------------------------------------

  #seek(feet: Readonly<Vec3>, wish: CoverWish, body?: RigidBody): boolean {
    const inside = this.stage !== 'none';
    const pushed = Math.hypot(wish.x, wish.z) > 0.3;
    const yaw = pushed ? Math.atan2(-wish.x, -wish.z) : wish.yaw;
    for (const fan of inside ? FANS.slice(0, 3) : FANS) {
      const reach = inside ? NEXT : fan === 0 ? REACH : Math.abs(fan) < 1 ? REACH * 0.6 : 1.4;
      this.#way.set(-Math.sin(yaw + fan * (inside ? 0.4 : 1)), 0, -Math.cos(yaw + fan * (inside ? 0.4 : 1)));
      if (!this.finder.find(feet, this.#way, reach, this.#next, body)) continue;
      const { at, out, tall, collider } = this.#next;
      if (inside && Math.hypot(at.x - this.spot.at.x, at.z - this.spot.at.z) < 1.2) continue;
      this.spot.at.copy(at);
      this.spot.out.copy(out);
      this.spot.tall = tall;
      this.spot.collider = collider;
      this.stage = 'run';
      this.#time = 0;
      this.end = 0;
      this.over = this.out = false;
      return true;
    }
    return false;
  }

  #run(dt: number, actor: Actor): void {
    const { guard, feet } = actor;
    if (!guard) return;
    const { at, out } = this.spot;
    const goal = this.#goal.copy(at).addScaledVector(out, LEAN);
    const far = Math.hypot(goal.x - feet.x, goal.z - feet.z);
    guard.braced = false;
    guard.low = undefined;
    guard.face = undefined;
    if (far < 0.35 || (far < 0.8 && this.#time > 1.2)) {
      this.stage = 'lean';
      this.#away = 0;
      return;
    }
    const slow = Math.hypot(feet.x - this.#before.x, feet.z - this.#before.z) < 0.4 * dt;
    // Something is in the way.
    if (this.#time > 5 || (this.#time > 0.6 && slow)) {
      this.drop(actor);
      return;
    }
    this.#before.copy(feet);
    this.#walk(actor, (goal.x - feet.x) / far, (goal.z - feet.z) / far, Math.min(1, 0.35 + far), far > 1.6);
  }

  #walk(actor: Actor, x: number, z: number, amount: number, run = false): void {
    this.#step.x = x * amount;
    this.#step.z = z * amount;
    actor.walk(this.#step, run);
  }

  // --- In it ----------------------------------------------------------------------------------

  #hold(dt: number, actor: Actor, wish: CoverWish, body?: RigidBody): void {
    const { guard, feet } = actor;
    if (!guard) return;
    const { spot, finder } = this;
    // Left, for someone with their back to it.
    const along = this.#along.set(spot.out.z, 0, -spot.out.x);
    if (this.stage !== 'peek' || this.over) {
      const { out } = spot;
      this.#way.copy(out).negate();
      if (!finder.find(feet, this.#way, LEAN + 0.6, this.#next, body)) {
        // It has driven off, or been knocked over.
        this.#away += dt;
        if (this.#away > 0.2) this.drop(actor);
        return;
      }
      this.#away = 0;
      spot.at.copy(this.#next.at);
      spot.tall = this.#next.tall;
      spot.collider = this.#next.collider;
      out.lerp(this.#next.out, 1 - Math.exp(-dt * 12)).normalize();
      along.set(out.z, 0, -out.x);
    }
    const [left, right] = [finder.end(feet, spot.out, 1, spot.tall, NEAR_END, body), finder.end(feet, spot.out, -1, spot.tall, NEAR_END, body)];
    if (this.stage !== 'peek') {
      this.#home.copy(feet);
      this.end = this.#nearer(left, right);
    }
    this.#blind = wish.fire ? 0.45 : Math.max(0, this.#blind - dt);
    if (wish.aim) this.#comeOut(actor, wish, left, right);
    else if (this.stage === 'peek') this.#goBack(actor);
    else {
      this.stage = this.#blind > 0 && (!spot.tall || this.end !== 0) ? 'blind' : 'lean';
      this.#sidle(dt, actor, wish, left, right);
    }
  }

  /** Which end to lean round: the one in the direction of the camera if both are close. */
  #nearer(left: number, right: number): number {
    const sides = this.#look.dot(this.#along);
    if (left < NEAR_END && right < NEAR_END) return sides >= 0 ? 1 : -1;
    return left < NEAR_END ? 1 : right < NEAR_END ? -1 : 0;
  }

  #sidle(dt: number, actor: Actor, wish: CoverWish, left: number, right: number): void {
    const { guard, feet } = actor;
    if (!guard) return;
    const { out, at, tall } = this.spot;
    const along = this.#along;
    const away = wish.x * out.x + wish.z * out.z;
    this.#pulls = away > 0.75 ? this.#pulls + dt : 0;
    if (this.#pulls > 0.28) {
      this.#pulls = 0;
      this.drop(actor);
      return;
    }
    let go = wish.x * along.x + wish.z * along.z;
    if (Math.abs(go) < 0.3 || this.stage === 'blind') go = 0;
    // Not past the end.
    if ((go > 0 ? left : right) < 0.26) go = 0;
    const gap = LEAN - ((feet.x - at.x) * out.x + (feet.z - at.z) * out.z);
    const press = Math.max(-0.4, Math.min(0.4, gap * 5));
    guard.low = !tall;
    // Along low cover they creep with their head down.
    const creeps = !tall && go !== 0;
    guard.braced = !creeps;
    guard.face = creeps ? undefined : Math.atan2(-out.x, -out.z);
    const x = along.x * go + (Math.abs(gap) > 0.03 ? out.x * press : 0);
    const z = along.z * go + (Math.abs(gap) > 0.03 ? out.z * press : 0);
    this.#walk(actor, x, z, 1);
  }
  #pulls = 0;

  #comeOut(actor: Actor, wish: CoverWish, left: number, right: number): void {
    const { guard, feet } = actor;
    if (!guard) return;
    const { spot, finder } = this;
    const towards = this.#look.dot(spot.out) < 0.35;
    if (this.stage !== 'peek') {
      this.stage = 'peek';
      this.#goal.copy(feet);
      this.over = !spot.tall || !towards || this.end === 0;
      if (!this.over) {
        const metres = (this.end > 0 ? left : right) + PAST;
        this.#way.copy(this.#along).multiplyScalar(this.end);
        if (finder.free(feet, this.#way, metres)) this.#goal.addScaledVector(this.#way, metres);
        else this.over = true;
      }
    }
    guard.braced = false;
    guard.low = false;
    guard.face = wish.yaw;
    this.#to(actor, this.#goal);
    this.out = Math.hypot(this.#goal.x - feet.x, this.#goal.z - feet.z) < 0.22;
  }

  #goBack(actor: Actor): void {
    const { guard, feet } = actor;
    if (!guard) return;
    this.out = false;
    guard.low = this.over ? !this.spot.tall : undefined;
    if (this.#to(actor, this.#home) < 0.16) {
      this.stage = 'lean';
      this.over = false;
    }
    // Pushed too far away to come back.
    if (Math.hypot(this.#home.x - feet.x, this.#home.z - feet.z) > 2) this.drop(actor);
  }

  #to(actor: Actor, goal: Readonly<Vec3>): number {
    const { feet } = actor;
    const [x, z] = [goal.x - feet.x, goal.z - feet.z];
    const far = Math.hypot(x, z);
    if (far < 0.05) this.#walk(actor, 0, 0, 0);
    else this.#walk(actor, x / far, z / far, Math.min(1, far * 4));
    return far;
  }
}

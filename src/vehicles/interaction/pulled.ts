/** A driver who is pulled out: off the seat, on to the road, and up again. */
import { MathUtils, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import type { Actor, ClipRoot } from '../../engine/actors.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import type { Cabin, Side } from './cabins.ts';
import type { Footprint } from './route.ts';
import { seated, type Stand } from './paths.ts';
import { Posture } from './posture.ts';

/** Seconds until they are out of the door. */
export const DRAG = 0.6;
/** Frames of `stagger`, which goes backwards and ends on the ground. */
const FALL = { from: 10, out: 22, to: 84 } as const;
const [FALL_RATE, UP_RATE, UP_TO] = [1.35, 1.25, 62];
/** Which way they face as they fall, towards the car from straight ahead, and how far from it they are. */
const FACING = 0.45;
const ASIDE = 0.55;
const SOLID = queryGroups('static', 'vehicles');
const UP = new Vector3(0, 1, 0);
const DOWN = { x: 0, y: -1, z: 0 };

const root: ClipRoot = { x: 0, z: 0, turn: 0 };
const way = new Vector3();
const from = new Vector3();
const hit = new CastHit();
const turn = new Quaternion();

export class Pulled {
  readonly actor: Actor;
  done = false;
  readonly #physics: PhysicsWorld;
  readonly #vehicle: Vehicle;
  readonly #cabin: Cabin;
  readonly #side: Side;
  readonly #size: Footprint;
  readonly #ground: number;
  readonly #stand: Stand = { x: 0, y: 0, z: 0, heading: 0 };
  readonly #start = new Vector3();
  readonly #body = new Object3D();
  #heading = 0;
  #room = 1;
  #time = 0;
  #stage: 'drag' | 'fall' | 'up' = 'drag';

  constructor(physics: PhysicsWorld, actor: Actor, vehicle: Vehicle, cabin: Cabin, side: Side, size: Footprint, ground: number) {
    this.#physics = physics;
    this.actor = actor;
    this.#vehicle = vehicle;
    this.#cabin = cabin;
    this.#side = side;
    this.#size = size;
    this.#ground = ground;
    const { animator } = actor;
    animator.hands[0] = animator.hands[1] = animator.ankles[0] = animator.ankles[1] = undefined;
    animator.lookAt = animator.hips = undefined;
    animator.play('stagger', { from: FALL.from, to: FALL.to, rate: (FALL.out - FALL.from) / 30 / DRAG, blend: 0.4, hold: true });
  }

  /** Whether they are off the seat, so that someone else can have it. */
  get out(): boolean {
    return this.#stage !== 'drag';
  }

  fixedUpdate(dt: number): void {
    this.#time += dt;
    const { animator } = this.actor;
    if (this.#stage === 'drag' && this.#time >= DRAG) {
      this.#stage = 'fall';
      this.#time = 0;
      this.#start.copy(this.actor.object.position);
      this.#heading = 2 * Math.atan2(this.actor.object.quaternion.y, this.actor.object.quaternion.w);
      animator.mode = 'ground';
      animator.velocity.set(0, 0, 0);
      animator.play('stagger', { from: FALL.out, to: FALL.to, rate: FALL_RATE, blend: 0.12, hold: true });
      this.#look();
    } else if (this.#stage === 'fall' && this.#time >= (FALL.to - FALL.out) / 30 / FALL_RATE + 0.35) {
      this.#stage = 'up';
      this.#time = 0;
      animator.play('get-up-back', { to: UP_TO, rate: UP_RATE, blend: 0.3, hold: true });
    } else if (this.#stage === 'up' && this.#time >= UP_TO / 30 / UP_RATE) {
      this.done = true;
      this.actor.release({ feet: this.actor.object.position, heading: this.#heading });
    }
  }

  /** How much of the way back is free. */
  #look(): void {
    const clip = this.actor.clip('stagger');
    const began = clip.root(FALL.out, root).z;
    const length = Math.max(0.1, clip.root(FALL.to, root).z - began);
    way.set(Math.sin(this.#heading), 0, Math.cos(this.#heading));
    from.copy(this.#start).y += 0.5;
    const free = castRay(this.#physics, from, way, length + 0.9, SOLID, hit) ? hit.distance - 0.9 : length;
    this.#room = MathUtils.clamp(free / length, 0, 1);
  }

  update(alpha: number): void {
    const { object, animator } = this.actor;
    if (this.#stage === 'drag') {
      this.#vehicle.applyBody(this.#body, alpha);
      const stand = this.#stand;
      const seat = this.#cabin.seats[0];
      if (!seat) return;
      seated(this.actor, seat, stand);
      const share = MathUtils.smoothstep(this.#time / DRAG, 0, 1);
      stand.x = MathUtils.lerp(stand.x, this.#side * (this.#size.x + ASIDE), share);
      stand.y = MathUtils.lerp(stand.y, this.#ground, share * share);
      stand.z += share * 0.35;
      stand.heading = this.#side * FACING * share;
      Posture.place(this.actor, this.#body, stand);
      return;
    }
    if (this.#stage === 'fall') {
      const clip = this.actor.clip('stagger');
      const began = clip.root(FALL.out, root).z;
      const back = (clip.root(Math.min(FALL.to, animator.playing.frame), root).z - began) * this.#room;
      way.set(Math.sin(this.#heading), 0, Math.cos(this.#heading));
      object.position.copy(this.#start).addScaledVector(way, back);
    }
    object.quaternion.slerp(turn.setFromAxisAngle(UP, this.#heading), 0.3);
    from.copy(object.position).y += 0.9;
    if (castRay(this.#physics, from, DOWN, 2, SOLID, hit)) object.position.y = hit.point.y;
  }
}

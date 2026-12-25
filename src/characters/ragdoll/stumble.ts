/** Someone who was pushed, and keeps on their feet: a few quick steps with the arms out. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { Actor } from '../../engine/actors.ts';
import type { Vec3 } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay, castShape } from '../../engine/physics.ts';
import type { CharacterAnimator } from '../animation/animator.ts';

const SECONDS = 0.95;
/** How fast the push wears off, per second. */
const SLOWS = 1.9;
const SOLID = queryGroups('static', 'vehicles');
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
const DOWN = { x: 0, y: -1, z: 0 };
const hit = new CastHit();
const [way, middle] = [new Vector3(), new Vector3()];
let capsule: RAPIER.Capsule | undefined;

export class Stumble {
  readonly actor: Actor;
  readonly animator: CharacterAnimator;
  done = false;
  readonly #physics: PhysicsWorld;
  readonly #velocity = new Vector3();
  /** Where the feet were after the last two steps. */
  readonly #before = new Vector3();
  readonly #now = new Vector3();
  readonly #heading: number;
  #time = 0;

  constructor(physics: PhysicsWorld, actor: Actor, animator: CharacterAnimator, velocity: Readonly<Vec3>) {
    this.#physics = physics;
    this.actor = actor;
    this.animator = animator;
    this.#heading = 2 * Math.atan2(actor.object.quaternion.y, actor.object.quaternion.w);
    actor.hold();
    this.#now.copy(actor.object.position);
    this.#before.copy(this.#now);
    this.#velocity.copy(velocity).setY(0);
    animator.play('hit-body', { over: 'upper', rate: 1.25, blend: 0.12 });
  }

  fixedUpdate(dt: number): void {
    this.#time += dt;
    this.#before.copy(this.#now);
    this.#velocity.multiplyScalar(Math.exp(-SLOWS * dt));
    const speed = this.#velocity.length();
    if (speed > 0.05) {
      capsule ??= new RAPIER.Capsule(0.45, 0.28);
      way.copy(this.#velocity).divideScalar(speed);
      middle.copy(this.#now).y += 1.08;
      // Stops at a wall. A vehicle that touches them already does not hold them.
      const blocked = castShape(this.#physics, capsule, middle, UPRIGHT, way, speed * dt + 0.02, SOLID, hit) && hit.distance > 0;
      if (blocked) this.#velocity.set(0, 0, 0);
      else this.#now.addScaledVector(this.#velocity, dt);
      middle.copy(this.#now).y += 0.6;
      if (castRay(this.#physics, middle, DOWN, 1.4, SOLID, hit)) this.#now.y = hit.point.y;
    }
    if (this.#time >= SECONDS) this.end();
  }

  update(alpha: number): void {
    this.actor.object.position.lerpVectors(this.#before, this.#now, alpha);
    this.animator.velocity.copy(this.#velocity);
  }

  end(): void {
    this.done = true;
    this.actor.release({ feet: this.#now, heading: this.#heading });
    this.animator.velocity.set(0, 0, 0);
  }
}

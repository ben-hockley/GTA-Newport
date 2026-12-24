/** Someone at the wheel, until there is traffic. They run off when they are pulled out. */
import { Vector3 } from 'three/webgpu';
import type { ActorAnimator, Landing } from '../../engine/actors.ts';
import type { Vec3 } from '../../engine/contracts.ts';
import { PersonActor } from '../../characters/actor.ts';

/** Metres a second, and seconds. */
const FLEES = 4.6;
const LASTS = 9;
const UP = new Vector3(0, 1, 0);

export class Driver extends PersonActor {
  readonly feet = new Vector3();
  heading = 0;
  #left = 0;

  get ready(): boolean {
    return !this.held;
  }

  walk(): void {
    // They do as they like.
  }

  /** There is always room on this page. */
  fits(feet: Readonly<Vec3>): boolean {
    return Number.isFinite(feet.y);
  }

  override release(landing: Readonly<Landing>): void {
    super.release(landing);
    this.feet.copy(landing.feet);
    this.heading = landing.heading + Math.PI;
    this.#left = LASTS;
  }

  update(dt: number): void {
    if (this.held || this.#left <= 0) return;
    this.#left -= dt;
    const animator: ActorAnimator = this.animator;
    const speed = this.#left > 0 ? FLEES : 0;
    animator.wantedSpeed = speed;
    animator.velocity.set(0, 0, -speed).applyAxisAngle(UP, this.heading);
    this.feet.addScaledVector(animator.velocity, dt);
    this.object.position.copy(this.feet);
    this.object.quaternion.setFromAxisAngle(UP, this.heading);
  }
}

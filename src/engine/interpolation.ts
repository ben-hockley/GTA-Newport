import { Quaternion, Vector3, type Object3D } from 'three/webgpu';
import type { Quat, Transform, Vec3 } from './contracts.ts';

/**
 * Smooths something that moves in fixed steps, so that it looks right at any frame rate. Attach it
 * as the entity's `transform`, call `record` in every `fixedUpdate` after the thing has moved, and
 * `apply` in `update`.
 */
export class InterpolatedTransform implements Transform {
  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  readonly #previousPosition = new Vector3();
  readonly #previousRotation = new Quaternion();

  /** Stores where the thing is after this step. */
  record(position: Readonly<Vec3>, rotation: Readonly<Quat>): void {
    this.#previousPosition.copy(this.position);
    this.#previousRotation.copy(this.rotation);
    this.position.copy(position);
    this.rotation.set(rotation.x, rotation.y, rotation.z, rotation.w);
  }

  /** Moves without a glide in between. Use it when the thing first appears or teleports. */
  snap(position: Readonly<Vec3>, rotation: Readonly<Quat>): void {
    this.record(position, rotation);
    this.#previousPosition.copy(this.position);
    this.#previousRotation.copy(this.rotation);
  }

  /** Places the drawn object. `alpha` is the one given to `update`. */
  apply(object: Object3D, alpha: number): void {
    object.position.lerpVectors(this.#previousPosition, this.position, alpha);
    object.quaternion.slerpQuaternions(this.#previousRotation, this.rotation, alpha);
  }
}

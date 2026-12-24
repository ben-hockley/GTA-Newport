/** The ears of the player, which are where the camera is. */
import { Quaternion, Vector3 } from 'three/webgpu';
import type { PerspectiveCamera } from 'three/webgpu';
import type { Vec3 } from '../engine/contracts.ts';
import { airCutoff, doppler, loudnessAt, panOf, wallCutoff, wallVolume } from './hearing.ts';

/** More than this in a frame, in metres, is a cut to another place and not movement. */
const JUMP = 12;

/** What reaches the ears from one place. */
export interface Heard {
  distance: number;
  volume: number;
  cutoff: number;
  pan: number;
  /** Multiplies the speed of the recording. */
  rate: number;
}

export class Listener {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly right = new Vector3(1, 0, 0);
  readonly #turn = new Quaternion();
  readonly #last = new Vector3();
  readonly #moved = new Vector3();
  #placed = false;

  update(camera: PerspectiveCamera, dt: number): void {
    camera.updateMatrixWorld();
    this.position.setFromMatrixPosition(camera.matrixWorld);
    this.right.set(1, 0, 0).applyQuaternion(this.#turn.setFromRotationMatrix(camera.matrixWorld));
    if (dt > 0) {
      this.#moved.subVectors(this.position, this.#last);
      if (!this.#placed || this.#moved.length() > JUMP) this.velocity.set(0, 0, 0);
      else this.velocity.lerp(this.#moved.divideScalar(dt), 1 - Math.exp(-dt / 0.08));
      this.#last.copy(this.position);
      this.#placed = true;
    }
  }

  /** Allocates nothing. `hidden` is 0 in the open and 1 behind a wall. */
  hear(at: Readonly<Vec3>, velocity: Readonly<Vec3>, near: number, reach: number, hidden: number, out: Heard): void {
    const [dx, dy, dz] = [at.x - this.position.x, at.y - this.position.y, at.z - this.position.z];
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const { right, velocity: own } = this;
    out.distance = distance;
    out.volume = loudnessAt(distance, near, reach) * wallVolume(hidden);
    out.cutoff = wallCutoff(airCutoff(distance), hidden);
    out.pan = panOf(dx * right.x + dy * right.y + dz * right.z, distance);
    const far = Math.max(distance, 1);
    out.rate = doppler(
      -(velocity.x * dx + velocity.y * dy + velocity.z * dz) / far,
      (own.x * dx + own.y * dy + own.z * dz) / far,
    );
  }
}

import { Euler, MathUtils, type PerspectiveCamera } from 'three/webgpu';
import type { CameraView, InputState, Vec3 } from './contracts.ts';
import { clampFrame } from './loop.ts';

const SPEED = 20;
const FAST_SPEED = 150;
const MAX_PITCH = MathUtils.degToRad(89);

/** Flies anywhere, through everything. Starts where the camera is. Also moves while paused. */
export class FreeCamera implements CameraView {
  readonly #input: InputState;
  readonly #angles = new Euler(0, 0, 0, 'YXZ');
  #started = false;
  #time = 0;
  #goTo: Readonly<Vec3> | undefined;

  /** Give it the raw input, because the game's is blocked while this camera is in use. */
  constructor(input: InputState) {
    this.#input = input;
  }

  moveTo(position: Readonly<Vec3>): void {
    this.#goTo = { x: position.x, y: position.y, z: position.z };
  }

  update(camera: PerspectiveCamera): void {
    // The game's dt is 0 while paused.
    const now = performance.now();
    if (!this.#started) {
      this.#started = true;
      this.#time = now;
      this.#angles.setFromQuaternion(camera.quaternion);
      this.#angles.z = 0;
    }
    const dt = clampFrame((now - this.#time) / 1000);
    this.#time = now;

    const input = this.#input;
    this.#angles.y -= input.axis('lookX');
    this.#angles.x = MathUtils.clamp(
      this.#angles.x + input.axis('lookY'),
      -MAX_PITCH,
      MAX_PITCH,
    );
    camera.quaternion.setFromEuler(this.#angles);

    if (this.#goTo) {
      camera.position.copy(this.#goTo);
      this.#goTo = undefined;
    }
    const distance = dt * (input.held('sprint') ? FAST_SPEED : SPEED);
    camera.translateX(input.axis('moveX') * distance);
    camera.translateZ(-input.axis('moveY') * distance);
    camera.position.y += (Number(input.held('jump')) - Number(input.held('crouch'))) * distance;
  }
}

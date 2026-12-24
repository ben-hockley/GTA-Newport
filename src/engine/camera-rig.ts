import { PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu';
import type { CameraRig, CameraView, Settings } from './contracts.ts';

/** At full strength. */
// Little enough that a camera close to a wall stays out of it: see `CLEARANCE` in `camera/shoulder.ts`.
const SHAKE_METRES = 0.06;
const SHAKE_RADIANS = 0.03;

/** Runs the view on top of the stack and adds shake. */
export class ViewStackRig implements CameraRig {
  readonly camera: PerspectiveCamera;
  readonly #settings: Settings;
  #views: readonly CameraView[] = [];

  #strength = 0;
  #seconds = 0;
  #remaining = 0;
  #time = 0;
  #shaken = false;
  // Where the view left the camera, so that shake never builds up.
  readonly #position = new Vector3();
  readonly #rotation = new Quaternion();
  readonly #tilt = new Quaternion();

  constructor(settings: Settings) {
    this.#settings = settings;
    this.camera = new PerspectiveCamera(settings.camera.fieldOfView, 1, 0.1, 3000);
  }

  pushView(view: CameraView): () => void {
    const entry: CameraView = {
      update: (camera, dt, alpha) => {
        view.update(camera, dt, alpha);
      },
    };
    this.#views = [...this.#views, entry];
    return () => {
      this.#views = this.#views.filter((other) => other !== entry);
    };
  }

  shake(strength: number, seconds: number): void {
    if (seconds <= 0) return;
    const now = this.#remaining > 0 ? this.#strength * (this.#remaining / this.#seconds) : 0;
    // A small bump must not cut a big one short.
    if (strength < now) return;
    this.#strength = Math.min(1, strength);
    this.#seconds = seconds;
    this.#remaining = seconds;
  }

  /** Called by the game once per frame. */
  update(dt: number, alpha: number): void {
    const { camera } = this;
    if (this.#shaken) {
      camera.position.copy(this.#position);
      camera.quaternion.copy(this.#rotation);
      this.#shaken = false;
    }
    const fov = camera.fov;
    this.#views.at(-1)?.update(camera, dt, alpha);
    if (camera.fov !== fov) camera.updateProjectionMatrix();
    if (this.#remaining > 0) this.#applyShake(dt);
  }

  #applyShake(dt: number): void {
    const { camera } = this;
    this.#position.copy(camera.position);
    this.#rotation.copy(camera.quaternion);
    this.#shaken = true;

    const amount =
      this.#strength * (this.#remaining / this.#seconds) * this.#settings.camera.shake;
    this.#remaining -= dt;
    this.#time += dt;
    // Unrelated frequencies, in radians per second, so that no pattern shows.
    const a = Math.sin(this.#time * 71);
    const b = Math.sin(this.#time * 89 + 1);
    const c = Math.sin(this.#time * 57 + 2);
    const angle = (SHAKE_RADIANS * amount) / 2;
    this.#tilt.set(a * angle, b * angle, c * angle, 1).normalize();
    camera.quaternion.multiply(this.#tilt);
    camera.translateX(c * SHAKE_METRES * amount);
    camera.translateY(a * SHAKE_METRES * amount);
  }
}

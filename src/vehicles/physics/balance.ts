import type { Object3D } from 'three/webgpu';
import { Quaternion, Vector3 } from 'three/webgpu';

const GRAVITY = 9.81;
/** How fast a lean follows the bend, and how fast it falls or is picked up, per second. */
const [FOLLOWS, FALLS, RISES] = [7, 9, 3.2];
/** Slower than this, in m/s, it is held up by a foot and no longer by its speed. */
const SLOW = 2.5;
/** Lying on its side, in radians, and how high the line between its tyres is then, in metres. */
const [LYING, RAISED] = [1.45, 0.2];
const BACK = new Vector3(0, 0, 1);
const turn = new Quaternion();
const lift = new Vector3();

/**
 * How far a motorbike leans, in radians to the left. For the physics a bike is a narrow car that never tips over: only what
 * is drawn leans, about the line between its tyres. That keeps it as easy to ride as a car, and nobody can see the difference.
 */
export class Balance {
  lean: number;
  /** 0 while it stands. Otherwise the side it lies on: 1 the left, and -1 the right. */
  fallen: -1 | 0 | 1 = 0;
  #last: number;
  readonly #most: number;
  readonly #stand: number;

  /** Both in degrees. */
  constructor({ lean, stand }: { lean: number; stand: number }) {
    this.#most = (lean * Math.PI) / 180;
    this.#stand = (stand * Math.PI) / 180;
    this.lean = this.#last = this.#stand;
  }

  /** Once per fixed step. `turning` is in rad/s to the left. */
  step(dt: number, speed: number, turning: number, ridden: boolean): void {
    this.#last = this.lean;
    let [wanted, rate] = [0, FOLLOWS];
    if (this.fallen !== 0) [wanted, rate] = [this.fallen * LYING, FALLS];
    // As steep as it takes for its weight and the bend to be in balance.
    else if (Math.abs(speed) > SLOW) wanted = Math.min(this.#most, Math.max(-this.#most, Math.atan((speed * turning) / GRAVITY)));
    // Without a rider it rests on its stand.
    else if (!ridden) wanted = this.#stand;
    if (this.fallen === 0 && Math.abs(this.lean) > this.#most) rate = RISES;
    this.lean += (wanted - this.lean) * (1 - Math.exp(-dt * rate));
  }

  /** It still sinks onto its stand, or on its side. */
  get moves(): boolean {
    return Math.abs(this.lean - this.#last) > 1e-4;
  }

  /** Leans what has been put in its place for this frame. */
  apply(object: Object3D, alpha: number): void {
    const lean = this.#last + (this.lean - this.#last) * alpha;
    object.position.add(lift.set(0, RAISED * Math.max(0, Math.sin(Math.abs(lean)) - Math.sin(this.#most)) / (1 - Math.sin(this.#most)), 0).applyQuaternion(object.quaternion));
    object.quaternion.multiply(turn.setFromAxisAngle(BACK, lean));
  }
}

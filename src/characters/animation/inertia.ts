/**
 * Transitions that keep the body's momentum. When an animation changes, the new one starts at once, and the
 * difference from the pose just before fades out like a damped spring that starts with the body's own speed. So
 * only one animation is ever worked out, and nothing pops. After Bollo, "Inertialization", GDC 2018.
 */
import { BONE_COUNT, type Pose } from './pose.ts';

const scratch = new Float32Array(3);

/** Rotation vector of a × b⁻¹, into `scratch`. */
function difference(a: Float32Array, b: Float32Array, i: number): void {
  const [ax, ay, az, aw] = [a[i] ?? 0, a[i + 1] ?? 0, a[i + 2] ?? 0, a[i + 3] ?? 0];
  const [bx, by, bz, bw] = [-(b[i] ?? 0), -(b[i + 1] ?? 0), -(b[i + 2] ?? 0), b[i + 3] ?? 0];
  let x = aw * bx + ax * bw + ay * bz - az * by;
  let y = aw * by - ax * bz + ay * bw + az * bx;
  let z = aw * bz + ax * by - ay * bx + az * bw;
  let w = aw * bw - ax * bx - ay * by - az * bz;
  if (w < 0) [x, y, z, w] = [-x, -y, -z, -w];
  const size = Math.sqrt(x * x + y * y + z * z);
  const scale = size < 1e-6 ? 2 : (2 * Math.atan2(size, w)) / size;
  scratch[0] = x * scale;
  scratch[1] = y * scale;
  scratch[2] = z * scale;
}

/** Radians a second. Faster than any limb, so more than this is a jump in the data. */
const FASTEST = 12;

export class Inertia {
  /** Three for each bone, and then the hips' place. */
  readonly #off = new Float32Array((BONE_COUNT + 1) * 3);
  readonly #speed = new Float32Array((BONE_COUNT + 1) * 3);
  /** The last two poses that were shown. */
  readonly #shown: Pose = { turns: new Float32Array(BONE_COUNT * 4), hips: new Float32Array(3) };
  readonly #before: Pose = { turns: new Float32Array(BONE_COUNT * 4), hips: new Float32Array(3) };
  #gap = 0;
  #known = 0;
  #time = 0;
  #length = 0;
  #wanted = 0;

  /** Asks for the next pose to follow smoothly. `seconds` is how long until the old one has gone. */
  request(seconds: number): void {
    this.#wanted = Math.max(this.#wanted, seconds);
  }

  /** Forgets the past, such as after a teleport. */
  reset(): void {
    this.#known = this.#length = this.#wanted = 0;
  }

  get active(): boolean {
    return this.#length > 0;
  }

  /** Changes the new pose in place. Call it once for every pose shown. */
  apply(pose: Pose, dt: number, ranges: readonly number[]): void {
    if (this.#wanted > 0 && this.#known > 0) this.#begin(pose, dt, ranges);
    this.#wanted = 0;
    if (this.#length > 0) {
      this.#time += dt;
      if (this.#time >= this.#length) this.#length = 0;
      else this.#add(pose, ranges);
    }
    this.#before.turns.set(this.#shown.turns);
    this.#before.hips.set(this.#shown.hips);
    this.#shown.turns.set(pose.turns);
    this.#shown.hips.set(pose.hips);
    this.#gap = dt;
    this.#known = Math.min(2, this.#known + 1);
  }

  #begin(pose: Pose, dt: number, ranges: readonly number[]): void {
    const [shown, before, off, speed] = [this.#shown, this.#before, this.#off, this.#speed];
    const rate = this.#known > 1 && this.#gap > 1e-4 ? 1 / this.#gap : 0;
    for (let r = 0; r < ranges.length; r += 2) {
      const end = ranges[r + 1] ?? 0;
      for (let bone = ranges[r] ?? 0; bone < end; bone++) {
        difference(shown.turns, before.turns, bone * 4);
        for (let k = 0; k < 3; k++) speed[bone * 3 + k] = Math.min(FASTEST, Math.max(-FASTEST, (scratch[k] ?? 0) * rate));
        difference(shown.turns, pose.turns, bone * 4);
        for (let k = 0; k < 3; k++) off[bone * 3 + k] = scratch[k] ?? 0;
      }
    }
    for (let k = 0; k < 3; k++) {
      speed[BONE_COUNT * 3 + k] = Math.min(4, Math.max(-4, ((shown.hips[k] ?? 0) - (before.hips[k] ?? 0)) * rate));
      off[BONE_COUNT * 3 + k] = (shown.hips[k] ?? 0) - (pose.hips[k] ?? 0);
    }
    this.#length = this.#wanted;
    this.#time = dt > 0.1 ? this.#length : 0;
  }

  #add(pose: Pose, ranges: readonly number[]): void {
    const t = this.#time;
    // By the end, a critically damped spring this stiff has 1.7% of the difference left.
    const stiff = 6 / this.#length;
    const fade = Math.exp(-stiff * t);
    const [keep, push] = [(1 + stiff * t) * fade, t * fade];
    const { turns, hips } = pose;
    for (let r = 0; r < ranges.length; r += 2) {
      const end = ranges[r + 1] ?? 0;
      for (let bone = ranges[r] ?? 0; bone < end; bone++) {
        const from = bone * 3;
        const x = (this.#off[from] ?? 0) * keep + (this.#speed[from] ?? 0) * push;
        const y = (this.#off[from + 1] ?? 0) * keep + (this.#speed[from + 1] ?? 0) * push;
        const z = (this.#off[from + 2] ?? 0) * keep + (this.#speed[from + 2] ?? 0) * push;
        const angle = Math.sqrt(x * x + y * y + z * z);
        if (angle < 1e-4) continue;
        const scale = Math.sin(angle / 2) / angle;
        const [ax, ay, az, aw] = [x * scale, y * scale, z * scale, Math.cos(angle / 2)];
        const i = bone * 4;
        const [bx, by, bz, bw] = [turns[i] ?? 0, turns[i + 1] ?? 0, turns[i + 2] ?? 0, turns[i + 3] ?? 0];
        turns[i] = aw * bx + ax * bw + ay * bz - az * by;
        turns[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
        turns[i + 2] = aw * bz + ax * by - ay * bx + az * bw;
        turns[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
      }
    }
    for (let k = 0; k < 3; k++) {
      hips[k] = (hips[k] ?? 0) + (this.#off[BONE_COUNT * 3 + k] ?? 0) * keep + (this.#speed[BONE_COUNT * 3 + k] ?? 0) * push;
    }
  }
}

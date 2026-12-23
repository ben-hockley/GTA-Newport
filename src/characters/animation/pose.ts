/**
 * Poses as flat arrays, and the sums that blending needs. These run for every bone of every character, so
 * they take indices into arrays and make no objects.
 */
import { BONES, PARENTS } from '../appearance/kit.ts';

export const BONE_COUNT = BONES.length;

export function bone(name: string): number {
  const index = BONES.indexOf(name);
  if (index < 0) throw new Error(`the skeleton has no ${name}`);
  return index;
}

/** For each bone, the one on the other side of the body. */
export const MIRROR: Uint8Array = Uint8Array.from(
  BONES.map((name) => bone(name.startsWith('Left') ? name.replace('Left', 'Right') : name.replace('Right', 'Left'))),
);

/** Runs of bones, as first and end, first and end. */
function runs(test: (name: string) => boolean): number[] {
  const out: number[] = [];
  BONES.forEach((name, i) => {
    if (!test(name)) return;
    if (out.at(-1) === i) out[out.length - 1] = i + 1;
    else out.push(i, i + 1);
  });
  return out;
}

const isFinger = (name: string): boolean => /Hand./.test(name);
export const ALL_BONES: readonly number[] = runs(() => true);
/** Everything but the fingers, which nobody sees from a distance. */
export const MAIN_BONES: readonly number[] = runs((name) => !isFinger(name));
export const FINGERS: readonly number[] = runs(isFinger);

export type MaskName = 'upper' | 'arms' | 'leftArm' | 'rightArm';
const above = (tops: readonly string[]) => {
  const roots = new Set(tops.map(bone));
  return (name: string): boolean => {
    for (let i = bone(name); i >= 0; i = PARENTS[i] ?? -1) if (roots.has(i)) return true;
    return false;
  };
};
/** Which bones an action over the top of walking takes over. */
export const MASKS: Readonly<Record<MaskName, readonly number[]>> = {
  upper: runs(above(['Spine'])),
  arms: runs(above(['LeftShoulder', 'RightShoulder'])),
  leftArm: runs(above(['LeftShoulder'])),
  rightArm: runs(above(['RightShoulder'])),
};

export interface Pose {
  /** Four for each bone, relative to its parent. */
  readonly turns: Float32Array;
  /** Movement of the hips from where they rest, in units of their height. */
  readonly hips: Float32Array;
}

export function createPose(): Pose {
  const pose = { turns: new Float32Array(BONE_COUNT * 4), hips: new Float32Array(3) };
  for (let i = 3; i < pose.turns.length; i += 4) pose.turns[i] = 1;
  return pose;
}

export function clearPose(pose: Pose, ranges: readonly number[]): void {
  for (let r = 0; r < ranges.length; r += 2) pose.turns.fill(0, (ranges[r] ?? 0) * 4, (ranges[r + 1] ?? 0) * 4);
  pose.hips.fill(0);
}

/** Turns sums of quaternions back into rotations. */
export function finishPose({ turns }: Pose, ranges: readonly number[]): void {
  for (let r = 0; r < ranges.length; r += 2) {
    const end = (ranges[r + 1] ?? 0) * 4;
    for (let i = (ranges[r] ?? 0) * 4; i < end; i += 4) normalize(turns, i);
  }
}

export function copyBones(to: Pose, from: Pose, ranges: readonly number[]): void {
  for (let r = 0; r < ranges.length; r += 2) {
    const [start, end] = [(ranges[r] ?? 0) * 4, (ranges[r + 1] ?? 0) * 4];
    for (let i = start; i < end; i++) to.turns[i] = from.turns[i] ?? 0;
  }
}

export function normalize(q: Float32Array, i: number): void {
  const [x, y, z, w] = [q[i] ?? 0, q[i + 1] ?? 0, q[i + 2] ?? 0, q[i + 3] ?? 0];
  const size = Math.sqrt(x * x + y * y + z * z + w * w);
  if (size < 1e-8) {
    q[i] = q[i + 1] = q[i + 2] = 0;
    q[i + 3] = 1;
    return;
  }
  const scale = 1 / size;
  q[i] = x * scale;
  q[i + 1] = y * scale;
  q[i + 2] = z * scale;
  q[i + 3] = w * scale;
}

/** out[o] = a[i] × b[j]. Any of them may be the same. */
export function multiply(out: Float32Array, o: number, a: Float32Array, i: number, b: Float32Array, j: number): void {
  const [ax, ay, az, aw] = [a[i] ?? 0, a[i + 1] ?? 0, a[i + 2] ?? 0, a[i + 3] ?? 0];
  const [bx, by, bz, bw] = [b[j] ?? 0, b[j + 1] ?? 0, b[j + 2] ?? 0, b[j + 3] ?? 0];
  out[o] = aw * bx + ax * bw + ay * bz - az * by;
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

/** out[o] = a[i]⁻¹ × b[j]. */
export function unturn(out: Float32Array, o: number, a: Float32Array, i: number, b: Float32Array, j: number): void {
  const [ax, ay, az, aw] = [-(a[i] ?? 0), -(a[i + 1] ?? 0), -(a[i + 2] ?? 0), a[i + 3] ?? 0];
  const [bx, by, bz, bw] = [b[j] ?? 0, b[j + 1] ?? 0, b[j + 2] ?? 0, b[j + 3] ?? 0];
  out[o] = aw * bx + ax * bw + ay * bz - az * by;
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

/** out[o] = q[i] applied to the vector (x, y, z). */
export function rotate(out: Float32Array, o: number, q: Float32Array, i: number, x: number, y: number, z: number): void {
  const [qx, qy, qz, qw] = [q[i] ?? 0, q[i + 1] ?? 0, q[i + 2] ?? 0, q[i + 3] ?? 0];
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  out[o] = x + qw * tx + qy * tz - qz * ty;
  out[o + 1] = y + qw * ty + qz * tx - qx * tz;
  out[o + 2] = z + qw * tz + qx * ty - qy * tx;
}

/** Mixes a[i] a share of the way towards b[j], in place. */
export function lean(a: Float32Array, i: number, b: Float32Array, j: number, share: number): void {
  let dot = 0;
  for (let k = 0; k < 4; k++) dot += (a[i + k] ?? 0) * (b[j + k] ?? 0);
  const to = dot < 0 ? -share : share;
  for (let k = 0; k < 4; k++) a[i + k] = (a[i + k] ?? 0) * (1 - share) + (b[j + k] ?? 0) * to;
  normalize(a, i);
}

/** The turn that takes unit vector a to unit vector b, by the shortest way. */
export function between(out: Float32Array, o: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
  out[o] = ay * bz - az * by;
  out[o + 1] = az * bx - ax * bz;
  out[o + 2] = ax * by - ay * bx;
  out[o + 3] = 1 + ax * bx + ay * by + az * bz;
  normalize(out, o);
}

/** Where every bone ends up, and the corrections made after the clips: extra turns, and limbs that reach for a point. */
import type { Skeleton } from 'three/webgpu';
import { PARENTS } from '../appearance/kit.ts';
import { between, BONE_COUNT, multiply, normalize, type Pose, rotate } from './pose.ts';

const scratch = new Float32Array(4);
const one = new Float32Array(3);
const two = new Float32Array(3);

export class Rig {
  /** Height of the hips at rest, in metres. Clips are scaled by it. */
  readonly height: number;
  /** Three for each bone, in the character's own space. */
  readonly at = new Float32Array(BONE_COUNT * 3);
  /** Four for each bone: how far it is turned from its rest, in the character's own space. */
  readonly turn = new Float32Array(BONE_COUNT * 4);
  /** Where joints rest, in the character's own space. */
  readonly joints = new Float32Array(BONE_COUNT * 3);
  /** From the parent's joint to the bone's. */
  readonly #offsets = new Float32Array(BONE_COUNT * 3);
  readonly #extra = new Float32Array(BONE_COUNT * 4);
  readonly #hasExtra = new Uint8Array(BONE_COUNT);
  readonly #hips = new Float32Array(3);
  /** Metres added to the hips after the clip. */
  readonly shift = new Float32Array(3);

  constructor(skeleton: Skeleton) {
    skeleton.bones.forEach((bone, i) => {
      const { x, y, z } = bone.position;
      this.#offsets.set([x, y, z], i * 3);
      const inverse = skeleton.boneInverses[i]?.elements;
      this.joints.set([-(inverse?.[12] ?? 0), -(inverse?.[13] ?? 0), -(inverse?.[14] ?? 0)], i * 3);
    });
    this.#hips.set(this.#offsets.subarray(0, 3));
    this.height = this.joints[1] ?? 1;
  }

  /** Metres between a bone's joint and its parent's. */
  length(bone: number): number {
    return Math.hypot(this.#offsets[bone * 3] ?? 0, this.#offsets[bone * 3 + 1] ?? 0, this.#offsets[bone * 3 + 2] ?? 0);
  }

  /** How far above the ground a joint is when standing, with the soles of the shoes. */
  rest(bone: number): number {
    return (this.joints[bone * 3 + 1] ?? 0) + (this.#hips[1] ?? 0) - this.height;
  }

  /** Turns a bone, and all that hangs from it, about an axis of the character's space. Lasts for one `solve`. */
  addTurn(bone: number, x: number, y: number, z: number, angle: number): void {
    const half = Math.sin(angle / 2);
    scratch[0] = x * half;
    scratch[1] = y * half;
    scratch[2] = z * half;
    scratch[3] = Math.cos(angle / 2);
    const i = bone * 4;
    if (this.#hasExtra[bone]) multiply(this.#extra, i, scratch, 0, this.#extra, i);
    else this.#extra.set(scratch, i);
    this.#hasExtra[bone] = 1;
  }

  /** Changes a pose so that the hips are here, in the character's own space. */
  placeHips(pose: Pose, at: Readonly<{ x: number; y: number; z: number }>): void {
    pose.hips[0] = (at.x - (this.#hips[0] ?? 0)) / this.height;
    pose.hips[1] = (at.y - (this.#hips[1] ?? 0)) / this.height;
    pose.hips[2] = (at.z - (this.#hips[2] ?? 0)) / this.height;
  }

  /** Where hips that a clip moves by this much, in hip heights, are in the character's own space. */
  hipsAt(x: number, y: number, z: number): [x: number, y: number, z: number] {
    return [(this.#hips[0] ?? 0) + x * this.height, (this.#hips[1] ?? 0) + y * this.height, (this.#hips[2] ?? 0) + z * this.height];
  }

  /** Works out one bone from its parent. */
  place(pose: Pose, bone: number): void {
    const { at, turn } = this;
    const parent = PARENTS[bone] ?? -1;
    const [i, j] = [bone * 3, bone * 4];
    if (parent < 0) {
      for (let k = 0; k < 3; k++) at[i + k] = (this.#hips[k] ?? 0) + (pose.hips[k] ?? 0) * this.height + (this.shift[k] ?? 0);
      for (let k = 0; k < 4; k++) turn[j + k] = pose.turns[j + k] ?? 0;
    } else {
      rotate(at, i, turn, parent * 4, this.#offsets[i] ?? 0, this.#offsets[i + 1] ?? 0, this.#offsets[i + 2] ?? 0);
      for (let k = 0; k < 3; k++) at[i + k] = (at[i + k] ?? 0) + (at[parent * 3 + k] ?? 0);
      multiply(turn, j, turn, parent * 4, pose.turns, j);
    }
    if (this.#hasExtra[bone]) {
      multiply(turn, j, this.#extra, j, turn, j);
      this.#hasExtra[bone] = 0;
    }
  }

  solve(pose: Pose): void {
    for (let bone = 0; bone < BONE_COUNT; bone++) this.place(pose, bone);
  }

  /**
   * Bends a limb of two bones so that its end reaches (x, y, z), keeping the plane it bends in. (px, py, pz) is
   * where the middle joint goes if the limb was straight.
   */
  reach(upper: number, lower: number, end: number, x: number, y: number, z: number, px: number, py: number, pz: number): void {
    const { at, turn } = this;
    const [a, b, c] = [upper * 3, lower * 3, end * 3];
    const [ax, ay, az] = [at[a] ?? 0, at[a + 1] ?? 0, at[a + 2] ?? 0];
    const [bx, by, bz] = [(at[b] ?? 0) - ax, (at[b + 1] ?? 0) - ay, (at[b + 2] ?? 0) - az];
    const [cx, cy, cz] = [(at[c] ?? 0) - ax, (at[c + 1] ?? 0) - ay, (at[c + 2] ?? 0) - az];
    const [first, second] = [this.length(lower), this.length(end)];
    let [tx, ty, tz] = [x - ax, y - ay, z - az];
    const far = Math.max(1e-4, Math.hypot(tx, ty, tz));
    const reached = Math.min((first + second) * 0.9995, Math.max(Math.abs(first - second) * 1.01 + 1e-3, far));
    [tx, ty, tz] = [tx / far, ty / far, tz / far];
    const old = Math.max(1e-4, Math.hypot(cx, cy, cz));
    const [ox, oy, oz] = [cx / old, cy / old, cz / old];

    // Which way the middle joint points out, turned along with the limb.
    let along = bx * ox + by * oy + bz * oz;
    let [nx, ny, nz] = [bx - ox * along, by - oy * along, bz - oz * along];
    if (Math.hypot(nx, ny, nz) < 0.01 * first) {
      along = px * ox + py * oy + pz * oz;
      [nx, ny, nz] = [px - ox * along, py - oy * along, pz - oz * along];
    }
    between(scratch, 0, ox, oy, oz, tx, ty, tz);
    rotate(one, 0, scratch, 0, nx, ny, nz);
    const out = Math.max(1e-6, Math.hypot(one[0] ?? 0, one[1] ?? 0, one[2] ?? 0));

    const cos = Math.min(1, Math.max(-1, (first * first + reached * reached - second * second) / (2 * first * reached)));
    const [up, side] = [cos * first, (Math.sqrt(1 - cos * cos) * first) / out];
    const [mx, my, mz] = [tx * up + (one[0] ?? 0) * side, ty * up + (one[1] ?? 0) * side, tz * up + (one[2] ?? 0) * side];
    between(scratch, 0, bx / first, by / first, bz / first, mx / first, my / first, mz / first);
    multiply(turn, upper * 4, scratch, 0, turn, upper * 4);
    normalize(turn, upper * 4);
    const [ex, ey, ez] = [tx * reached, ty * reached, tz * reached];
    between(scratch, 0, (cx - bx) / second, (cy - by) / second, (cz - bz) / second, (ex - mx) / second, (ey - my) / second, (ez - mz) / second);
    multiply(turn, lower * 4, scratch, 0, turn, lower * 4);
    normalize(turn, lower * 4);
    at[b] = ax + mx;
    at[b + 1] = ay + my;
    at[b + 2] = az + mz;
    this.#carry(end, ax + ex, ay + ey, az + ez);
  }

  /** Moves a bone to a place, along with everything that hangs from it. */
  #carry(bone: number, x: number, y: number, z: number): void {
    const { at } = this;
    const i = bone * 3;
    const [dx, dy, dz] = [x - (at[i] ?? 0), y - (at[i + 1] ?? 0), z - (at[i + 2] ?? 0)];
    for (let each = bone; each < BONE_COUNT && (each === bone || (PARENTS[each] ?? -1) >= bone); each++) {
      at[each * 3] = (at[each * 3] ?? 0) + dx;
      at[each * 3 + 1] = (at[each * 3 + 1] ?? 0) + dy;
      at[each * 3 + 2] = (at[each * 3 + 2] ?? 0) + dz;
    }
  }

  /** Turns a bone on the spot by the rotation at `by[i]`, along with everything that hangs from it. */
  swing(bone: number, by: Float32Array, i: number): void {
    const { at, turn } = this;
    const b = bone * 3;
    const [x, y, z] = [at[b] ?? 0, at[b + 1] ?? 0, at[b + 2] ?? 0];
    for (let each = bone; each < BONE_COUNT && (each === bone || (PARENTS[each] ?? -1) >= bone); each++) {
      const e = each * 3;
      rotate(two, 0, by, i, (at[e] ?? 0) - x, (at[e + 1] ?? 0) - y, (at[e + 2] ?? 0) - z);
      at[e] = x + (two[0] ?? 0);
      at[e + 1] = y + (two[1] ?? 0);
      at[e + 2] = z + (two[2] ?? 0);
      multiply(turn, each * 4, by, i, turn, each * 4);
    }
  }

  /** Writes the matrices that three's skinning wants: from the resting body to the posed one. */
  write(out: Float32Array): void {
    const { at, turn, joints } = this;
    for (let bone = 0; bone < BONE_COUNT; bone++) {
      const [i, j, k] = [bone * 3, bone * 4, bone * 16];
      const x = turn[j] ?? 0;
      const y = turn[j + 1] ?? 0;
      const z = turn[j + 2] ?? 0;
      const w = turn[j + 3] ?? 0;
      const m0 = 1 - 2 * (y * y + z * z);
      const m1 = 2 * (x * y + z * w);
      const m2 = 2 * (x * z - y * w);
      const m4 = 2 * (x * y - z * w);
      const m5 = 1 - 2 * (x * x + z * z);
      const m6 = 2 * (y * z + x * w);
      const m8 = 2 * (x * z + y * w);
      const m9 = 2 * (y * z - x * w);
      const m10 = 1 - 2 * (x * x + y * y);
      const jx = joints[i] ?? 0;
      const jy = joints[i + 1] ?? 0;
      const jz = joints[i + 2] ?? 0;
      out[k] = m0;
      out[k + 1] = m1;
      out[k + 2] = m2;
      out[k + 3] = 0;
      out[k + 4] = m4;
      out[k + 5] = m5;
      out[k + 6] = m6;
      out[k + 7] = 0;
      out[k + 8] = m8;
      out[k + 9] = m9;
      out[k + 10] = m10;
      out[k + 11] = 0;
      out[k + 12] = (at[i] ?? 0) - m0 * jx - m4 * jy - m8 * jz;
      out[k + 13] = (at[i + 1] ?? 0) - m1 * jx - m5 * jy - m9 * jz;
      out[k + 14] = (at[i + 2] ?? 0) - m2 * jx - m6 * jy - m10 * jz;
      out[k + 15] = 1;
    }
  }
}

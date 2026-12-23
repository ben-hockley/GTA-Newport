/** Keeps feet where they land, and puts them on slopes, kerbs and steps. */
import type { Quaternion, Vector3 } from 'three/webgpu';
import { between, bone, rotate } from './pose.ts';
import type { Rig } from './rig.ts';

/** The ground below a point. */
export interface Ground {
  height: number;
  /** The way the surface faces. Unit length. */
  nx: number;
  ny: number;
  nz: number;
}
/**
 * Finds the ground at (x, z) in the world near the height `y`, writes it to `out` and returns true, or returns
 * false if there is none within a step of it.
 */
export type GroundProbe = (x: number, y: number, z: number, out: Ground) => boolean;

/** Metres. A foot that would have to stretch further than this from its clip lets go of the ground. */
const HOLD = 0.16;
/** Seconds in which a foot that has let go gets most of the way back to its clip. */
const RETURN = 0.09;
/** Metres by which a foot in the air clears the ground. */
const CLEAR = 0.02;
/** Seconds in which a sole settles on the ground. */
const SETTLE = 0.04;
/** How fast feet and hips follow a change in the ground. */
const FOLLOW = 18;
/** Metres. Higher or lower steps than this are not stood on. */
const STEP = 0.45;
/** Metres from the ankle back to the heel's end. */
const HEEL = 0.05;

interface Foot {
  readonly upper: number;
  readonly lower: number;
  readonly ankle: number;
  readonly ball: number;
  /** In the world, how far the foot is held from where its clip puts it. */
  x: number;
  z: number;
  /** Where the heel and the ball were in the world last time, according to the clip. */
  readonly last: Float32Array;
  known: boolean;
  down: boolean;
  /** Let go because it was too far away. It holds again after its next landing. */
  loose: boolean;
  /** Height of the ground below it in the world, smoothed. */
  ground: number;
  /** Metres added to the clip's height, to bring the sole to the ground. */
  raise: number;
  readonly normal: Float32Array;
}

const createFoot = (side: 'Left' | 'Right'): Foot => ({
  upper: bone(`${side}UpLeg`), lower: bone(`${side}Leg`), ankle: bone(`${side}Foot`), ball: bone(`${side}ToeBase`),
  x: 0, z: 0, last: new Float32Array(6), known: false, down: false, loose: false, ground: 0, raise: 0, normal: Float32Array.of(0, 1, 0),
});

const point = new Float32Array(3);
const turned = new Float32Array(4);
const ground: Ground = { height: 0, nx: 0, ny: 1, nz: 0 };

export class Feet {
  readonly #feet = [createFoot('Left'), createFoot('Right')] as const;
  /** Height that the hips' clip starts from, in the world. Follows the lower foot. */
  #base = 0;

  /** Called when a foot lands: 0 is left. The place is in the world. */
  onStep: ((foot: 0 | 1, x: number, y: number, z: number) => void) | undefined;

  reset(): void {
    for (const foot of this.#feet) {
      foot.known = foot.loose = false;
      foot.x = foot.z = 0;
    }
  }

  /** For someone in the air: bends the legs so that the soles stay above the place where the character is. */
  tuck(rig: Rig): void {
    const { at, turn } = rig;
    for (const { upper, lower, ankle, ball } of this.#feet) {
      const a = ankle * 3;
      rotate(point, 0, turn, ankle * 4, 0, -rig.rest(ankle), HEEL);
      const heel = (at[a + 1] ?? 0) + (point[1] ?? 0);
      rotate(point, 0, turn, ankle * 4, 0, -rig.rest(ball), 0);
      const low = Math.min(heel, (at[ball * 3 + 1] ?? 0) + (point[1] ?? 0));
      if (low < 0) rig.reach(upper, lower, ankle, at[a] ?? 0, (at[a + 1] ?? 0) - low, at[a + 2] ?? 0, 0, 0, -1);
    }
  }

  /**
   * `down` has 1 for the left foot and 2 for the right one, as the clip has them. `hold` keeps them from sliding.
   * The character may be moved and turned, but must stand upright in the world.
   */
  update(rig: Rig, position: Vector3, rotation: Quaternion, down: number, hold: boolean, probe: GroundProbe | undefined, dt: number): void {
    const cos = 1 - 2 * rotation.y * rotation.y;
    const sin = 2 * rotation.y * rotation.w;
    const { at, turn } = rig;
    const near = 1 - Math.exp(-FOLLOW * dt);
    let lowest = position.y;
    if (!this.#feet[0].known) this.#base = position.y;
    this.#feet.forEach((foot, side) => {
      const { ankle, ball, last } = foot;
      const isDown = (down & (1 << side)) !== 0;
      const [a, b] = [ankle * 3, ball * 3];

      // The heel and the ball, on the sole.
      rotate(point, 0, turn, ankle * 4, 0, -rig.rest(ankle), HEEL);
      const [hx, hy, hz] = [(at[a] ?? 0) + (point[0] ?? 0), (at[a + 1] ?? 0) + (point[1] ?? 0), (at[a + 2] ?? 0) + (point[2] ?? 0)];
      rotate(point, 0, turn, ankle * 4, 0, -rig.rest(ball), 0);
      const [bx, by, bz] = [(at[b] ?? 0) + (point[0] ?? 0), (at[b + 1] ?? 0) + (point[1] ?? 0), (at[b + 2] ?? 0) + (point[2] ?? 0)];
      const [hwx, hwz] = [position.x + hx * cos + hz * sin, position.z - hx * sin + hz * cos];
      const [bwx, bwz] = [position.x + bx * cos + bz * sin, position.z - bx * sin + bz * cos];

      const landed = isDown && !foot.down;
      foot.down = isDown;
      if (landed) foot.loose = false;
      // Legs of other lengths than the clip was made for leave the sole a little too high or too low.
      const low = Math.min(hy, by);
      const lift = isDown ? -low : Math.max(0, CLEAR - low);
      foot.raise += (lift - foot.raise) * (foot.known ? 1 - Math.exp(-dt / SETTLE) : 1);
      // It may take a moment to come down, but it never goes into the ground.
      foot.raise = Math.max(foot.raise, -low);
      if (isDown && hold && foot.known && !landed && !foot.loose) {
        // Whatever the part of the sole that carries the weight did since last time, undo. The weight passes
        // from the heel to the ball as the foot rolls over.
        const onBall = Math.min(1, Math.max(0, 0.5 + (hy - by) / 0.02));
        foot.x -= ((hwx - (last[0] ?? 0)) * (1 - onBall)) + ((bwx - (last[2] ?? 0)) * onBall);
        foot.z -= ((hwz - (last[1] ?? 0)) * (1 - onBall)) + ((bwz - (last[3] ?? 0)) * onBall);
        if (Math.hypot(foot.x, foot.z) > HOLD) foot.loose = true;
      } else {
        const keep = Math.exp(-dt / RETURN);
        foot.x *= keep;
        foot.z *= keep;
      }
      last[0] = hwx;
      last[1] = hwz;
      last[2] = bwx;
      last[3] = bwz;
      const follow = foot.known ? near : 1;
      foot.known = true;

      let [height, nx, ny, nz] = [position.y, 0, 1, 0];
      const [mx, mz] = [(hwx + bwx) / 2 + foot.x, (hwz + bwz) / 2 + foot.z];
      if (probe?.(mx, position.y, mz, ground)) {
        if (Math.abs(ground.height - position.y) < STEP) ({ height, nx, ny, nz } = ground);
      }
      foot.ground += (height - foot.ground) * follow;
      const { normal } = foot;
      // Into the character's space.
      normal[0] = (normal[0] ?? 0) + (nx * cos - nz * sin - (normal[0] ?? 0)) * follow;
      normal[1] = (normal[1] ?? 0) + (ny - (normal[1] ?? 0)) * follow;
      normal[2] = (normal[2] ?? 0) + (nx * sin + nz * cos - (normal[2] ?? 0)) * follow;
      lowest = Math.min(lowest, foot.ground);
      if (landed) this.onStep?.(side === 0 ? 0 : 1, mx, foot.ground, mz);
    });

    // The hips come down so that the lower foot can reach.
    this.#base += (lowest - this.#base) * near;
    const sink = this.#base - position.y;
    if (Math.abs(sink) > 1e-4) for (let i = 1; i < at.length; i += 3) at[i] = (at[i] ?? 0) + sink;

    for (const foot of this.#feet) {
      const { upper, lower, ankle, normal } = foot;
      const a = ankle * 3;
      const x = foot.x * cos - foot.z * sin;
      const z = foot.x * sin + foot.z * cos;
      const y = foot.ground - this.#base + foot.raise;
      if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 5e-4) {
        // The foot keeps its own angle.
        rig.reach(upper, lower, ankle, (at[a] ?? 0) + x, (at[a + 1] ?? 0) + y, (at[a + 2] ?? 0) + z, 0, 0, -1);
      }
      if ((normal[1] ?? 1) < 0.9998) {
        // A foot in the air is on its way to the slope, so it tilts too.
        const size = Math.hypot(normal[0] ?? 0, normal[1] ?? 0, normal[2] ?? 0) || 1;
        between(turned, 0, 0, 1, 0, (normal[0] ?? 0) / size, (normal[1] ?? 0) / size, (normal[2] ?? 0) / size);
        rig.swing(ankle, turned, 0);
      }
    }
  }
}

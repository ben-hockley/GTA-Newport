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
/** Metres from the ankle back to the part of the heel that bears weight. */
const HEEL = 0.05;
/** The outline of a shoe, in metres: behind the ankle, ahead of the ball, and to each side. */
const [BACK, TIP, SIDE] = [0.064, 0.075, 0.05];
/** Metres of room for the calf, which leans over the heel of someone who walks backwards. */
const CALF = 0.03;
/** Metres of a shoe that may touch the front of a step without the foot being lifted on to it. */
const BRUSH = 0.01;
/** Metres. Anything lower is not a step but rough ground. */
const EDGE = 0.04;
/** Metres a second at which a foot is lifted over a step. The faster it swings, the earlier it begins. */
const LIFT = 4;
/** Metres. Steps further ahead than this do not matter yet. */
const AHEAD = 0.5;
/** Seconds in which a foot comes down again behind the edge that it was lifted over. */
const LOWER = 0.06;
/** Metres by which a landing may be moved, so that the foot does not end up half in a step. */
const SHIFT = 0.16;
/** Metres a second at which a foot goes to where its landing has been moved to. */
const HURRY = 2.5;
const SIDES = [-SIDE, SIDE] as const;
const ENDS = [true, false] as const;
/** How straight a leg may get on steps before the hips come down, as a share of its length. */
const STRETCH = 0.985;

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
  /** Metres added on top, to get over the edge of a step. */
  clear: number;
  /** Where the ball was when the foot landed last, seen from the character, and how long it was in the air before. */
  placeX: number;
  placeZ: number;
  swing: number;
  /** Seconds since it left the ground, and the same for the last frame in the air. */
  since: number;
  air: number;
  /** In the world: how far its next landing is moved, where that was worked out for, and the height of the ground there. */
  aimX: number;
  aimZ: number;
  plannedX: number;
  plannedZ: number;
  landing: number;
  /** What was left to go of that move when it landed. */
  owedX: number;
  owedZ: number;
  /** Where the ball was last time, with everything that is added. */
  wasX: number;
  wasZ: number;
}

const createFoot = (side: 'Left' | 'Right'): Foot => ({
  upper: bone(`${side}UpLeg`), lower: bone(`${side}Leg`), ankle: bone(`${side}Foot`), ball: bone(`${side}ToeBase`),
  x: 0, z: 0, last: new Float32Array(6), known: false, down: false, loose: false, ground: 0, raise: 0, normal: Float32Array.of(0, 1, 0),
  clear: 0, placeX: 0, placeZ: 0, swing: 0, since: 0, air: 0, aimX: 0, aimZ: 0, owedX: 0, owedZ: 0, plannedX: NaN, plannedZ: 0, landing: 0, wasX: 0, wasZ: 0,
});

const point = new Float32Array(3);
const moved = new Float32Array(3);
const turned = new Float32Array(4);
const ground: Ground = { height: 0, nx: 0, ny: 1, nz: 0 };

export class Feet {
  readonly #feet = [createFoot('Left'), createFoot('Right')] as const;
  /** Height that the hips' clip starts from, in the world. Follows the lower foot. */
  #base = 0;
  #probe: GroundProbe | undefined;
  /** Height of the character. */
  #level = 0;
  #wasX = 0;
  #wasZ = 0;
  /** Whether they walk backwards. */
  #backs = false;

  /** Called when a foot lands: 0 is left. The place is in the world. */
  onStep: ((foot: 0 | 1, x: number, y: number, z: number) => void) | undefined;

  reset(): void {
    for (const foot of this.#feet) {
      foot.known = foot.loose = false;
      foot.x = foot.z = foot.aimX = foot.aimZ = foot.clear = foot.swing = 0;
      foot.plannedX = NaN;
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
    this.#probe = probe;
    this.#level = position.y;
    const near = 1 - Math.exp(-FOLLOW * dt);
    let lowest = position.y;
    const fresh = !this.#feet[0].known;
    if (fresh) this.#base = position.y;
    const [goX, goZ] = fresh || dt <= 0 ? [0, 0] : [(position.x - this.#wasX) / dt, (position.z - this.#wasZ) / dt];
    this.#wasX = position.x;
    this.#wasZ = position.z;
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
      foot.since = isDown ? 0 : foot.since + dt;
      if (landed) {
        foot.loose = false;
        foot.placeX = bx;
        foot.placeZ = bz;
      }
      foot.down = isDown;
      // Legs of other lengths than the clip was made for leave the sole a little too high or too low.
      const low = Math.min(hy, by);
      const lift = isDown ? -low : Math.max(0, CLEAR - low);
      foot.raise += (lift - foot.raise) * (foot.known ? 1 - Math.exp(-dt / SETTLE) : 1);
      // It may take a moment to come down, but it never goes into the ground.
      foot.raise = Math.max(foot.raise, -low);

      // Where it is going to land, as the last step did, and where it should.
      const left = isDown ? 0 : Math.max(0, foot.swing - foot.since);
      if (!isDown && foot.since > 0) foot.air = foot.since;
      if (landed) foot.swing = foot.air;
      const size = Math.hypot(bwx - hwx, bwz - hwz) || 1;
      const [fx, fz] = [(bwx - hwx) / size, (bwz - hwz) / size];
      this.#backs = goX * fx + goZ * fz < -0.5;
      const long = Math.abs(rig.joints[b + 2] ?? 0) - Math.abs(rig.joints[a + 2] ?? 0) + BACK + (this.#backs ? CALF : 0);
      if (landed) this.#plan(foot, bwx, bwz, fx, fz, long);
      else if (!isDown && foot.swing > 0) {
        this.#plan(foot, position.x + goX * left + foot.placeX * cos + foot.placeZ * sin, position.z + goZ * left - foot.placeX * sin + foot.placeZ * cos, fx, fz, long);
      }

      if (isDown && hold && foot.known && !landed && !foot.loose) {
        // Whatever the part of the sole that carries the weight did since last time, undo. The weight passes
        // from the heel to the ball as the foot rolls over.
        const onBall = Math.min(1, Math.max(0, 0.5 + (hy - by) / 0.02));
        foot.x -= ((hwx - (last[0] ?? 0)) * (1 - onBall)) + ((bwx - (last[2] ?? 0)) * onBall);
        foot.z -= ((hwz - (last[1] ?? 0)) * (1 - onBall)) + ((bwz - (last[3] ?? 0)) * onBall);
        // What was left to go when it landed.
        const owed = Math.hypot(foot.owedX, foot.owedZ);
        if (owed > 1e-4) {
          const share = Math.min(1, (HURRY * dt) / owed);
          foot.x += foot.owedX * share;
          foot.z += foot.owedZ * share;
          foot.owedX *= 1 - share;
          foot.owedZ *= 1 - share;
        }
        if (Math.hypot(foot.x - foot.aimX, foot.z - foot.aimZ) > HOLD) foot.loose = true;
      } else {
        // In time for its landing.
        const share = foot.known ? Math.max(1 - Math.exp(-dt / RETURN), Math.min(1, dt / Math.max(dt, left))) : 1;
        const [x, z] = [(foot.aimX - foot.x) * share, (foot.aimZ - foot.z) * share];
        const most = Math.min(1, (HURRY * dt) / Math.max(1e-6, Math.hypot(x, z)));
        foot.x += x * most;
        foot.z += z * most;
        foot.owedX = foot.aimX - foot.x;
        foot.owedZ = foot.aimZ - foot.z;
      }
      last[0] = hwx;
      last[1] = hwz;
      last[2] = bwx;
      last[3] = bwz;

      let [height, nx, ny, nz] = [position.y, 0, 1, 0];
      if (this.#find(bwx + foot.x, bwz + foot.z)) {
        ({ nx, ny, nz } = ground);
        // Below the middle of the foot, on the ground that the ball is on.
        height = ground.height + ((bwx - hwx) * nx + (bwz - hwz) * nz) / (2 * ny);
      }
      let follow = foot.known ? near : 1;
      if (!isDown && foot.swing > 0 && left > 0 && Math.abs(foot.landing - height) > EDGE) {
        height = foot.landing;
        follow = Math.max(near, Math.min(1, (2 * dt) / left));
      }
      foot.known = true;
      foot.ground += (height - foot.ground) * follow;
      const { normal } = foot;
      // Into the character's space.
      normal[0] = (normal[0] ?? 0) + (nx * cos - nz * sin - (normal[0] ?? 0)) * follow;
      normal[1] = (normal[1] ?? 0) + (ny - (normal[1] ?? 0)) * follow;
      normal[2] = (normal[2] ?? 0) + (nx * sin + nz * cos - (normal[2] ?? 0)) * follow;
      lowest = Math.min(lowest, foot.ground);
      if (landed) this.onStep?.(side === 0 ? 0 : 1, bwx + foot.x, foot.ground, bwz + foot.z);
    });

    // The hips come down so that the lower foot can reach.
    this.#base += (position.y + this.#sink(rig, position.y, lowest - position.y, cos, sin) - this.#base) * near;
    const sink = this.#base - position.y;
    if (Math.abs(sink) > 1e-4) for (let i = 1; i < at.length; i += 3) at[i] = (at[i] ?? 0) + sink;

    for (const foot of this.#feet) {
      const { upper, lower, ankle, normal } = foot;
      const a = ankle * 3;
      const x = foot.x * cos - foot.z * sin;
      const z = foot.x * sin + foot.z * cos;
      const y = foot.ground - this.#base + foot.raise;
      const tilts = (normal[1] ?? 1) < 0.9998;
      if (tilts) {
        const size = Math.hypot(normal[0] ?? 0, normal[1] ?? 0, normal[2] ?? 0) || 1;
        between(turned, 0, 0, 1, 0, (normal[0] ?? 0) / size, (normal[1] ?? 0) / size, (normal[2] ?? 0) / size);
      }
      if (probe) {
        const need = this.#needed(foot, rig, position, cos, sin, x, y, z, tilts, dt);
        foot.clear = Math.max(need, foot.clear * Math.exp(-dt / LOWER));
      }
      const up = y + foot.clear;
      if (Math.abs(x) + Math.abs(up) + Math.abs(z) > 5e-4) {
        // The foot keeps its own angle.
        rig.reach(upper, lower, ankle, (at[a] ?? 0) + x, (at[a + 1] ?? 0) + up, (at[a + 2] ?? 0) + z, 0, 0, -1);
      }
      // A foot in the air is on its way to the slope, so it tilts too.
      if (tilts) rig.swing(ankle, turned, 0);
    }
  }

  /**
   * How far the hips come down if the lowest foot is this far below the character. On a slope that is all the way.
   * On steps, where the legs are bent already, it is only as far as the legs need, because knees that hang low hit
   * the next step.
   */
  #sink(rig: Rig, level: number, lowest: number, cos: number, sin: number): number {
    const { at } = rig;
    let sink = 0;
    for (const { upper, lower, ankle, normal, x, z, ground, raise, clear } of this.#feet) {
      if ((normal[1] ?? 1) < 0.9998) return lowest;
      const [u, a] = [upper * 3, ankle * 3];
      const aside = (at[a] ?? 0) + x * cos - z * sin - (at[u] ?? 0);
      const ahead = (at[a + 2] ?? 0) + x * sin + z * cos - (at[u + 2] ?? 0);
      const long = (rig.length(lower) + rig.length(ankle)) * STRETCH;
      const down = (at[u + 1] ?? 0) - ((at[a + 1] ?? 0) + ground - level + raise + clear);
      sink = Math.min(sink, Math.sqrt(Math.max(0, long * long - aside * aside - ahead * ahead)) - down);
    }
    return Math.max(lowest, sink);
  }

  /** Finds ground that can be stepped on. Fills in `ground`. */
  #find(x: number, z: number): boolean {
    return this.#probe?.(x, this.#level, z, ground) === true && Math.abs(ground.height - this.#level) < STEP;
  }

  #height(x: number, z: number): number {
    return this.#find(x, z) ? ground.height : -Infinity;
  }

  /** Moves a landing of the ball at (x, z) so that no part of the shoe is in a step. `long` is from the ball to the heel's end. */
  #plan(foot: Foot, x: number, z: number, fx: number, fz: number, long: number): void {
    if (!this.#probe) {
      // Flat, at the height of the character.
      foot.landing = this.#level;
      foot.aimX = foot.aimZ = 0;
      foot.plannedX = NaN;
      return;
    }
    if (Math.hypot(x - foot.plannedX, z - foot.plannedZ) < 0.01) return;
    foot.plannedX = x;
    foot.plannedZ = z;
    foot.aimX = foot.aimZ = 0;
    if (this.#fits(foot, x, z, fx, fz, long)) return;
    for (let by = 0.01; by <= SHIFT; by += 0.01) {
      for (let way = 0; way < 4; way++) {
        const [ahead, aside] = [way === 0 ? by : way === 1 ? -by : 0, way === 2 ? by : way === 3 ? -by : 0];
        const [dx, dz] = [fx * ahead - fz * aside, fz * ahead + fx * aside];
        if (!this.#fits(foot, x + dx, z + dz, fx, fz, long)) continue;
        foot.aimX = dx;
        foot.aimZ = dz;
        return;
      }
    }
  }

  /** Whether a shoe with its ball here is on one step, or hangs over the edge of it. Fills in `landing`. */
  #fits(foot: Foot, x: number, z: number, fx: number, fz: number, long: number): boolean {
    if (!this.#find(x, z)) {
      foot.landing = this.#level;
      return false;
    }
    const { height, nx, ny, nz } = ground;
    foot.landing = height;
    const step = (ahead: number, aside: number): number => {
      const [dx, dz] = [fx * ahead - fz * aside, fz * ahead + fx * aside];
      return this.#height(x + dx, z + dz) - (height - (dx * nx + dz * nz) / ny);
    };
    const [front, back] = [TIP + 0.01, -long - 0.01];
    for (const aside of SIDES) if (step(front, aside) > EDGE || step(back, aside) > EDGE) return false;
    // The ball bears the weight, so it needs some room.
    return step(this.#backs ? 0.005 : 0.02, 0) > -EDGE && step(-0.02, 0) > -EDGE;
  }

  /** Fills in `point` with a place on the sole in the world. `moved` is how far the foot goes from where the clip has it. */
  #place(rig: Rig, position: Vector3, cos: number, sin: number, ankle: number, joint: number, tilts: boolean, aside: number, along: number): void {
    const { at, turn } = rig;
    rotate(point, 0, turn, joint * 4, aside, -rig.rest(joint), along);
    for (let i = 0; i < 3; i++) point[i] = (point[i] ?? 0) + (at[joint * 3 + i] ?? 0) - (at[ankle * 3 + i] ?? 0);
    if (tilts) rotate(point, 0, turned, 0, point[0] ?? 0, point[1] ?? 0, point[2] ?? 0);
    for (let i = 0; i < 3; i++) point[i] = (point[i] ?? 0) + (at[ankle * 3 + i] ?? 0) + (moved[i] ?? 0);
    const [x, z] = [point[0] ?? 0, point[2] ?? 0];
    point[0] = position.x + x * cos + z * sin;
    point[1] = position.y + (point[1] ?? 0);
    point[2] = position.z - x * sin + z * cos;
  }

  /** Metres that a foot has to be lifted by to stay out of the steps, now and in the next moments. */
  #needed(foot: Foot, rig: Rig, position: Vector3, cos: number, sin: number, x: number, y: number, z: number, tilts: boolean, dt: number): number {
    const { ankle, ball, down } = foot;
    moved[0] = x;
    moved[1] = y;
    moved[2] = z;
    const inset = down ? BRUSH : 0;
    let need = 0;
    for (const aside of SIDES) {
      for (const isHeel of ENDS) {
        if (isHeel) this.#place(rig, position, cos, sin, ankle, ankle, tilts, aside, BACK - inset);
        else this.#place(rig, position, cos, sin, ankle, ball, tilts, aside, inset - TIP);
        need = Math.max(need, this.#height(point[0] ?? 0, point[2] ?? 0) - (point[1] ?? 0));
      }
    }
    // An edge may also come up between them.
    this.#place(rig, position, cos, sin, ankle, ankle, tilts, 0, BACK);
    const [hx, hy, hz] = [point[0] ?? 0, point[1] ?? 0, point[2] ?? 0];
    this.#place(rig, position, cos, sin, ankle, ball, tilts, 0, 0);
    need = Math.max(need, this.#height(point[0] ?? 0, point[2] ?? 0) - (point[1] ?? 0), this.#under(hx, hy, hz));
    const [vx, vz] = dt > 0 ? [((point[0] ?? 0) - foot.wasX) / dt, ((point[2] ?? 0) - foot.wasZ) / dt] : [0, 0];
    foot.wasX = point[0] ?? 0;
    foot.wasZ = point[2] ?? 0;
    const speed = Math.hypot(vx, vz);
    if (down || speed < 0.3) return need;
    const reach = Math.min(AHEAD, (speed * STEP) / LIFT);
    for (const isHeel of ENDS) {
      if (isHeel) this.#place(rig, position, cos, sin, ankle, ankle, tilts, 0, BACK);
      else this.#place(rig, position, cos, sin, ankle, ball, tilts, 0, -TIP);
      need = Math.max(need, this.#ahead(point[0] ?? 0, point[2] ?? 0, vx / speed, vz / speed, reach, LIFT / speed) - (point[1] ?? 0));
    }
    return need;
  }

  /** Metres that the edge of a step reaches into the sole between the heel, which is here, and the ball, at `point`. */
  #under(hx: number, hy: number, hz: number): number {
    const [dx, dy, dz] = [(point[0] ?? 0) - hx, (point[1] ?? 0) - hy, (point[2] ?? 0) - hz];
    let [from, to] = [0, 1];
    let [low, high] = [this.#height(hx, hz), this.#height(hx + dx, hz + dz)];
    if (!(Math.abs(high - low) > EDGE)) return 0;
    for (let k = 0; k < 5; k++) {
      const middle = (from + to) / 2;
      const height = this.#height(hx + dx * middle, hz + dz * middle);
      if (Math.abs(height - low) > Math.abs(high - height)) [to, high] = [middle, height];
      else [from, low] = [middle, height];
    }
    return Math.max(low - (hy + dy * from), high - (hy + dy * to));
  }

  /** The highest edge of a step ahead, less `ease` for each metre up to it. */
  #ahead(x: number, z: number, dx: number, dz: number, reach: number, ease: number): number {
    let highest = -Infinity;
    let before = this.#height(x, z);
    const count = Math.ceil(reach / 0.1);
    for (let i = 1; i <= count; i++) {
      let [from, to] = [(reach * (i - 1)) / count, (reach * i) / count];
      const next = this.#height(x + dx * to, z + dz * to);
      if (next - before > EDGE) {
        let [low, high] = [before, next];
        for (let k = 0; k < 4; k++) {
          const middle = (from + to) / 2;
          const height = this.#height(x + dx * middle, z + dz * middle);
          if (height - low > high - height) [to, high] = [middle, height];
          else [from, low] = [middle, height];
        }
        if (high - low > EDGE) highest = Math.max(highest, high - from * ease);
      }
      before = next;
    }
    return highest;
  }
}

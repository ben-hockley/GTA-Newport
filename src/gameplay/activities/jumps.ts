/** Where the stunt jumps are, the shape of their ramps, and what counts as a jump. */
import type { Quat, Vec3 } from '../../engine/contracts.ts';
import data from '../../../data/activities/jumps.json' with { type: 'json' };

export interface Jump {
  readonly id: string;
  readonly name: string;
  /** The middle of the edge that one jumps from. */
  readonly x: number;
  readonly z: number;
  /** Radians clockwise from north. */
  readonly heading: number;
  /** Heights of the ground under the foot of the ramp and under its edge. */
  readonly foot: number;
  readonly lip: number;
  /** Metres to drive before the ramp. */
  readonly run: number;
  /** A landmark that is there anyway, so that no ramp is needed. */
  readonly built: boolean;
  /** Metres for gold, silver and bronze. */
  readonly medals: readonly number[];
}

interface Entry { readonly id: string; readonly name: string; readonly x: number; readonly z: number; readonly heading: number; readonly foot: number; readonly lip: number; readonly run: number; readonly built?: boolean; readonly medals: readonly number[] }

export const JUMPS: readonly Jump[] = (data as readonly Entry[]).map((jump) => ({ ...jump, heading: (jump.heading * Math.PI) / 180, built: jump.built ?? false }));

export const LENGTH = 10;
export const HALF_WIDTH = 2.1;
/** Metres along the ramp, and its height there. It starts in the ground, so that no edge stops a wheel. */
export const PROFILE = [[-1.2, -0.15], [2.5, 0.3], [5, 0.85], [7.5, 1.6], [10, 2.45]] as const;
export const HEIGHT = 2.45;
/** The deck lies this much above the ground that it was measured on. */
const CLEAR = 0.03;

export const forwardOf = ({ heading }: Pick<Jump, 'heading'>): { x: number; z: number } => ({ x: Math.sin(heading), z: -Math.cos(heading) });

/** A point of the ramp in the world: metres along it from the foot, to the right, and above the ground. */
export function onRamp(jump: Jump, along: number, right: number, up: number, out: Vec3): Vec3 {
  const { x, z } = forwardOf(jump);
  const ahead = along - LENGTH;
  out.x = jump.x + x * ahead - z * right;
  out.y = jump.foot + ((jump.lip - jump.foot) * along) / LENGTH + up + CLEAR;
  out.z = jump.z + z * ahead + x * right;
  return out;
}

/** The solid ramp: its deck, its sides and its back. */
export function solidOf(jump: Jump): { points: Float32Array; index: Uint32Array } {
  const points: number[] = [];
  const index: number[] = [];
  const at = { x: 0, y: 0, z: 0 };
  // Four in a row: the deck's left and right, and deep in the ground under them.
  for (const [along, up] of PROFILE) {
    for (const [side, height] of [[-1, up], [1, up], [-1, -1.5], [1, -1.5]] as const) {
      onRamp(jump, along, side * HALF_WIDTH, height, at);
      points.push(at.x, at.y, at.z);
    }
  }
  const face = (a: number, b: number, c: number, d: number): void => {
    index.push(a, b, c, b, d, c);
  };
  for (let row = 0; row + 1 < PROFILE.length; row++) {
    const [now, next] = [row * 4, row * 4 + 4];
    face(now, now + 1, next, next + 1);
    face(now + 2, now, next + 2, next);
    face(now + 1, now + 3, next + 1, next + 3);
  }
  const last = (PROFILE.length - 1) * 4;
  face(last, last + 1, last + 2, last + 3);
  return { points: Float32Array.from(points), index: Uint32Array.from(index) };
}

/** What is needed of a vehicle. */
export interface Jumper {
  readonly position: Readonly<Vec3>;
  readonly rotation: Readonly<Quat>;
  readonly velocity: Readonly<Vec3>;
  readonly wheels: readonly { readonly grounded: boolean }[];
}

export type Outcome =
  /** On its wheels again. `metres` is along the ground, from the edge of the ramp. */
  | { readonly kind: 'landed'; readonly jump: Jump; readonly metres: number }
  /** On its roof or side. */
  | { readonly kind: 'crashed'; readonly jump: Jump };

/** Metres a second below which one only rolls off, and metres that a jump has to be at least. */
const [SLOWEST, SHORTEST] = [8, 10];
/** Metres before and behind the edge, to its sides, and above and below it, where a jump begins. */
const [BEFORE, BEHIND, ASIDE, OFF] = [2.5, 6, 3.2, 3];
/** Seconds on the ground before a jump is over, those that it has to stay upright afterwards, and those that anyone can fly. */
const [DOWN, STEADY, LONGEST] = [0.1, 1.2, 15];
/** How upright: 1 is level and 0 on its side. */
const UPRIGHT = 0.5;

/** Watches the player's vehicle, once per fixed step. */
export class Flight {
  /** Set from the edge of the ramp until the wheels are on the ground again. */
  jump: Jump | undefined;
  readonly #jumps: readonly Jump[];
  #landed: { jump: Jump; metres: number } | undefined;
  #seconds = 0;
  #down = 0;

  constructor(jumps: readonly Jump[] = JUMPS) {
    this.#jumps = jumps;
  }

  /** Whether it waits to see how a landing ends. */
  get settling(): boolean {
    return this.#landed !== undefined;
  }

  step(dt: number, vehicle: Jumper): Outcome | undefined {
    this.#seconds += dt;
    const wheels = vehicle.wheels.reduce((sum, { grounded }) => sum + (grounded ? 1 : 0), 0);
    if (this.#landed) return this.#settle(vehicle);
    if (this.jump) return this.#fly(dt, vehicle, this.jump, wheels);
    if (wheels > 0) return undefined;
    this.jump = this.#jumps.find((jump) => leaves(jump, vehicle));
    this.#seconds = this.#down = 0;
    return undefined;
  }

  /** Forgets the jump, such as when the player gets out in the middle of it. */
  cancel(): void {
    this.jump = this.#landed = undefined;
  }

  #fly(dt: number, vehicle: Jumper, jump: Jump, wheels: number): Outcome | undefined {
    // On its roof no wheel touches anything, but it does not fall any more either.
    const { x, y, z } = vehicle.velocity;
    const lies = this.#seconds > 0.5 && Math.abs(y) < 0.3 && Math.hypot(x, z) < 3;
    this.#down = wheels >= 2 || lies ? this.#down + dt : 0;
    if (this.#seconds > LONGEST) this.cancel();
    if (this.#down < DOWN) return undefined;
    const metres = Math.hypot(vehicle.position.x - jump.x, vehicle.position.z - jump.z);
    this.jump = undefined;
    if (metres < SHORTEST) return undefined;
    this.#landed = { jump, metres };
    this.#seconds = 0;
    return undefined;
  }

  #settle(vehicle: Jumper): Outcome | undefined {
    const landed = this.#landed;
    if (!landed || this.#seconds < STEADY) return undefined;
    this.#landed = undefined;
    const { x, z } = vehicle.rotation;
    return 1 - 2 * (x * x + z * z) > UPRIGHT ? { kind: 'landed', ...landed } : { kind: 'crashed', jump: landed.jump };
  }
}

function leaves(jump: Jump, { position, velocity }: Jumper): boolean {
  const { x, z } = forwardOf(jump);
  const [dx, dz] = [position.x - jump.x, position.z - jump.z];
  const ahead = dx * x + dz * z;
  if (ahead < -BEFORE || ahead > BEHIND || Math.abs(dz * x - dx * z) > ASIDE) return false;
  if (Math.abs(position.y - jump.lip - HEIGHT) > OFF) return false;
  return velocity.x * x + velocity.z * z > SLOWEST;
}

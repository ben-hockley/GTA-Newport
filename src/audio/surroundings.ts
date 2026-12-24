/** Finds out with a few rays in each frame what is around the listener, and what is in the way of each sound. */
import { Vector3 } from 'three/webgpu';
import type { Vec3, World } from '../engine/contracts.ts';
import { queryGroups } from '../engine/layers.ts';
import { CastHit, castRay } from '../engine/physics.ts';
import { smoothstep } from './hearing.ts';

/** Belongs to one sound. */
export interface Muffler {
  /** 0 in the open and 1 behind a wall. Moves smoothly. */
  hidden: number;
  /** What the last ray said. */
  wanted: number;
}

/** How far a ceiling and a wall may be away to echo, in metres. */
const [CEILING, WALL] = [16, 24];
/** Rays for the surroundings and for sounds in each frame. */
const LOOKS = 1;
const CHECKS = 3;
/** Seconds in which a change is heard. */
const [ECHO_TIME, MUFFLE_TIME] = [0.35, 0.12];
/** Metres above the place of a sound, which is often on the ground, and short of it, so that it does not hide itself. */
const [LIFT, SHORT] = [0.8, 0.6];

const UP = [[0, 1, 0], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7]] as const;
const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4)] as const);
const DIRECTIONS = [...UP, ...AROUND].map(([x, y, z]) => new Vector3(x, y, z).normalize());

export class Surroundings {
  readonly #world: World;
  readonly #groups = queryGroups('static');
  readonly #hit = new CastHit();
  readonly #direction = new Vector3();
  readonly #found = new Uint8Array(DIRECTIONS.length);
  #next = 0;
  #check = 0;
  #seen = 0;
  #dt = 0;
  #ear: Readonly<Vec3> = { x: 0, y: 0, z: 0 };
  /** How much of the sky is covered, from 0 to 1. */
  roof = 0;
  /** How much of the echo of a tunnel, and of a smaller space, there is. */
  tunnel = 0;
  room = 0;

  constructor(world: World) {
    this.#world = world;
  }

  /** `eachPlaced` goes through the sounds in the same order every time. */
  update(ear: Readonly<Vec3>, dt: number, eachPlaced: (visit: (position: Readonly<Vec3>, muffler: Muffler) => void) => void): void {
    for (let i = 0; i < LOOKS; i++) this.#look(ear);
    let [covered, walls] = [0, 0];
    for (let i = 0; i < DIRECTIONS.length; i++) {
      if (i < UP.length) covered += (this.#found[i] ?? 0) / UP.length;
      else walls += (this.#found[i] ?? 0) / AROUND.length;
    }
    const share = 1 - Math.exp(-dt / ECHO_TIME);
    const closed = smoothstep(0.3, 0.9, covered);
    const long = smoothstep(0.4, 0.75, walls);
    this.roof += (closed - this.roof) * share;
    this.tunnel += (closed * long * 0.75 - this.tunnel) * share;
    // A street between houses answers a little, too.
    this.room += (Math.max(closed * (1 - long) * 0.6, walls * 0.1) - this.room) * share;

    this.#ear = ear;
    this.#dt = dt;
    this.#seen = 0;
    eachPlaced(this.#visit);
    this.#check = this.#seen > 0 ? (this.#check + CHECKS) % this.#seen : 0;
  }

  #look(ear: Readonly<Vec3>): void {
    const direction = DIRECTIONS[this.#next];
    if (direction) this.#found[this.#next] = Number(castRay(this.#world.physics, ear, direction, this.#next < UP.length ? CEILING : WALL, this.#groups, this.#hit));
    this.#next = (this.#next + 1) % DIRECTIONS.length;
  }

  readonly #visit = (position: Readonly<Vec3>, muffler: Muffler): void => {
    // Only some of them in each frame, in turn.
    const turn = this.#seen - this.#check;
    if (turn >= 0 && turn < CHECKS) muffler.wanted = Number(this.#isHidden(position));
    this.#seen++;
    muffler.hidden += (muffler.wanted - muffler.hidden) * (1 - Math.exp(-this.#dt / MUFFLE_TIME));
  };

  #isHidden({ x, y, z }: Readonly<Vec3>): boolean {
    const ear = this.#ear;
    const direction = this.#direction.set(x - ear.x, y + LIFT - ear.y, z - ear.z);
    const distance = direction.length();
    if (distance < SHORT * 2) return false;
    return castRay(this.#world.physics, ear, direction.divideScalar(distance), distance - SHORT, this.#groups, this.#hit);
  }
}

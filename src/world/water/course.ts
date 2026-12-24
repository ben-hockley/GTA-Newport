/** Which way the river runs at any place, how fast, and how deep it is there. */
import river from '../../../data/map/river.json';
import { LOW_WATER } from '../terrain/format.ts';
import type { HeightField } from '../terrain/heights.ts';

interface Reach {
  x: number;
  z: number;
  dx: number;
  dz: number;
  length: number;
  /** Metres along the river at its start. */
  from: number;
}

const reaches: Reach[] = [];
{
  // The outer points carry the first and last directions on past the edges of the map.
  const points = river.centreline;
  let from = 0;
  points.forEach(({ x, z }, i) => {
    const next = points[i + 1];
    if (!next) return;
    const length = Math.hypot(next.x - x, next.z - z);
    reaches.push({ x, z, dx: (next.x - x) / length, dz: (next.z - z) / length, length, from });
    from += length;
  });
}

export interface Place {
  /** Unit vector towards the sea. */
  dx: number;
  dz: number;
  /** Metres along the river from the north, and to the left of its middle as seen going downstream. */
  along: number;
  across: number;
}

/** Fills in `out`. Blends neighbouring reaches, so that bends are round. */
export function placeOnRiver(x: number, z: number, out: Place): Place {
  let [sum, dx, dz, along, across] = [0, 0, 0, 0, 0];
  for (const reach of reaches) {
    const px = x - reach.x;
    const pz = z - reach.z;
    const s = Math.min(reach.length, Math.max(0, px * reach.dx + pz * reach.dz));
    const [offX, offZ] = [px - s * reach.dx, pz - s * reach.dz];
    const squared = offX * offX + offZ * offZ;
    const weight = 1 / (squared + 60) ** 3;
    sum += weight;
    dx += reach.dx * weight;
    dz += reach.dz * weight;
    along += (reach.from + s) * weight;
    across += (px * reach.dz - pz * reach.dx) * weight;
  }
  const length = Math.hypot(dx, dz) || 1;
  out.dx = dx / length;
  out.dz = dz / length;
  out.along = along / sum;
  out.across = across / sum;
  return out;
}

/** Share of the mid-channel speed over a bed of this height: the water drags along its banks. */
export function speedOver(ground: number): number {
  return Math.min(1, Math.max(0, (-2 - ground) / (-2 - LOW_WATER))) ** 0.7;
}

/** The river's stream for things that float in it. */
export class Course {
  readonly #ground: HeightField;
  readonly #place: Place = { dx: 0, dz: 1, along: 0, across: 0 };

  constructor(ground: HeightField) {
    this.#ground = ground;
  }

  /** Velocity of the water in m/s. `stream` is the tide's. Allocates nothing. */
  flowAt(x: number, z: number, stream: number, out: { x: number; z: number }): void {
    const { dx, dz } = placeOnRiver(x, z, this.#place);
    const speed = stream * speedOver(this.#ground.heightAt(x, z));
    out.x = dx * speed;
    out.z = dz * speed;
  }
}

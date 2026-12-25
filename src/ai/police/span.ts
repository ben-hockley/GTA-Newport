/** The whole width of a road at one place, over all of its lanes. */
import { createSpot, type Network, type Track } from '../traffic/network.ts';

export interface Span {
  /** The middle, on the road. */
  x: number;
  y: number;
  z: number;
  /** Along the lane that it was measured from, as a unit vector. Its right is (-tz, tx). */
  tx: number;
  tz: number;
  /** Metres from kerb to kerb. */
  width: number;
}

const [here, there] = [createSpot(), createSpot()];
/** Metres to another carriageway of the same road that still counts. */
const REACH = 22;

export function spanAt({ tracks }: Network, track: Track, s: number): Span {
  track.at(s, here);
  const { x, y, z, tx, tz } = here;
  let [low, high] = [-track.width / 2, track.width / 2];
  for (const other of tracks) {
    if (other.road !== track.road || other.isJunction || other === track) continue;
    const at = other.nearest(x, z, other.length / 2, other.length);
    other.at(at, there);
    const [dx, dz] = [there.x - x, there.z - z];
    const aside = dx * -tz + dz * tx;
    // Beside it, not further along.
    if (Math.abs(dx * tx + dz * tz) > 3 || Math.abs(aside) > REACH || Math.abs(there.y - y) > 2) continue;
    low = Math.min(low, aside - other.width / 2);
    high = Math.max(high, aside + other.width / 2);
  }
  const middle = (low + high) / 2;
  return { x: x - tz * middle, y, z: z + tx * middle, tx, tz, width: high - low + 0.8 };
}

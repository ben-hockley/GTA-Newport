/** The arithmetic of driving: how hard to pull or brake behind something, and how long a stretch takes. */

/** Comfortable braking, and the hardest there is, in m/s². */
const COMFORT = 2.2;
export const HARDEST = 9;

/** With nothing ahead. */
export function free(v: number, wanted: number, pull: number): number {
  if (v > wanted) return Math.max(-3.5, (wanted - v) * 1.1);
  return pull * (1 - (v / Math.max(wanted, 0.1)) ** 4);
}

/**
 * Behind something `gap` metres ahead that moves at `lead`: the Intelligent Driver Model. `space` is the gap at a
 * standstill and `headway` the seconds kept on top.
 */
export function follow(v: number, gap: number, lead: number, space: number, headway: number, pull: number): number {
  if (gap < 0.1) return v > 0.2 || lead < 0.2 ? -HARDEST : -0.5;
  const wanted = space + Math.max(0, v * headway + (v * (v - lead)) / (2 * Math.sqrt(pull * COMFORT)));
  // Stands close enough, and must not creep.
  if (v < 0.3 && lead < 0.3 && gap < space + 0.8) return -1;
  return Math.max(-HARDEST, pull * (1 - (wanted / gap) ** 2));
}

/** Stopping with the bumper at a line `gap` metres ahead. */
export function halt(v: number, gap: number): number {
  if (gap < 0.35) return v < 0.05 ? -1 : -Math.min(HARDEST, 1.5 + (v * v) / 0.4);
  const needed = (v * v) / (2 * Math.max(0.1, gap - 0.25));
  // Creeps up to the line if it stopped short. In between, one turns into the other without a jerk.
  const creep = Math.min(1.6, (gap - 0.3) * 0.8 - v * 0.5);
  const brake = -Math.min(HARDEST, needed * 1.08);
  const share = Math.min(1, Math.max(0, (needed - COMFORT * 0.4) / (COMFORT * 0.35)));
  return creep + (brake - creep) * share;
}

/** Seconds to cover a distance from speed `v`, pulling away up to `top`. */
export function timeFor(distance: number, v: number, top: number, pull = 1.6): number {
  if (distance <= 0) return 0;
  if (v >= top) return distance / Math.max(v, 0.1);
  const pulling = (top * top - v * v) / (2 * pull);
  if (distance <= pulling) return (Math.sqrt(v * v + 2 * pull * distance) - v) / pull;
  return (top - v) / pull + (distance - pulling) / top;
}

/** The same for somebody who may dawdle: `slowest` is the speed in the tightest part. */
export function latest(distance: number, v: number, slowest: number): number {
  return v >= slowest ? Math.max(0, distance) / Math.max(slowest, 1) : timeFor(distance, v, slowest, 1.2);
}

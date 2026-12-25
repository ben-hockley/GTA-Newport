/** The way round a vehicle to one of its doors, seen from above and in the vehicle's own space. */

export interface Point {
  x: number;
  z: number;
}

/** Half the size of the vehicle. */
export interface Footprint {
  readonly x: number;
  readonly z: number;
}

/** Metres from the vehicle at which its corners are rounded, and closer than which nobody can walk. */
const ROUND = 0.46;
const TOUCH = 0.27;

/** Whether the straight line from a to b goes through a box about the origin. */
export function crosses(a: Readonly<Point>, b: Readonly<Point>, halfX: number, halfZ: number): boolean {
  let [from, to] = [0, 1];
  for (const [start, end, half] of [[a.x, b.x, halfX], [a.z, b.z, halfZ]] as const) {
    const way = end - start;
    if (Math.abs(way) < 1e-9) {
      if (Math.abs(start) >= half) return false;
      continue;
    }
    const [p, q] = [(-half - start) / way, (half - start) / way];
    from = Math.max(from, Math.min(p, q));
    to = Math.min(to, Math.max(p, q));
  }
  return to - from > 1e-6;
}

const corners: readonly Point[] = [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }];
const left = [0, 0, 0, 0];

const start: Point = { x: 0, z: 0 };

/** Fills in where to walk next and returns how far it is to the goal in all. */
export function nextStep(at: Readonly<Point>, goal: Readonly<Point>, size: Footprint, out: Point): number {
  const from = start;
  [from.x, from.z] = [at.x, at.z];
  const [halfX, halfZ] = [size.x + TOUCH, size.z + TOUCH];
  out.x = goal.x;
  out.z = goal.z;
  if (Math.abs(from.x) < halfX && Math.abs(from.z) < halfZ) {
    // Someone on the roof goes straight down. Whoever brushes along the side is counted as a step away from it.
    if (Math.abs(from.x) < size.x && Math.abs(from.z) < size.z) return Math.hypot(goal.x - from.x, goal.z - from.z);
    if (halfX - Math.abs(from.x) < halfZ - Math.abs(from.z)) from.x = Math.sign(from.x) * halfX;
    else from.z = Math.sign(from.z) * halfZ;
  }
  const direct = Math.hypot(goal.x - from.x, goal.z - from.z);
  if (!crosses(from, goal, halfX, halfZ)) return direct;
  corners.forEach((corner, i) => {
    corner.x = (size.x + ROUND) * (i === 0 || i === 3 ? -1 : 1);
    corner.z = (size.z + ROUND) * (i < 2 ? -1 : 1);
    left[i] = crosses(corner, goal, halfX, halfZ) ? Infinity : Math.hypot(goal.x - corner.x, goal.z - corner.z);
  });
  // Neighbours see each other, so two rounds reach the far side.
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < 4; i++) {
      for (const j of [(i + 1) % 4, (i + 3) % 4]) {
        const [a, b] = [corners[i], corners[j]];
        if (a && b) left[i] = Math.min(left[i] ?? Infinity, (left[j] ?? Infinity) + Math.hypot(a.x - b.x, a.z - b.z));
      }
    }
  }
  let best = Infinity;
  corners.forEach((corner, i) => {
    const near = Math.hypot(corner.x - from.x, corner.z - from.z);
    const length = near + (left[i] ?? Infinity);
    if (length >= best || crosses(from, corner, halfX, halfZ)) return;
    best = length;
    out.x = corner.x;
    out.z = corner.z;
  });
  return Math.min(best, 1e6);
}

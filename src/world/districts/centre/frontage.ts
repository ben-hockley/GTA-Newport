/** Turns one side of a street into straight lines that buildings can stand on. */
import { Path } from '../../props/scatter.ts';
import type { Point } from './types.ts';

/** Between a pavement and the front walls, so that no wall cuts into the pavement on a bend. */
const CLEAR = 0.12;
/** How far a straight front may lie from a curved pavement. */
const TOLERANCE = 0.3;
/** Shorter pieces than this hold no building. */
export const SHORTEST = 5;

export interface Front {
  /** From left to right as seen from the street. */
  from: Point;
  to: Point;
  /** Metres along the road of its two ends, the smaller first. */
  start: number;
  end: number;
}

interface Station {
  s: number;
  p: Point;
}

/** Douglas-Peucker: keeps the corners that matter. */
function simplify(points: readonly Station[]): Station[] {
  const [first, last] = [points[0], points.at(-1)];
  if (!first || !last || points.length < 3) return [...points];
  const [dx, dz] = [last.p[0] - first.p[0], last.p[1] - first.p[1]];
  const size = Math.hypot(dx, dz) || 1;
  let [far, at] = [0, 0];
  points.forEach(({ p }, i) => {
    const away = Math.abs((p[0] - first.p[0]) * dz - (p[1] - first.p[1]) * dx) / size;
    if (away > far) [far, at] = [away, i];
  });
  if (far <= TOLERANCE) return [first, last];
  return [...simplify(points.slice(0, at + 1)).slice(0, -1), ...simplify(points.slice(at))];
}

export interface FrontageOptions {
  line: readonly Point[];
  side: 'left' | 'right';
  /** From the middle of the road to the back of the pavement. */
  offset: number;
  from: number;
  to: number;
  gaps?: readonly (readonly [number, number])[];
}

export function frontage({ line, side, offset, from, to, gaps = [] }: FrontageOptions): Front[] {
  const path = new Path(line);
  const sign = side === 'left' ? 1 : -1;
  const fronts: Front[] = [];
  const ends = [from, ...gaps.toSorted((a, b) => a[0] - b[0]).flat(), Math.min(to, path.length)];
  for (let i = 0; i + 1 < ends.length; i += 2) {
    const [start = 0, end = 0] = [ends[i], ends[i + 1]];
    if (end - start < SHORTEST) continue;
    const steps = Math.ceil(end - start);
    const stations = Array.from({ length: steps + 1 }, (_, k): Station => {
      const s = start + ((end - start) * k) / steps;
      const { x, z } = path.at(s, sign * (offset + CLEAR));
      return { s, p: [x, z] };
    });
    const corners = simplify(stations);
    for (let k = 1; k < corners.length; k++) {
      const [a, b] = [corners[k - 1], corners[k]];
      if (!a || !b || Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) < SHORTEST) continue;
      // Whoever looks at the left side of a road has its start on their left. Across the road it is on their right.
      fronts.push(side === 'left' ? { from: a.p, to: b.p, start: a.s, end: b.s } : { from: b.p, to: a.p, start: a.s, end: b.s });
    }
  }
  return fronts;
}

/** Pill's back lanes, which issue #45 wants to be one network that a car can drive through. */
import { beforeAll, expect, test } from 'vitest';
import { footprints, overlap } from '../../../src/world/districts/layout.ts';
import { complete, type PlanFile, type Point } from '../../../src/world/districts/types.ts';
import type { Plot } from '../../../src/world/buildings/plot.ts';
import { contains, distanceToLine, roadPoints } from '../../../tools/map/geometry.ts';
import { loadMap } from '../../../tools/map/load.ts';
import buildingsJson from '../../../data/districts/pill/buildings.json' with { type: 'json' };
import planJson from '../../../data/districts/pill/plan.json' with { type: 'json' };

const plan = complete(planJson as unknown as PlanFile);
const ways = plan.zones.filter(({ id }) => /^(lane|cut|street)-/.test(id));
const middleOf = (a: Point, b: Point): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** The corners run along one side of a way and back along the other. */
const ends = (corners: readonly Point[]): [[number, number], [number, number]] => {
  const [a, b, c, d] = corners;
  if (!a || !b || !c || !d) throw new Error('a way has four corners');
  return [middleOf(a, d), middleOf(b, c)];
};
/** Half as wide as a van. */
const HALF = 1.05;

interface Solid { shape: [number, number][]; x0: number; x1: number; z0: number; z1: number }
/** What a van cannot drive through, apart from the yard walls. Working it out for 900 buildings takes seconds. */
let solid: Solid[];
beforeAll(() => {
  solid = [
    ...(buildingsJson as unknown as Plot[]).flatMap((plot) => footprints(plot).map(({ corners }) => corners)),
    ...plan.reserved.map(({ corners }) => corners),
  ].map((corners) => {
    const xs = corners.map(([x]) => x);
    const zs = corners.map(([, z]) => z);
    return { shape: corners.map(([x, z]) => [x, z]), x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
}, 60_000);

test('a van fits through every lane and back street', () => {
  const stuck: string[] = [];
  for (const { id, corners } of ways) {
    const [from, to] = ends(corners);
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    // The last metres lie under the next way.
    for (let s = 2.5; s < length - 2.5; s++) {
      const [x, z] = [from[0] + dx * s, from[1] + dz * s];
      const across = [-HALF, 0, HALF].map((side): [number, number] => [x - dz * side, z + dx * side]);
      const hit = solid.some(({ shape, x0, x1, z0, z1 }) => x > x0 - HALF && x < x1 + HALF && z > z0 - HALF && z < z1 + HALF
        && across.some((point) => contains(shape, point)))
        || plan.walls.some((wall) => distanceToLine([x, z], [wall.from, wall.to]) < HALF);
      if (hit) {
        stuck.push(`${id} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
        break;
      }
    }
  }
  expect(stuck).toEqual([]);
});

test('the lanes of each block join up, and lead out to a road', () => {
  const map = loadMap();
  const roads = map.roads.roads.map((road) => ({ line: roadPoints(road, map.roads) ?? [], reach: road.width / 2 + road.pavement.left + 1 }));
  const reached = new Set(ways.filter(({ corners }) => ends(corners).some((end) => roads.some(({ line, reach }) => distanceToLine(end, line) < reach))));
  expect(reached.size).toBeGreaterThan(20);
  for (const way of reached) for (const other of ways) if (!reached.has(other) && overlap(way.corners, other.corners) > 1) reached.add(other);
  expect(ways.filter((way) => !reached.has(way)).map(({ id }) => id)).toEqual([]);
});

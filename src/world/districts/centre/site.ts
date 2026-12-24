import { contains, roadPoints } from '../../../../tools/map/geometry.ts';
import type { Roads } from '../../../../tools/map/types.ts';
import roadsJson from '../../../../data/map/roads.json' with { type: 'json' };
import type { Plot } from '../../buildings/plot.ts';
import { Path } from '../../props/scatter.ts';
import type { Ground } from './ground.ts';
import { type Footprint, footprints } from './layout.ts';
import type { Site } from './structures.ts';
import type { Plan, Zone } from './types.ts';

const roads = roadsJson as unknown as Roads;

const ALLEY = 13;

/** Cobbles in every gap between the buildings of a row, from the pavement to the yard behind. */
export function alleys({ rows }: Plan): Zone[] {
  return rows.flatMap(({ id, road: roadId, side, gaps = [], setback = 0 }) => {
    const road = roads.roads.find((r) => r.id === roadId);
    const line = road && roadPoints(road, roads);
    if (!line) return [];
    const path = new Path(line);
    const sign = side === 'left' ? 1 : -1;
    const near = road.width / 2 + road.pavement[side] + setback - 0.3;
    return gaps.map(([from, to], i): Zone => {
      const { x, z, tx, tz } = path.at((from + to) / 2);
      const [nx, nz] = [tz * sign, -tx * sign];
      const half = (to - from) / 2 + 0.4;
      const corner = (along: number, out: number): [number, number] => [x + tx * along + nx * out, z + tz * along + nz * out];
      return { id: `${id}-alley-${String(i)}`, paving: 'granite-setts', corners: [corner(-half, near), corner(half, near), corner(half, near + ALLEY), corner(-half, near + ALLEY)] };
    });
  });
}

/** What the structures need to know about their surroundings. */
export function siteOf(ground: Ground, plots: readonly Plot[]): Site {
  let roofs: Footprint[] | undefined;
  return {
    groundAt: (x, z) => ground.heightAt(x, z),
    roofAt(x, z) {
      roofs ??= plots.flatMap(footprints);
      const above = roofs.filter(({ corners }) => contains(corners, [x, z])).map(({ top }) => top);
      return above.length > 0 ? Math.max(...above) : undefined;
    },
    road(id) {
      const road = roads.roads.find((r) => r.id === id);
      const line = road && roadPoints(road, roads);
      if (!line) throw new Error(`plan.json: there is no road called ${id}`);
      return { line, reach: road.width / 2 + road.pavement.left };
    },
  };
}

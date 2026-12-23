/** Fits the ground to the finished roads: just under them, and level with their edges. */
import { buildRoads } from '../../src/world/roads/build.ts';
import { layOut, type Way, wayHeight } from '../../src/world/roads/layout.ts';
import { GROUND_LAYERS, Surface } from '../../src/world/roads/surface.ts';
import type { GridShape } from '../../src/world/terrain/format.ts';
import type { MapData } from '../map/types.ts';
import type { Profile } from './profiles.ts';

/** How far the ground stays below a road, so that it never shows through. */
const BELOW = 0.05;
/** Half the width of ground that has to be under the road, because the grid is coarse. */
const REACH = 1.45;
/** How steep the ground may be beside a road, and how many samples out that holds. */
const VERGE_SLOPE = 0.45;
const VERGE_SAMPLES = 6;
/** Room beside a tunnel's lining. */
export const TRENCH = 2.4;

const OFFSETS = [-REACH, 0, REACH].flatMap((x) => [-REACH, 0, REACH].map((z) => [x, z] as const));

/** Changes `heights`. `keep` marks samples that something else needs exactly where they are. */
export function fitRoads(
  heights: Float32Array,
  shape: GridShape,
  map: MapData,
  profiles: readonly Profile[],
  keep: (i: number) => boolean,
): Uint8Array {
  const { minX, minZ, step, columns, rows } = shape;
  const layout = layOut(map.roads, {
    lines: profiles.map(({ id, samples }) => ({ id, samples: samples.map(({ x, z, y, support }) => [x, z, y, support]) })),
  });
  const mesh = buildRoads(layout);
  /** Roads that leave the map. The ground carries on under where they would be. */
  const leaving = layout.ways.flatMap((way) => way.arms.filter(({ node }) => node.deadEnd === 'map-edge'));
  const surface = new Surface(mesh, GROUND_LAYERS);
  const ways = new Map(layout.ways.map((way) => [way.road.id, way]));
  /** A bridge needs no ground, and a tunnel's is dug below. */
  const grounded = (piece: string, x: number, z: number): boolean => {
    const way = ways.get(piece.split('/')[0] ?? '');
    return !way || way.line.supportAt(way.line.project(x, z).along) === 'ground';
  };

  const fixed = new Uint8Array(heights.length);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * columns + column;
      const [x, z] = [minX + column * step, minZ + row * step];
      let lowest = Infinity;
      /** The lowest bridge. */
      let ceiling = Infinity;
      let over = false as boolean;
      for (const [dx, dz] of OFFSETS) {
        surface.visit(x + dx, z + dz, (y, _layer, piece) => {
          if (y >= lowest && (over || dx !== 0 || dz !== 0)) return;
          if (!grounded(piece, x + dx, z + dz)) {
            ceiling = Math.min(ceiling, y);
            return;
          }
          lowest = Math.min(lowest, y);
          if (dx === 0 && dz === 0) over = true;
        });
      }
      heights[i] = Math.min(heights[i] ?? 0, Math.min(ceiling, lowest) - BELOW);
      if (lowest === Infinity || keep(i)) continue;
      heights[i] = lowest - (over ? BELOW : BELOW / 2);
      fixed[i] = 1;
    }
  }

  for (const arm of leaving) {
    const { way } = arm;
    const reach = way.half + 4;
    const [x0, z0] = arm.at(0, 0);
    const near = (from: number, value: number): number => Math.round((value - from) / step);
    const around = Math.ceil((reach + 8) / step);
    for (let row = Math.max(0, near(minZ, z0) - around); row <= Math.min(rows - 1, near(minZ, z0) + around); row++) {
      for (let column = Math.max(0, near(minX, x0) - around); column <= Math.min(columns - 1, near(minX, x0) + around); column++) {
        const { s, e } = arm.project(minX + column * step, minZ + row * step);
        const i = row * columns + column;
        if (s >= 0 || s < -8 || Math.abs(e) > reach || keep(i)) continue;
        const edge = Math.min(wayHeight(way, arm.along(0), way.half), wayHeight(way, arm.along(0), -way.half)) - BELOW * 3;
        heights[i] = fixed[i] ? Math.min(edge, heights[i] ?? edge) : edge;
        fixed[i] = 1;
      }
    }
  }

  for (const way of layout.ways) if (way.road.tunnel) dig(way, heights, shape, fixed);

  // Spread outwards one sample at a time, so that banks start at the edge of the road.
  let rim = fixed.slice();
  for (let ring = 0; ring < VERGE_SAMPLES; ring++) {
    const next = rim.slice();
    const before = heights.slice();
    for (let row = 1; row < rows - 1; row++) {
      for (let i = row * columns + 1; i < (row + 1) * columns - 1; i++) {
        if (rim[i] || keep(i)) continue;
        let low = -Infinity;
        let high = Infinity;
        for (const [other, away] of [[i - 1, 1], [i + 1, 1], [i - columns, 1], [i + columns, 1], [i - columns - 1, Math.SQRT2], [i - columns + 1, Math.SQRT2], [i + columns - 1, Math.SQRT2], [i + columns + 1, Math.SQRT2]] as const) {
          // The hill over a tunnel stands straight up beside it.
          if (rim[other] !== 1) continue;
          const slack = away * step * VERGE_SLOPE;
          low = Math.max(low, (before[other] ?? 0) - slack);
          high = Math.min(high, (before[other] ?? 0) + slack);
        }
        if (low === -Infinity) continue;
        next[i] = 1;
        const height = before[i] ?? 0;
        heights[i] = low > high ? (low + high) / 2 : Math.min(high, Math.max(low, height));
      }
    }
    rim = next;
  }
  return fixed;
}

/** A trench for the tunnel. The game puts a roof of earth over it. */
function dig({ line, half }: Way, heights: Float32Array, { minX, minZ, step, columns, rows }: GridShape, fixed: Uint8Array): void {
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const [x, z] = [minX + column * step, minZ + row * step];
      const { along, left } = line.project(x, z);
      if (along < 0 || along > line.length || Math.abs(left) > half + TRENCH) continue;
      const i = row * columns + column;
      heights[i] = line.at(along).y - 0.3;
      fixed[i] = 2;
    }
  }
}

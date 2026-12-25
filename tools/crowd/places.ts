/** Which tiles are needed: those that people walk through or have something to do in. */
import { ORIGIN, TILE } from '../../src/ai/crowd/grid.ts';
import type { WalkFile } from '../roads/types.ts';
import { districtSpots } from './spots.ts';
import walkFile from '../../data/generated/nav/walk.json' with { type: 'json' };

/** Metres on each side of a path that people may step aside or run away to. */
const REACH = 14;
/** Tiles along the side of a chunk of `src/world/streaming/`. */
const PER_CHUNK = 4;

/** The name of the chunk that a tile is in, as in `StreamedChunk`. */
export function chunkOf(x: number, z: number): string {
  return `${String(Math.floor(x / PER_CHUNK) + ORIGIN.x / TILE / PER_CHUNK)},${String(Math.floor(z / PER_CHUNK) + ORIGIN.z / TILE / PER_CHUNK)}`;
}

/** The first tile of every square of two by two that is needed, so that neighbours follow each other. */
export function squares(): { x: number; z: number }[] {
  const found = new Map<string, { x: number; z: number }>();
  const add = (px: number, pz: number): void => {
    for (const dx of [-REACH, REACH]) {
      for (const dz of [-REACH, REACH]) {
        const x = Math.floor((px + dx - ORIGIN.x) / TILE / 2) * 2;
        const z = Math.floor((pz + dz - ORIGIN.z) / TILE / 2) * 2;
        found.set(`${String(x)},${String(z)}`, { x, z });
      }
    }
  };
  const districts = districtSpots();
  for (const { points } of [...(walkFile as unknown as WalkFile).paths, ...districts.flatMap(({ footpaths = [] }) => footpaths)]) {
    points.forEach((to, i) => {
      const from = points[i - 1] ?? to;
      const steps = Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / 8) || 1;
      for (let k = 0; k <= steps; k++) add(from[0] + ((to[0] - from[0]) * k) / steps, from[2] + ((to[2] - from[2]) * k) / steps);
    });
  }
  for (const { doors = [], activities = [], spawns = [] } of districts) for (const { x, z } of [...doors, ...activities, ...spawns]) add(x, z);
  const column = ({ x }: { x: number }): number => Math.floor(x / PER_CHUNK);
  return [...found.values()].sort((a, b) => column(a) - column(b) || (column(a) % 2 === 0 ? a.z - b.z : b.z - a.z) || a.x - b.x);
}

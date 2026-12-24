/** The squares that the world is loaded in. Runs without a graphics card. */
import { bounds as map } from '../../../tools/map/geometry.ts';
import type { StreamedChunk } from '../../engine/contracts.ts';

/** Side of a chunk, in metres. The grid starts at Old Green, so chunk edges lie on multiples of this. */
export const CHUNK_SIZE = 128;
/** Chunks along each side of a far block. */
export const FAR_CHUNKS = 4;

export const FIRST_COLUMN = Math.floor(map.minX / CHUNK_SIZE);
export const FIRST_ROW = Math.floor(map.minZ / CHUNK_SIZE);
export const COLUMNS = Math.ceil(map.maxX / CHUNK_SIZE) - FIRST_COLUMN;
export const ROWS = Math.ceil(map.maxZ / CHUNK_SIZE) - FIRST_ROW;

/** An upright box without a height, in world metres. */
export interface Area {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

/** Place of a chunk in a list of all of them, row by row. What lies outside the map belongs to its edge. */
export function chunkIndex(x: number, z: number): number {
  const column = Math.min(Math.max(Math.floor(x / CHUNK_SIZE) - FIRST_COLUMN, 0), COLUMNS - 1);
  const row = Math.min(Math.max(Math.floor(z / CHUNK_SIZE) - FIRST_ROW, 0), ROWS - 1);
  return row * COLUMNS + column;
}

export function allChunks(): StreamedChunk[] {
  return Array.from({ length: COLUMNS * ROWS }, (_, i) => {
    const column = FIRST_COLUMN + (i % COLUMNS);
    const row = FIRST_ROW + Math.floor(i / COLUMNS);
    return { id: `${String(column)},${String(row)}`, minX: column * CHUNK_SIZE, minZ: row * CHUNK_SIZE, size: CHUNK_SIZE };
  });
}

/** From a point to the nearest edge of an area. 0 inside. */
export function distanceToArea({ minX, minZ, maxX, maxZ }: Area, x: number, z: number): number {
  const dx = Math.max(minX - x, x - maxX, 0);
  const dz = Math.max(minZ - z, z - maxZ, 0);
  // Math.hypot makes garbage, and this runs for every chunk in every step.
  return Math.sqrt(dx * dx + dz * dz);
}

/** The bare hills: real heights, moved into the game's map and adjusted for looks. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { GridShape } from '../../src/world/terrain/format.ts';
import { Cog, type Area, type Raster } from './cog.ts';
import { blur, clamp, fill, fillGaps, mix, smoothstep } from './grid.ts';

const CACHE = new URL('../../.cache/terrain/', import.meta.url);

/** Welsh Government LiDAR terrain model, 1 m. See `data/terrain/README.md` for the licence. */
const LIDAR = new Cog(
  'https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_dtm_32bit_cog.tif',
  '0x8DCE488A5BF1B2C',
);

/** Metres above sea level that become 0 in the game: the real Old Green. */
const DATUM = 9;
/** Real ground below this is river, creek or dock, which the game places for itself. */
const WET = 4.8;

/** A hilltop to raise or lower to a height in world metres. */
export interface Summit {
  id: string;
  x: number;
  z: number;
  height: number;
  radius: number;
}

export type Warp = (x: number, z: number) => [easting: number, northing: number];

/** Reads the area from the cache, or else from the web. */
async function read(name: string, area: Area, step: number): Promise<Raster> {
  const key = JSON.stringify({ area, step });
  const header = new URL(`${name}.json`, CACHE);
  const data = new URL(`${name}.f32`, CACHE);
  try {
    const saved = JSON.parse(await readFile(header, 'utf8')) as { key: string; raster: Raster };
    if (saved.key === key) {
      const bytes = await readFile(data);
      const values = new Float32Array(new Uint8Array(bytes).buffer);
      return { ...saved.raster, values };
    }
  } catch {
    // Not there yet.
  }
  const raster = await LIDAR.read(area, step);
  await mkdir(CACHE, { recursive: true });
  await writeFile(data, new Uint8Array(raster.values.buffer));
  await writeFile(header, JSON.stringify({ key, raster: { ...raster, values: [] } }));
  return raster;
}

/** Evaluates the warp on every eighth sample only, because it bends slowly. */
function places(shape: GridShape, warp: Warp): (column: number, row: number) => [number, number] {
  const every = 8;
  const across = Math.ceil(shape.columns / every) + 1;
  const table: [number, number][] = [];
  for (let row = 0; row <= Math.ceil(shape.rows / every); row++) {
    for (let column = 0; column < across; column++) {
      table.push(warp(shape.minX + column * every * shape.step, shape.minZ + row * every * shape.step));
    }
  }
  return (column, row) => {
    const c = Math.floor(column / every);
    const r = Math.floor(row / every);
    const u = column / every - c;
    const v = row / every - r;
    const at = (dc: number, dr: number, axis: 0 | 1): number => table[(r + dr) * across + c + dc]?.[axis] ?? 0;
    const blend = (axis: 0 | 1): number =>
      mix(mix(at(0, 0, axis), at(1, 0, axis), u), mix(at(0, 1, axis), at(1, 1, axis), u), v);
    return [blend(0), blend(1)];
  };
}

/** Real heights above sea level on the game's grid, without water. */
export async function readNatural(name: string, shape: GridShape, step: number, warp: Warp): Promise<Float32Array> {
  const place = places(shape, warp);
  const area = { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity };
  for (let row = 0; row < shape.rows; row += 4) {
    for (let column = 0; column < shape.columns; column += 4) {
      const [easting, northing] = place(column, row);
      area.west = Math.min(area.west, easting);
      area.east = Math.max(area.east, easting);
      area.south = Math.min(area.south, northing);
      area.north = Math.max(area.north, northing);
    }
  }
  const pad = step * 8;
  const raster = await read(
    name,
    {
      west: Math.floor(area.west - pad),
      east: Math.ceil(area.east + pad),
      south: Math.floor(area.south - pad),
      north: Math.ceil(area.north + pad),
    },
    step,
  );
  const at = (column: number, row: number): number => raster.values[row * raster.columns + column] ?? NaN;
  const heights = fill(shape, (_x, _z, i) => {
    const [easting, northing] = place(i % shape.columns, Math.floor(i / shape.columns));
    const x = (easting - raster.west) / raster.step - 0.5;
    const z = (raster.north - northing) / raster.step - 0.5;
    const c = Math.floor(x);
    const r = Math.floor(z);
    const height = mix(mix(at(c, r), at(c + 1, r), x - c), mix(at(c, r + 1), at(c + 1, r + 1), x - c), z - r);
    return height < WET ? NaN : height;
  });
  fillGaps(heights, shape.columns, shape.rows);
  return heights;
}

/** Real metres above sea level to world height, inside the map. */
function lower(height: number): number {
  const y = height - DATUM;
  // The highest ridges come down, so that Celtic Manor can stand above them all and roads can climb.
  if (y > 32) return 32 + (y - 32) * 0.3;
  // The real flats lie below high tide, behind sea walls.
  return y < -1 ? -1 + (y + 1) * 0.2 : y;
}

/** Flat ground is smoothed more than hills, which removes old embankments and ditches. */
function soften(heights: Float32Array, shape: GridShape, fine: number, coarse: number): Float32Array {
  const near = blur(heights, shape, fine);
  const far = blur(heights, shape, coarse);
  return near.map((height, i) => mix(far[i] ?? 0, height, smoothstep(3, 12, far[i] ?? 0)));
}

export function shapeNear(real: Float32Array, shape: GridShape, summits: readonly Summit[]): Float32Array {
  const heights = soften(real.map(lower), shape, 7, 36);
  const raise = summits.map(({ x, z, height }) => {
    const i = Math.round((z - shape.minZ) / shape.step) * shape.columns + Math.round((x - shape.minX) / shape.step);
    return height - (heights[i] ?? 0);
  });
  return fill(shape, (x, z, i) => {
    let height = heights[i] ?? 0;
    summits.forEach((summit, n) => {
      const share = Math.exp(-((x - summit.x) ** 2 + (z - summit.z) ** 2) / summit.radius ** 2);
      height += share * (raise[n] ?? 0);
    });
    return height;
  });
}

/** Past the map's edge the hills grow back to their real height. */
export function shapeFar(real: Float32Array, shape: GridShape, inside: GridShape): Float32Array {
  const maxX = inside.minX + (inside.columns - 1) * inside.step;
  const maxZ = inside.minZ + (inside.rows - 1) * inside.step;
  return fill(shape, (x, z, i) => {
    const height = real[i] ?? 0;
    const beyond = Math.hypot(x - clamp(x, inside.minX, maxX), z - clamp(z, inside.minZ, maxZ));
    const y = height - DATUM;
    return mix(lower(height), y < -1 ? lower(height) : y, smoothstep(0, 1200, beyond));
  });
}

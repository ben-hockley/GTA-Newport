/**
 * The layout of the files in `data/terrain/`, shared by the game and by `tools/terrain/`, which
 * writes them. Must not import anything from Node.
 */

/** A grid of heights. Samples run east within a row, and rows run south. */
export interface GridShape {
  minX: number;
  minZ: number;
  /** Metres between samples. */
  step: number;
  columns: number;
  rows: number;
}

/** Length of a chunk's side in metres. */
export const CHUNK_SIZE = 128;
export const CHUNK_COLUMNS = 20;
export const CHUNK_ROWS = 19;

/**
 * The part that can be reached. It covers the map with about 30 m to spare, where the ground bends
 * to meet the backdrop.
 */
export const NEAR: GridShape = {
  minX: -1182,
  minZ: -832,
  step: 2,
  columns: (CHUNK_COLUMNS * CHUNK_SIZE) / 2 + 1,
  rows: (CHUNK_ROWS * CHUNK_SIZE) / 2 + 1,
};

const FAR_STEP = 32;
const FAR_MARGIN = 3200;

/** The backdrop: hills and mudflats out to the horizon. The near grid's edges lie on its lines. */
export const FAR: GridShape = {
  minX: NEAR.minX - FAR_MARGIN,
  minZ: NEAR.minZ - FAR_MARGIN,
  step: FAR_STEP,
  columns: (CHUNK_COLUMNS * CHUNK_SIZE + 2 * FAR_MARGIN) / FAR_STEP + 1,
  rows: (CHUNK_ROWS * CHUNK_SIZE + 2 * FAR_MARGIN) / FAR_STEP + 1,
};

/** Water levels in world metres. `src/world/water/` moves the river's surface between them. */
export const HIGH_WATER = -2.5;
export const LOW_WATER = HIGH_WATER - 6;

/** Heights are stored in steps of this many metres above `HEIGHT_BASE`. */
export const HEIGHT_UNIT = 0.005;
export const HEIGHT_BASE = -60;

const cells = ({ columns, rows }: GridShape): number => columns * rows;

/** Ground cover, 0 to 255: river mud and built-up ground. Rock and grass follow from the slope. */
export interface Cover {
  mud: Uint8Array;
  urban: Uint8Array;
}

export interface TerrainData {
  near: Float32Array;
  far: Float32Array;
  cover: Cover;
}

/**
 * Heights change smoothly, so what is stored is the difference from a guess made from three
 * neighbours, low bytes before high bytes. That deflates to about a third of the plain numbers.
 */
function guess(values: Uint16Array, columns: number, i: number): number {
  const west = i % columns > 0 ? (values[i - 1] ?? 0) : 0;
  const north = values[i - columns] ?? 0;
  if (i < columns) return west;
  if (i % columns === 0) return north;
  return west + north - (values[i - columns - 1] ?? 0);
}

function packHeights(heights: Float32Array, { columns }: GridShape): Uint8Array {
  const count = heights.length;
  const values = Uint16Array.from(heights, (height) =>
    Math.min(0xffff, Math.max(0, Math.round((height - HEIGHT_BASE) / HEIGHT_UNIT))),
  );
  const bytes = new Uint8Array(count * 2);
  for (let i = 0; i < count; i++) {
    const difference = (values[i] ?? 0) - guess(values, columns, i);
    // Zigzag: small negative numbers become small positive ones.
    const signed = (difference << 16) >> 16;
    const zigzag = ((signed << 1) ^ (signed >> 15)) & 0xffff;
    bytes[i] = zigzag & 0xff;
    bytes[count + i] = zigzag >> 8;
  }
  return bytes;
}

function unpackHeights(bytes: Uint8Array, { columns }: GridShape): Float32Array {
  const count = bytes.length / 2;
  const values = new Uint16Array(count);
  const heights = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const zigzag = (bytes[i] ?? 0) | ((bytes[count + i] ?? 0) << 8);
    values[i] = guess(values, columns, i) + ((zigzag >> 1) ^ -(zigzag & 1));
    heights[i] = HEIGHT_BASE + (values[i] ?? 0) * HEIGHT_UNIT;
  }
  return heights;
}

/** The bytes of `heights.bin` before they are deflated. */
export function pack({ near, far, cover }: TerrainData): Uint8Array {
  const parts = [packHeights(near, NEAR), packHeights(far, FAR), cover.mud, cover.urban];
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

export function unpack(bytes: Uint8Array): TerrainData {
  const near = cells(NEAR);
  const far = cells(FAR);
  if (bytes.length !== near * 4 + far * 2) {
    throw new Error('data/terrain/heights.bin does not match this version. Run npm run terrain:build');
  }
  let at = 0;
  const take = (length: number): Uint8Array => bytes.subarray(at, (at += length));
  return {
    near: unpackHeights(take(near * 2), NEAR),
    far: unpackHeights(take(far * 2), FAR),
    cover: { mud: take(near), urban: take(near) },
  };
}

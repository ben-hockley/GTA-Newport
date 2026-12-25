/** How the navigation data is cut up. `tools/crowd/` writes it and `navigation.ts` reads it. */

/** Metres along the side of a tile. A chunk of `src/world/streaming/` has four by four of them. */
export const TILE = 32;
/** North-west corner of tile 0, 0. It lies on the grid of chunks. */
export const ORIGIN = { x: -1152, y: -30, z: -896 } as const;
/** Metres above `ORIGIN` that the data covers. */
export const TALL = 200;
export const MAX_TILES = 1024;
export const MAX_POLYS = 2048;

/** What someone would walk on, as the areas of the polygons. The higher one wins where two lie on top of each other. */
export const Area = {
  /** Grass and open country. */
  open: 1,
  /** Pavements, squares, yards and floors. */
  paved: 2,
  /** Where cars drive. */
  road: 3,
  /** The part of a road that people cross. */
  crossing: 4,
} as const;

/** What the polygons are for, as the bits of their flags. */
export const Flag = { foot: 1, road: 2, crossing: 4 } as const;

/** One tile, as Detour stores it. */
export interface TileData {
  x: number;
  z: number;
  data: Uint8Array;
}

/** All tiles of a chunk in one file: their number, and for each its place, its length and its bytes. */
export function pack(tiles: readonly TileData[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(4 + tiles.reduce((sum, { data }) => sum + 12 + data.length, 0));
  const view = new DataView(out.buffer);
  view.setUint32(0, tiles.length, true);
  let at = 4;
  for (const { x, z, data } of tiles) {
    view.setUint32(at, x, true);
    view.setUint32(at + 4, z, true);
    view.setUint32(at + 8, data.length, true);
    out.set(data, at + 12);
    at += 12 + data.length;
  }
  return out;
}

export function unpack(bytes: Uint8Array): TileData[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 4;
  return Array.from({ length: view.getUint32(0, true) }, () => {
    const [x, z, length] = [view.getUint32(at, true), view.getUint32(at + 4, true), view.getUint32(at + 8, true)];
    const data = bytes.slice(at + 12, at + 12 + length);
    at += 12 + length;
    return { x, z, data };
  });
}

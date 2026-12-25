import { FAR, NEAR, unpack, type TerrainData } from './format.ts';
import { HeightField } from './heights.ts';
import quayFile from '../../../data/terrain/quays.json';
import heightsUrl from '../../../data/terrain/heights.bin?url';

export interface Quay {
  id: string;
  bank: string;
  /** Height of the quayside in world metres. */
  top: number;
  /**
   * The line of the bank, as x and z. The wall's face is `WALL_OFFSET` further out. Going along it, the water is on the
   * left of a west bank and on the right of an east one.
   */
  points: number[][];
}

/** A dock whose gates hold its water at one level, whatever the tide does. */
export interface Basin {
  id: string;
  /** Height of its water in world metres, above every tide. */
  level: number;
  /** Edge of the water, as x and z. */
  outline: number[][];
}

export interface Terrain {
  near: HeightField;
  far: HeightField;
  cover: TerrainData['cover'];
  quays: readonly Quay[];
  basins: readonly Basin[];
}

async function load(): Promise<Terrain> {
  const response = await fetch(heightsUrl);
  if (!response.ok || !response.body) throw new Error(`Could not load the terrain: ${String(response.status)}`);
  const plain = response.body.pipeThrough(new DecompressionStream('deflate-raw'));
  const { near, far, cover } = unpack(new Uint8Array(await new Response(plain).arrayBuffer()));
  return { near: new HeightField(NEAR, near), far: new HeightField(FAR, far), cover, ...quayFile };
}

let terrain: Promise<Terrain> | undefined;

/** The ground's heights and cover. Loaded once, however often it is asked for. */
export function loadTerrain(): Promise<Terrain> {
  terrain ??= load();
  return terrain;
}

import { FAR, NEAR, unpack, type TerrainData } from './format.ts';
import { HeightField } from './heights.ts';
import quayFile from '../../../data/terrain/quays.json';
import heightsUrl from '../../../data/terrain/heights.bin?url';

export interface Quay {
  id: string;
  bank: string;
  /** Height of the quayside in world metres. */
  top: number;
  /** The line of the bank, north to south, as x and z. The wall's face is `WALL_OFFSET` further out. */
  points: number[][];
}

export interface Terrain {
  near: HeightField;
  far: HeightField;
  cover: TerrainData['cover'];
  quays: readonly Quay[];
}

async function load(): Promise<Terrain> {
  const response = await fetch(heightsUrl);
  if (!response.ok || !response.body) throw new Error(`Could not load the terrain: ${String(response.status)}`);
  const plain = response.body.pipeThrough(new DecompressionStream('deflate-raw'));
  const { near, far, cover } = unpack(new Uint8Array(await new Response(plain).arrayBuffer()));
  return { near: new HeightField(NEAR, near), far: new HeightField(FAR, far), cover, quays: quayFile.quays };
}

let terrain: Promise<Terrain> | undefined;

/** The ground's heights and cover. Loaded once, however often it is asked for. */
export function loadTerrain(): Promise<Terrain> {
  terrain ??= load();
  return terrain;
}

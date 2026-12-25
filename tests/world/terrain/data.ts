import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { NEAR, unpack } from '../../../src/world/terrain/format.ts';
import { HeightField } from '../../../src/world/terrain/heights.ts';
import type { Basin, Quay } from '../../../src/world/terrain/load.ts';

const folder = new URL('../../../data/terrain/', import.meta.url);

export const terrain = unpack(new Uint8Array(inflateRawSync(readFileSync(new URL('heights.bin', folder)))));
export const ground = new HeightField(NEAR, terrain.near);
export const { quays, basins } = JSON.parse(readFileSync(new URL('quays.json', folder), 'utf8')) as { quays: Quay[]; basins: Basin[] };

export interface Line {
  id: string;
  kind: 'road' | 'rail';
  samples: [x: number, z: number, y: number, support: 'ground' | 'bridge' | 'tunnel'][];
}
export const { lines } = JSON.parse(readFileSync(new URL('profiles.json', folder), 'utf8')) as { lines: Line[] };

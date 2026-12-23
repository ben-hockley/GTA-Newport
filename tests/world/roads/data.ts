import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { buildRoads } from '../../../src/world/roads/build.ts';
import { layOut } from '../../../src/world/roads/layout.ts';
import { GROUND_LAYERS, Surface } from '../../../src/world/roads/surface.ts';
import { NEAR, unpack } from '../../../src/world/terrain/format.ts';
import { HeightField } from '../../../src/world/terrain/heights.ts';
import { map, profiles } from '../props/data.ts';

export { map, profiles } from '../props/data.ts';

export const terrain = new HeightField(NEAR, unpack(new Uint8Array(inflateRawSync(readFileSync('data/terrain/heights.bin')))).near);
export const layout = layOut(map.roads, profiles);
export const mesh = buildRoads(layout, (x, z) => terrain.heightAt(x, z));
export const surface = new Surface(mesh, GROUND_LAYERS);
/** What cars drive on, and what they must not run into. */
export const carriageway = new Surface(mesh, ['asphalt', 'asphalt-worn', 'paving-granite']);
export const raised = new Surface(mesh, ['concrete-ground', 'concrete-cast', 'paving-slabs', 'asphalt-footway', 'grass', 'grass-rough']);

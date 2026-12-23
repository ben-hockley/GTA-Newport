import type { Roads } from '../../../tools/map/types.ts';
import roadsJson from '../../../data/map/roads.json';
import { loadTerrain } from '../terrain/load.ts';
import { buildRoads } from './build.ts';
import { type Layout, layOut } from './layout.ts';
import type { MeshBuilder } from './mesh.ts';
import { GROUND_LAYERS, Surface } from './surface.ts';

export interface BuiltRoads {
  layout: Layout;
  mesh: MeshBuilder;
  surface: Surface;
}

async function load(): Promise<BuiltRoads> {
  const [{ default: profiles }, { near }] = await Promise.all([import('../../../data/terrain/profiles.json'), loadTerrain()]);
  // The JSON's strings and pairs are wider than the types in `tools/map/types.ts`, which its tests check.
  const layout = layOut(roadsJson as unknown as Roads, profiles);
  const mesh = buildRoads(layout, (x, z) => near.heightAt(x, z));
  return { layout, mesh, surface: new Surface(mesh, GROUND_LAYERS) };
}

let roads: Promise<BuiltRoads> | undefined;

/** The shape of every road. Worked out once, however often it is asked for. */
export function loadRoads(): Promise<BuiltRoads> {
  roads ??= load();
  return roads;
}

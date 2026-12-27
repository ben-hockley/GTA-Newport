/** Everything in Newport that a car can stand on or run into, without a browser: the files that the game reads, made as solid as the game makes them. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { collisionGroups } from '../../src/engine/layers.ts';
import { createPhysicsWorld } from '../../src/engine/physics.ts';
import type { Plot } from '../../src/world/buildings/plot.ts';
import { readNear } from '../../src/world/districts/built.ts';
import { unpack } from '../../src/world/districts/pack.ts';
import { addSolids } from '../../src/world/districts/solid.ts';
import { type LandmarkPlace, turnOf } from '../../src/world/landmarks/places.ts';
import { PROPS } from '../../src/world/props/catalogue.ts';
import { type DistrictProps, override } from '../../src/world/props/districts.ts';
import { dressStreets } from '../../src/world/props/streets.ts';
import { buildRoads } from '../../src/world/roads/build.ts';
import { layOut, type Profiles } from '../../src/world/roads/layout.ts';
import { GROUND_LAYERS, Surface } from '../../src/world/roads/surface.ts';
import { allChunks } from '../../src/world/streaming/grid.ts';
import { addGroup, solidGroups } from '../../src/world/streaming/shapes.ts';
import { addGround } from '../../src/world/terrain/collision.ts';
import { NEAR, unpack as unpackTerrain } from '../../src/world/terrain/format.ts';
import { HeightField } from '../../src/world/terrain/heights.ts';
import type { Quay } from '../../src/world/terrain/load.ts';
import { createQuayWalls } from '../../src/world/terrain/quay-wall.ts';
import type { MapData } from '../map/types.ts';
import { DISTRICTS, districtIds } from './files.ts';
import { readModelFile } from './models.ts';

const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));
const STATIC = collisionGroups('static');
const JOINED = RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES;

/** The transporter bridge is not in it, because it has a system of its own. */
export async function solidNewport(): Promise<PhysicsWorld> {
  const physics = await createPhysicsWorld();
  const map = Object.fromEntries(['landmarks', 'river', 'districts', 'roads', 'rail'].map((name) => [name, read(`data/map/${name}.json`)])) as unknown as MapData;
  const profiles = read('data/terrain/profiles.json') as Profiles;
  const terrain = new HeightField(NEAR, unpackTerrain(new Uint8Array(inflateRawSync(readFileSync('data/terrain/heights.bin')))).near);
  addGround(physics, terrain, createQuayWalls((read('data/terrain/quays.json') as { quays: Quay[] }).quays));

  const layout = layOut(map.roads, profiles);
  const roads = buildRoads(layout, (x, z) => terrain.heightAt(x, z));
  for (const { positions, index } of roads.layers.values()) {
    if (index.length > 0) physics.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(positions), Uint32Array.from(index), JOINED).setCollisionGroups(STATIC));
  }

  const changes: DistrictProps[] = [];
  for (const id of districtIds()) {
    const file = (name: string): string => path.join(DISTRICTS, id, name);
    if (existsSync(file('near.bin'))) {
      const near = readNear(unpack(inflateRawSync(readFileSync(file('near.bin')))));
      allChunks().forEach((_, chunk) => { addSolids(physics, near, chunk); });
    }
    if (existsSync(file('buildings.json'))) for (const group of solidGroups(read(file('buildings.json')) as Plot[])) addGroup(physics, group);
    if (existsSync(file('props.json'))) changes.push(read(file('props.json')) as DistrictProps);
    for (const { model, at: [x, y, z], faces } of existsSync(file('landmarks.json')) ? (read(file('landmarks.json')) as LandmarkPlace[]) : []) {
      const { solid: { points, index } } = await readModelFile(model);
      const half = turnOf(faces) / 2;
      physics.createCollider(RAPIER.ColliderDesc.trimesh(points, index, JOINED).setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }).setCollisionGroups(STATIC));
    }
  }

  const surface = new Surface(roads, GROUND_LAYERS);
  const dressing = dressStreets(map, profiles, layout);
  for (const { prop, x, z, turn, scale = 1, y } of override([...dressing.placements, ...dressing.signals], changes)) {
    const { solid } = PROPS[prop];
    if (solid.length === 0) continue;
    const ground = terrain.heightAt(x, z);
    const foot = y ?? surface.heightAt(x, z, ground + 1.5) ?? ground;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    for (const shape of solid) {
      const [ax, ay, az] = shape.at.map((value) => value * scale) as [number, number, number];
      const desc = 'box' in shape
        ? RAPIER.ColliderDesc.cuboid((shape.box[0] / 2) * scale, (shape.box[1] / 2) * scale, (shape.box[2] / 2) * scale)
        : RAPIER.ColliderDesc.cylinder((shape.post[1] / 2) * scale, shape.post[0] * scale);
      physics.createCollider(desc.setTranslation(x + ax * cos + az * sin, foot + ay, z + az * cos - ax * sin).setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }).setCollisionGroups(STATIC));
    }
  }
  physics.step();
  return physics;
}

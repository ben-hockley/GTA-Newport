/** A district as a walker feels it: ground, roads, buildings and landmarks, all solid and nothing drawn. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { BufferGeometry, Matrix4, Vector3 } from 'three/webgpu';
import type { Node } from '@gltf-transform/core';
import { CharacterBody } from '../../../src/characters/player/body.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { addBuildings } from '../../../src/world/buildings/collision.ts';
import { readNear } from '../../../src/world/districts/built.ts';
import { unpack } from '../../../src/world/districts/pack.ts';
import { addSolids } from '../../../src/world/districts/solid.ts';
import { type LandmarkPlace, turnOf } from '../../../src/world/landmarks/places.ts';
import { allChunks } from '../../../src/world/streaming/grid.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import { colliderOf, createIo, listLods, sceneOf } from '../../../tools/assets/model.ts';
import { buildDistrict, type DistrictFiles } from '../../../tools/districts/files.ts';
import { mesh, terrain } from '../roads/data.ts';

export interface Triangles {
  points: number[];
  index: number[];
}

const io = await createIo();

/** Everything under a node, in the model's own metres. */
export function trianglesOf(node: Node, wanted: (material: string) => boolean = () => true): Triangles {
  const { points, index }: Triangles = { points: [], index: [] };
  const at = new Vector3();
  node.traverse((child) => {
    const matrix = new Matrix4().fromArray(child.getWorldMatrix());
    for (const primitive of child.getMesh()?.listPrimitives() ?? []) {
      const [position, indices] = [primitive.getAttribute('POSITION'), primitive.getIndices()];
      if (!position || !indices || !wanted(primitive.getMaterial()?.getName() ?? '')) continue;
      const first = points.length / 3;
      const element: number[] = [];
      for (let i = 0; i < position.getCount(); i++) points.push(...at.fromArray(position.getElement(i, element)).applyMatrix4(matrix));
      for (let i = 0; i < indices.getCount(); i++) index.push(first + indices.getScalar(i));
    }
  });
  return { points, index };
}

/** `model` is its folder and name, such as `centre/castle`. */
export async function readLandmark(model: string) {
  const scene = sceneOf(await io.readBinary(readFileSync(`assets/landmarks/${model}.glb`)));
  const solid = colliderOf(scene);
  if (!solid) throw new Error(`${model} has no collider`);
  return { levels: listLods(scene), solid: trianglesOf(solid) };
}

export const placeOf = ({ landmarks }: Pick<DistrictFiles, 'landmarks'>, model: string): LandmarkPlace => {
  const place = landmarks.find((each) => each.model === model);
  if (!place) throw new Error(`${model} stands nowhere`);
  return place;
};

const UP = new Vector3(0, 1, 0);
/** From a model's own metres to the world's. */
export const inWorld = ({ at, faces }: LandmarkPlace, x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyAxisAngle(UP, turnOf(faces)).add(new Vector3(...at));

const addTriangles = (physics: PhysicsWorld, { points, index }: Triangles): void => {
  physics.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(points), Uint32Array.from(index), RAPIER.TriMeshFlags.MERGE_DUPLICATE_VERTICES | RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
};

/** `folder` is where the district's files are, if not with the others. */
export async function buildSite(id: string, folder?: string): Promise<{ physics: PhysicsWorld; district: DistrictFiles }> {
  const physics = await createPhysicsWorld();
  const district = await buildDistrict(id, folder);
  addGround(physics, terrain, new BufferGeometry());
  const roads: Triangles = { points: [], index: [] };
  for (const { positions, index } of mesh.layers.values()) {
    const first = roads.points.length / 3;
    for (const value of positions) roads.points.push(value);
    for (const vertex of index) roads.index.push(first + vertex);
  }
  addTriangles(physics, roads);
  // The very file that the game reads, as solid as the game makes it.
  const near = district.binaries['near.bin'];
  if (near) {
    const solid = readNear(unpack(near));
    allChunks().forEach((_, chunk) => { addSolids(physics, solid, chunk); });
  }
  addBuildings(physics, district.layout.placed.map(({ plot }) => plot));
  for (const place of district.landmarks) await addLandmark(physics, place);
  physics.step();
  return { physics, district };
}

/** Makes a landmark solid, such as one of a district next door. The physics has to `step` before anyone walks on it. */
export async function addLandmark(physics: PhysicsWorld, place: LandmarkPlace): Promise<void> {
  const { solid: { points, index } } = await readLandmark(place.model);
  const world: number[] = [];
  for (let i = 0; i < points.length; i += 3) world.push(...inWorld(place, points[i] ?? 0, points[i + 1] ?? 0, points[i + 2] ?? 0));
  addTriangles(physics, { points: world, index });
}

export type Area = readonly [minX: number, minZ: number, maxX: number, maxZ: number];
const CELL = 0.5;
const STEPS = 5;
/** How far the feet follow the ground down, as in the player's motor. Any further is a fall. */
const FOLLOW = 0.36;
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export interface Walk {
  /** Every place that a walker who starts outside gets to, falls included. */
  reached: Vector3[];
  /** Those from which there is no way back without jumping or climbing. */
  stuck: Vector3[];
}

/** Walks everywhere that can be walked to in an area, with the player's own body, and looks for places without a way out. */
export function walkAll(physics: PhysicsWorld, start: Vector3, [minX, minZ, maxX, maxZ]: Area): Walk {
  const body = new CharacterBody(physics, 1 as EntityId);
  const { position } = body;
  const places: Vector3[] = [];
  const back: number[][] = [];
  const known = new Map<string, number>();
  const note = (at: Vector3): number => {
    const key = [at.x, at.z, at.y].map((value) => Math.round(value / CELL)).join(',');
    let index = known.get(key);
    if (index === undefined) {
      index = places.push(at.clone()) - 1;
      known.set(key, index);
      back.push([]);
    }
    return index;
  };
  /** Follows the ground or falls to it. Slides down what is too steep. */
  const settle = (): boolean => {
    for (let i = 0; i < 40; i++) {
      const found = body.findGround(i === 0 ? FOLLOW : 40);
      if (found === 'walkable') return body.setHeight(body.groundHeight);
      if (found === 'none' && i > 0) return false;
      if (found === 'steep') {
        const { x, z } = body.normal;
        if (i > 0) position.y = Math.max(position.y - 40, body.groundHeight);
        body.slide(x * 0.15, -0.05, z * 0.15, false);
      }
    }
    return true;
  };
  position.copy(start);
  settle();
  note(position);
  for (let i = 0; i < places.length; i++) {
    const from = places[i] as Vector3;
    if (from.x < minX || from.x > maxX || from.z < minZ || from.z > maxZ) {
      // Out of the area is as good as away.
      back[0]?.push(i);
      continue;
    }
    for (const [x, z] of WAYS) {
      position.copy(from);
      let free = true;
      for (let step = 0; step < STEPS && free; step++) {
        body.slide((x * CELL) / STEPS, 0, (z * CELL) / STEPS, true);
        free = settle();
      }
      if (free) back[note(position)]?.push(i);
    }
  }
  body.dispose();
  const home = new Set([0]);
  for (const place of home) for (const before of back[place] ?? []) home.add(before);
  return { reached: places, stuck: places.filter((_, i) => !home.has(i)) };
}

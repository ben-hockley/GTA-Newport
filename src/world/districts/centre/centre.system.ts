import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, type Material, Mesh, MeshStandardNodeMaterial } from 'three/webgpu';
import { uniform, vec3 } from 'three/tsl';
import buildings from '../../../../data/districts/centre/buildings.json';
import doorstepsJson from '../../../../data/districts/centre/doorsteps.json';
import planJson from '../../../../data/districts/centre/plan.json';
import type { System, World } from '../../../engine/contracts.ts';
import { type Lamp, lamps } from '../../../engine/lamps.ts';
import { collisionGroups } from '../../../engine/layers.ts';
import { type MaterialName, materials } from '../../../engine/materials.ts';
import { SystemOrder, systems } from '../../../engine/registry.ts';
import type { Plot } from '../../buildings/plot.ts';
import { loadRoads } from '../../roads/load.ts';
import { streaming } from '../../streaming/index.ts';
import { loadTerrain } from '../../terrain/load.ts';
import { Ground, layersOf, type Piece } from './ground.ts';
import { alleys, siteOf } from './site.ts';
import { buildStructures } from './structures.ts';
import type { Doorstep, Paving, Plan } from './types.ts';
import type { Batch, Finish, Works } from './works.ts';

// The JSON's strings and pairs are wider than the types, which `tests/world/districts/centre.test.ts` checks.
const plan = planJson as unknown as Plan;
const plots = buildings as unknown as readonly Plot[];
const doorsteps = doorstepsJson as unknown as readonly Doorstep[];

const SURFACE: Record<Paving, 'asphalt' | 'paving' | 'grass'> = {
  'asphalt-worn': 'asphalt',
  'paving-slabs': 'paving',
  'paving-granite': 'paving',
  'block-paving': 'paving',
  'granite-setts': 'paving',
  grass: 'grass',
};
/** Small things and flat things throw no shadow worth a draw call. */
const NO_SHADOW: readonly Finish[] = ['clear-glass', 'light-tube', 'lit-sign', 'render #b9b6a8', 'asphalt-worn'];

const dark = uniform(0);

function ownMaterial(finish: Finish): Material | undefined {
  if (finish === 'clear-glass') {
    return new MeshStandardNodeMaterial({ name: 'centre-glass', color: '#a9bcbc', transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.12, side: DoubleSide });
  }
  if (finish !== 'light-tube' && finish !== 'lit-sign') return undefined;
  const material = new MeshStandardNodeMaterial({ name: `centre-${finish}`, color: '#d8d8cc', roughness: 0.6 });
  const glow = new Color(finish === 'light-tube' ? '#fff3da' : '#f2ead2');
  material.emissiveNode = vec3(glow.r, glow.g, glow.b).mul(dark.mul(finish === 'light-tube' ? 2.6 : 1.7).add(finish === 'light-tube' ? 0.6 : 0.15));
  return material;
}

const libraryMaterial = (finish: Finish): Promise<Material> => {
  const [name, color] = finish.split(' ');
  return materials.get(name as MaterialName, color === undefined ? undefined : { color });
};

function geometryOf({ position, normal, uv }: Batch): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(uv), 2));
  return geometry;
}

/** Normals of ground are close to upright, and shared by corners in the same place. */
function groundBatch(ground: Ground, { triangles }: Piece): Batch {
  const [normal, uv]: [number[], number[]] = [[], []];
  for (let i = 0; i < triangles.length; i += 3) {
    const [x = 0, z = 0] = [triangles[i], triangles[i + 2]];
    const [dx, dz] = [ground.sheetAt(x + 1, z) - ground.sheetAt(x - 1, z), ground.sheetAt(x, z + 1) - ground.sheetAt(x, z - 1)];
    const size = Math.hypot(dx, 2, dz);
    normal.push(-dx / size, 2 / size, -dz / size);
    uv.push(x, -z);
  }
  return { position: triangles, normal, uv };
}

/** The city centre: its buildings, the ground between them, and everything that is built only here. */
class Centre implements System {
  #world: World | undefined;
  readonly #bodies: RigidBody[] = [];
  readonly #meshes: Mesh[] = [];
  readonly #own: Material[] = [];
  readonly #lamps: Lamp[] = [];
  #unsubscribe: (() => void) | undefined;

  async init(world: World): Promise<void> {
    this.#world = world;
    const [{ near }, { surface }] = await Promise.all([loadTerrain(), loadRoads()]);
    const ground = new Ground({ terrain: (x, z) => near.heightAt(x, z), road: (x, z, ceiling) => surface.heightAt(x, z, ceiling) });
    const { works, lamps: lights } = buildStructures(plan, siteOf(ground, plots), doorsteps);
    const zones = [...alleys(plan), ...plan.zones];
    const heights = layersOf(zones);
    const pieces = [...plan.blocks.map(({ corners }) => ground.sheet(corners)), ...zones.map((zone, i) => ground.zone(zone, heights[i] ?? 0))];

    this.#makeGroundSolid(world, pieces);
    this.#makeSolid(world, works);
    streaming.addBuildings(plots);
    for (const light of lights) this.#lamps.push(lamps.add(light));

    const layers = new Map<Paving, Batch>();
    for (const piece of pieces) {
      const more = groundBatch(ground, piece);
      const batch = layers.get(piece.paving);
      if (!batch) {
        layers.set(piece.paving, more);
        continue;
      }
      for (const key of ['position', 'normal', 'uv'] as const) for (const value of more[key]) batch[key].push(value);
    }
    await Promise.all([
      ...[...layers].map(async ([paving, batch]) => { this.#draw(batch, await materials.get(paving), `centre-ground-${paving}`, false); }),
      ...[...works.batches].map(async ([finish, batch]) => {
        const own = ownMaterial(finish);
        if (own) this.#own.push(own);
        this.#draw(batch, own ?? (await libraryMaterial(finish)), `centre-${finish}`, !NO_SHADOW.includes(finish));
      }),
    ]);
    this.#unsubscribe = world.events.on('timeChanged', ({ hours }) => {
      dark.value = Math.min(1, Math.max(0, hours < 12 ? 8 - hours : hours - 16.5));
    });
  }

  #draw(batch: Batch, material: Material, name: string, castShadow: boolean): void {
    const mesh = new Mesh(geometryOf(batch), material);
    Object.assign(mesh, { name, castShadow, receiveShadow: true, matrixAutoUpdate: false });
    this.#meshes.push(mesh);
    this.#world?.scene.add(mesh);
  }

  #makeGroundSolid({ physics }: World, pieces: readonly Piece[]): void {
    const kinds = new Map<string, number[]>();
    for (const { paving, triangles } of pieces) {
      const kind = kinds.get(SURFACE[paving]) ?? [];
      kinds.set(SURFACE[paving], kind);
      for (const value of triangles) kind.push(value);
    }
    for (const [surface, triangles] of kinds) {
      const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      body.userData = { surface };
      const { points, index } = weld(triangles);
      physics.createCollider(RAPIER.ColliderDesc.trimesh(points, index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')), body);
      this.#bodies.push(body);
    }
  }

  /** One collider for all blocks: Rapier's JavaScript side goes through every collider in every step. */
  #makeSolid({ physics }: World, { blocks }: Works): void {
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    body.userData = { surface: 'concrete' };
    const shapes = blocks.map(({ hx, hy, hz }) => new RAPIER.Cuboid(hx, hy, hz));
    const places = blocks.map(({ x, y, z }) => ({ x, y, z }));
    const turns = blocks.map(({ turn: [x, y, z, w] }) => ({ x, y, z, w }));
    physics.createCollider(RAPIER.ColliderDesc.compound(shapes, places, turns).setCollisionGroups(collisionGroups('static')), body);
    this.#bodies.push(body);
  }

  dispose(): void {
    this.#unsubscribe?.();
    for (const body of this.#bodies) this.#world?.physics.removeRigidBody(body);
    for (const lamp of this.#lamps) lamps.remove(lamp);
    for (const mesh of this.#meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    // The others belong to the library.
    for (const material of this.#own) material.dispose();
  }
}

/** Joins corners in the same place, so that wheels do not catch on the edges between triangles. */
function weld(triangles: readonly number[]): { points: Float32Array<ArrayBuffer>; index: Uint32Array<ArrayBuffer> } {
  const known = new Map<string, number>();
  const points: number[] = [];
  const index = new Uint32Array(triangles.length / 3);
  for (let i = 0; i < triangles.length; i += 3) {
    const [x = 0, y = 0, z = 0] = [triangles[i], triangles[i + 1], triangles[i + 2]];
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let at = known.get(key);
    if (at === undefined) {
      at = points.length / 3;
      known.set(key, at);
      points.push(x, y, z);
    }
    index[i / 3] = at;
  }
  return { points: Float32Array.from(points), index };
}

systems.register({ id: 'world/districts/centre', order: SystemOrder.world + 50, create: () => new Centre() });

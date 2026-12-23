import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { BufferAttribute, BufferGeometry, Mesh, type Vector3 } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { materials, type MaterialName, type MaterialOptions } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type BuiltRoads, loadRoads } from './load.ts';
import { parkingStrips } from './lanes.ts';
import { Painter } from './markings.ts';
import type { Layer, Shape } from './mesh.ts';
import { createPaintMaterial, paintState } from './paint-material.ts';
import { Paint } from './paint.ts';
import { cutIntoTiles } from './tiles.ts';
import { paintWear, placeDecals } from './wear.ts';

/** What tyres and feet touch, found through `userData` on the rigid body that a ray or a wheel hits. */
export interface SurfaceBody {
  surface: 'asphalt' | 'paving' | 'concrete' | 'grass';
}

const SURFACES: Readonly<Record<Layer, SurfaceBody['surface']>> = {
  'asphalt': 'asphalt',
  'asphalt-worn': 'asphalt',
  'asphalt-footway': 'paving',
  'paving-slabs': 'paving',
  'paving-granite': 'paving',
  'tactile-paving': 'paving',
  'concrete-ground': 'concrete',
  'concrete-cast': 'concrete',
  'painted-metal': 'concrete',
  'grass': 'grass',
  'grass-rough': 'grass',
};

const LOOKS: Readonly<Record<Layer, { name: MaterialName; options?: MaterialOptions }>> = {
  'asphalt': { name: 'asphalt', options: { grimeAttribute: true } },
  'asphalt-worn': { name: 'asphalt-worn', options: { grimeAttribute: true } },
  'asphalt-footway': { name: 'asphalt-footway', options: { grimeAttribute: true } },
  'paving-slabs': { name: 'paving-slabs', options: { grimeAttribute: true } },
  'paving-granite': { name: 'paving-granite', options: { grimeAttribute: true } },
  'tactile-paving': { name: 'tactile-paving' },
  'concrete-ground': { name: 'concrete-ground', options: { grimeAttribute: true } },
  'concrete-cast': { name: 'concrete-cast', options: { grimeAttribute: true } },
  'painted-metal': { name: 'painted-metal' },
  'grass': { name: 'grass' },
  'grass-rough': { name: 'grass-rough' },
};

/** Metres past which these are too small to see. */
const RANGE: Readonly<Record<string, number>> = { 'roads-decals': 150, 'roads-paint': 500, 'roads-concrete-ground': 500 };

/** Only these are tall enough for their shadows to matter. */
const CASTS_SHADOW: readonly Layer[] = ['concrete-cast'];

function geometryOf({ positions, normals, uvs, grime, index }: Shape): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normals), 3));
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(uvs), 2));
  geometry.setAttribute('grime', new BufferAttribute(Float32Array.from(grime), 1));
  geometry.setIndex(new BufferAttribute(Uint32Array.from(index), 1));
  return geometry;
}

/** Makes the roads solid, one body for each kind of surface. */
class RoadPhysics implements System {
  #world: World | undefined;
  readonly #bodies: RigidBody[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    const { mesh } = await loadRoads();
    const kinds = new Map<SurfaceBody['surface'], { positions: number[]; index: number[] }>();
    for (const [layer, { positions, index }] of mesh.layers) {
      const surface = SURFACES[layer];
      const kind = kinds.get(surface) ?? { positions: [], index: [] };
      kinds.set(surface, kind);
      const first = kind.positions.length / 3;
      for (const value of positions) kind.positions.push(value);
      for (const vertex of index) kind.index.push(first + vertex);
    }
    for (const [surface, { positions, index }] of kinds) {
      const body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      body.userData = { surface } satisfies SurfaceBody;
      world.physics.createCollider(
        RAPIER.ColliderDesc.trimesh(
          Float32Array.from(positions),
          Uint32Array.from(index),
          // Without this, wheels and feet catch on the joints between triangles.
          RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
        ).setCollisionGroups(collisionGroups('static')),
        body,
      );
      this.#bodies.push(body);
    }
  }

  dispose(): void {
    for (const body of this.#bodies) this.#world?.physics.removeRigidBody(body);
  }
}

/** Paint and wear, in the order they lie on the road. */
async function dress({ layout, surface }: BuiltRoads): Promise<Mesh[]> {
  const parking = parkingStrips(layout);
  const { positions, normals, uvs, index } = placeDecals(layout, parking, surface, (name) => materials.decal(name));
  const decals = new BufferGeometry();
  decals.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  decals.setAttribute('normal', new BufferAttribute(Float32Array.from(normals), 3));
  decals.setAttribute('uv', new BufferAttribute(Float32Array.from(uvs), 2));
  decals.setIndex(new BufferAttribute(Uint32Array.from(index), 1));
  const paint = new Paint();
  paintWear(paint, layout, parking, surface);
  new Painter(paint, layout, parking, surface).run();
  const flat = new BufferGeometry();
  flat.setAttribute('position', new BufferAttribute(Float32Array.from(paint.positions), 3));
  flat.setAttribute('tint', new BufferAttribute(Uint8Array.from(paint.colours), 4, true));
  flat.setAttribute('look', new BufferAttribute(Uint8Array.from(paint.looks), 4, true));
  flat.setIndex(new BufferAttribute(Uint32Array.from(paint.index), 1));
  const meshes = [new Mesh(decals, await materials.decals()), new Mesh(flat, createPaintMaterial())];
  meshes.forEach((mesh, i) => {
    mesh.name = i === 0 ? 'roads-decals' : 'roads-paint';
    mesh.renderOrder = -10 + i;
  });
  return meshes;
}

class RoadView implements System {
  readonly #meshes: Mesh[] = [];
  /** Those that `RANGE` hides from far away. */
  readonly #small: { mesh: Mesh; centre: Vector3; reach: number }[] = [];
  #world: World | undefined;
  #unsubscribe: (() => void) | undefined;

  async init(world: World): Promise<void> {
    this.#world = world;
    const roads = await loadRoads();
    const { mesh } = roads;
    const whole: Mesh[] = await Promise.all(
      [...mesh.layers].map(async ([layer, shape]) => {
        const { name, options } = LOOKS[layer];
        const drawn = new Mesh(geometryOf(shape), await materials.get(name, options));
        drawn.name = `roads-${layer}`;
        drawn.castShadow = CASTS_SHADOW.includes(layer);
        return drawn;
      }),
    );
    whole.push(...(await dress(roads)));
    const made = whole.flatMap(({ geometry, material, name, castShadow, renderOrder }) =>
      cutIntoTiles(geometry).map((tile) => {
        const drawn = new Mesh(tile, material);
        Object.assign(drawn, { name, castShadow, renderOrder, receiveShadow: true, matrixAutoUpdate: false });
        const range = RANGE[name];
        const sphere = tile.boundingSphere;
        if (range !== undefined && sphere) this.#small.push({ mesh: drawn, centre: sphere.center, reach: sphere.radius + range });
        return drawn;
      }),
    );
    this.#meshes.push(...made);
    world.scene.add(...made);
    this.#unsubscribe = world.events.on('weatherChanged', ({ wetness }) => {
      paintState.wetness.value = wetness;
    });
  }

  update(): void {
    const camera = this.#world?.camera.camera;
    if (!camera) return;
    for (const { mesh, centre, reach } of this.#small) mesh.visible = camera.position.distanceToSquared(centre) < reach * reach;
  }

  dispose(): void {
    this.#unsubscribe?.();
    // The other materials belong to the library.
    for (const mesh of this.#meshes) {
      if (mesh.name === 'roads-paint') for (const material of [mesh.material].flat()) material.dispose();
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
}

systems.register({ id: 'world/roads', order: SystemOrder.world + 5, create: () => new RoadPhysics() });
systems.register({ id: 'world/roads-view', order: SystemOrder.render + 2, create: () => new RoadView() });

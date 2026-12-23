import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { BufferAttribute, BufferGeometry, Mesh } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { materials, type MaterialName, type MaterialOptions } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { loadRoads } from './load.ts';
import type { Layer, Shape } from './mesh.ts';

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

class RoadView implements System {
  readonly #meshes: Mesh[] = [];

  async init(world: World): Promise<void> {
    const { mesh } = await loadRoads();
    const made = await Promise.all(
      [...mesh.layers].map(async ([layer, shape]) => {
        const { name, options } = LOOKS[layer];
        const drawn = new Mesh(geometryOf(shape), await materials.get(name, options));
        drawn.name = `roads-${layer}`;
        drawn.castShadow = CASTS_SHADOW.includes(layer);
        drawn.receiveShadow = true;
        // One draw call each for the whole map, so there is nothing to leave out.
        drawn.frustumCulled = false;
        return drawn;
      }),
    );
    this.#meshes.push(...made);
    world.scene.add(...made);
  }

  dispose(): void {
    // The materials belong to the library.
    for (const mesh of this.#meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
}

systems.register({ id: 'world/roads', order: SystemOrder.world + 5, create: () => new RoadPhysics() });
systems.register({ id: 'world/roads-view', order: SystemOrder.render + 2, create: () => new RoadView() });

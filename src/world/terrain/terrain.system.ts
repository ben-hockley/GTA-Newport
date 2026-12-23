import { type Material, Mesh, MeshStandardMaterial, type PerspectiveCamera, PlaneGeometry } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { materials } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { LOW_WATER } from './format.ts';
import { loadGroundTextures } from './ground-material.ts';
import { GroundMesh } from './ground-mesh.ts';
import { loadTerrain } from './load.ts';
import { createQuayWalls } from './quay-wall.ts';

/** TODO-ART: a still, flat river near low tide until #18 draws the real one. */
const STAND_IN_WATER = LOW_WATER + 1;

function createStandInWater(): Mesh {
  // Dry land is higher everywhere, so one sheet can lie under the whole map.
  const geometry = new PlaneGeometry(9000, 9000);
  geometry.rotateX(-Math.PI / 2);
  const water = new Mesh(geometry, new MeshStandardMaterial({ color: 0x4a4236, roughness: 0.12 }));
  water.name = 'stand-in-water';
  water.position.y = STAND_IN_WATER;
  water.receiveShadow = true;
  // After the ground, which hides most of it.
  water.renderOrder = 100;
  return water;
}

/** Draws the ground, the quay walls and, for now, the river. Runs once the camera has moved. */
class TerrainView implements System {
  #camera: PerspectiveCamera | undefined;
  #ground: GroundMesh | undefined;
  #water: Material | undefined;
  readonly #meshes: Mesh[] = [];

  async init(world: World): Promise<void> {
    const [terrain, textures, coping, face] = await Promise.all([
      loadTerrain(),
      loadGroundTextures(graphics.renderer),
      materials.get('paving-granite'),
      materials.get('dressed-stone'),
    ]);
    this.#ground = new GroundMesh(terrain, textures);
    const walls = new Mesh(createQuayWalls(terrain.quays), [coping, face]);
    walls.name = 'quay-walls';
    walls.castShadow = true;
    walls.receiveShadow = true;
    const water = createStandInWater();
    this.#water = water.material as Material;
    this.#meshes.push(walls, water);
    world.scene.add(this.#ground.object, ...this.#meshes);
    this.#camera = world.camera.camera;
  }

  update(): void {
    if (this.#camera) this.#ground?.update(this.#camera);
  }

  dispose(): void {
    this.#ground?.dispose();
    // The stone belongs to the material library.
    this.#water?.dispose();
    for (const mesh of this.#meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
}

systems.register({ id: 'world/terrain', order: SystemOrder.render, create: () => new TerrainView() });

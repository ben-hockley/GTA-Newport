import { Mesh, type PerspectiveCamera } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { materials } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { loadGroundTextures } from './ground-material.ts';
import { GroundMesh } from './ground-mesh.ts';
import { loadTerrain } from './load.ts';
import { createQuayWalls } from './quay-wall.ts';

/** Draws the ground and the quay walls. Runs once the camera has moved. */
class TerrainView implements System {
  #camera: PerspectiveCamera | undefined;
  #ground: GroundMesh | undefined;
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
    this.#meshes.push(walls);
    world.scene.add(this.#ground.object, ...this.#meshes);
    this.#camera = world.camera.camera;
  }

  update(): void {
    if (this.#camera) this.#ground?.update(this.#camera);
  }

  dispose(): void {
    this.#ground?.dispose();
    // The stone belongs to the material library.
    for (const mesh of this.#meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
}

systems.register({ id: 'world/terrain', order: SystemOrder.render, create: () => new TerrainView() });

import {
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  type PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  Vector2,
} from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import type { System, World } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { LOW_WATER } from './format.ts';
import { loadGroundTextures } from './ground-material.ts';
import { GroundMesh } from './ground-mesh.ts';
import { loadTerrain } from './load.ts';
import { createQuayWalls } from './quay-wall.ts';
import stoneColor from '../../../assets/materials/dressed-stone/color.ktx2?url';
import stoneNormal from '../../../assets/materials/dressed-stone/normal.ktx2?url';

/** `tileMetres` in the manifest. */
const STONE_TILE = 2.5;
/** TODO-ART: a still, flat river near low tide until #18 draws the real one. */
const STAND_IN_WATER = LOW_WATER + 1;

async function createStone(): Promise<MeshStandardMaterial> {
  const loader = new KTX2Loader().detectSupport(graphics.renderer);
  const load = async (url: string, colorSpace: string): Promise<Texture> => {
    const loaded = await loader.loadAsync(url);
    loaded.colorSpace = colorSpace;
    loaded.wrapS = RepeatWrapping;
    loaded.wrapT = RepeatWrapping;
    loaded.repeat.setScalar(1 / STONE_TILE);
    loaded.anisotropy = 4;
    return loaded;
  };
  try {
    const [map, normalMap] = await Promise.all([load(stoneColor, SRGBColorSpace), load(stoneNormal, NoColorSpace)]);
    // The first row of the image is its top, so green has to be turned over.
    return new MeshStandardMaterial({ map, normalMap, normalScale: new Vector2(1, -1), roughness: 0.85 });
  } finally {
    loader.dispose();
  }
}

function createStandInWater(): Mesh {
  // Dry land is higher everywhere, so one sheet can lie under the whole map.
  const geometry = new PlaneGeometry(9000, 9000);
  geometry.rotateX(-Math.PI / 2);
  const water = new Mesh(geometry, new MeshStandardMaterial({ color: 0x4a4236, roughness: 0.12 }));
  water.name = 'stand-in-water';
  water.position.y = STAND_IN_WATER;
  water.receiveShadow = true;
  // After the ground, which hides most of it.
  water.renderOrder = 1;
  return water;
}

/** Draws the ground, the quay walls and, for now, the river. Runs once the camera has moved. */
class TerrainView implements System {
  #camera: PerspectiveCamera | undefined;
  #ground: GroundMesh | undefined;
  readonly #meshes: Mesh[] = [];

  async init(world: World): Promise<void> {
    const [terrain, textures, stone] = await Promise.all([
      loadTerrain(),
      loadGroundTextures(graphics.renderer),
      createStone(),
    ]);
    this.#ground = new GroundMesh(terrain, textures);
    const walls = new Mesh(createQuayWalls(terrain.quays), stone);
    walls.name = 'quay-walls';
    walls.castShadow = true;
    walls.receiveShadow = true;
    this.#meshes.push(walls, createStandInWater());
    world.scene.add(this.#ground.object, ...this.#meshes);
    this.#camera = world.camera.camera;
  }

  update(): void {
    if (this.#camera) this.#ground?.update(this.#camera);
  }

  dispose(): void {
    this.#ground?.dispose();
    for (const mesh of this.#meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  }
}

systems.register({ id: 'world/terrain', order: SystemOrder.render, create: () => new TerrainView() });

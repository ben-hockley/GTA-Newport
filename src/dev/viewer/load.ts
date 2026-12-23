import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  type Material,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  type Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  Vector2,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  COLLIDER,
  lodName,
  type MaterialEntry,
  type ModelEntry,
} from '../../../tools/assets/schema.ts';

export interface Model {
  /** Most detailed first. */
  lods: Object3D[];
  collider: Object3D | undefined;
}

export interface Loader {
  model(asset: ModelEntry): Promise<Model>;
  material(asset: MaterialEntry): Promise<MeshStandardMaterial>;
}

/** Loads what the asset pipeline writes. Call after `renderer.init()`. */
export function createLoader(renderer: WebGPURenderer): Loader {
  const ktx2 = new KTX2Loader().detectSupport(renderer);
  const gltf = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const anisotropy = Math.min(8, renderer.getMaxAnisotropy());

  const map = async (file: string, colorSpace: string): Promise<Texture> => {
    const texture = await ktx2.loadAsync(file);
    texture.colorSpace = colorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.anisotropy = anisotropy;
    return texture;
  };

  return {
    async model(asset) {
      const { scene } = await gltf.loadAsync(`/${asset.output}`);
      const lods = asset.lods.flatMap((_, level) => scene.getObjectByName(lodName(level)) ?? []);
      for (const lod of lods) {
        lod.traverse((object) => {
          if (!(object instanceof Mesh)) return;
          object.castShadow = true;
          object.receiveShadow = true;
          for (const texture of texturesOf(object.material as Material)) texture.anisotropy = anisotropy;
        });
      }
      return { lods, collider: scene.getObjectByName(COLLIDER) };
    },

    async material({ output, id }) {
      const [color, normal, orm] = await Promise.all([
        map(`/${output}/color.ktx2`, SRGBColorSpace),
        map(`/${output}/normal.ktx2`, NoColorSpace),
        map(`/${output}/orm.ktx2`, NoColorSpace),
      ]);
      return new MeshStandardMaterial({
        name: id,
        map: color,
        normalMap: normal,
        // The first row of a KTX2 image is its top, as in glTF, so v runs downwards and the
        // green channel has to be turned over to match.
        normalScale: new Vector2(1, -1),
        aoMap: orm,
        roughnessMap: orm,
        metalnessMap: orm,
        roughness: 1,
        metalness: 1,
      });
    },
  };
}

export function texturesOf(material: Material): Texture[] {
  return Object.values(material).filter(
    (value): value is Texture => (value as Texture | null)?.isTexture === true,
  );
}

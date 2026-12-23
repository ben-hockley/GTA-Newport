import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import {
  ClampToEdgeWrapping,
  type Material,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  type WebGPURenderer,
} from 'three/webgpu';
import type { DecalCell, DecalName, MaterialName, MaterialOptions, MaterialSource } from '../../engine/materials.ts';
import catalogue from './catalogue.json' with { type: 'json' };
import { LIBRARY } from './library.ts';
import { createDetailTexture, createVariationTexture } from './noise.ts';
import { createDecalSurface, createSurface } from './surface.ts';

const FILES = import.meta.glob<string>('/assets/materials/*/*.ktx2', { query: '?url', import: 'default', eager: true });

interface Maps {
  color: Texture;
  normal: Texture;
  orm: Texture;
}

/** Where a decal lies in the atlas, for a mesh's UVs. */
export function decalCell(name: DecalName): DecalCell {
  const { pixelsPerMetre, size, cells } = catalogue.decals;
  const [x = 0, y = 0, width = 0, height = 0] = cells[name];
  return {
    width: width / pixelsPerMetre,
    height: height / pixelsPerMetre,
    u0: x / size,
    v0: (y + height) / size,
    u1: (x + width) / size,
    v1: y / size,
  };
}

/** Loads the library's textures, each only once, and builds materials from them. */
export class MaterialLibrary implements MaterialSource {
  readonly #loader: KTX2Loader;
  readonly #anisotropy: number;
  readonly #variation = createVariationTexture();
  readonly #detail = createDetailTexture();
  readonly #maps = new Map<string, Promise<Maps>>();
  readonly #materials = new Map<string, Promise<Material>>();

  constructor(renderer: WebGPURenderer) {
    this.#loader = new KTX2Loader().detectSupport(renderer);
    this.#anisotropy = Math.min(8, renderer.getMaxAnisotropy());
  }

  get(name: MaterialName, options: Readonly<MaterialOptions> = {}): Promise<Material> {
    const key = `${name} ${JSON.stringify(Object.entries(options).toSorted(([a], [b]) => (a < b ? -1 : 1)))}`;
    return this.#once(key, async () => {
      const maps = await this.#load(name, true);
      return createSurface(
        name,
        LIBRARY[name],
        catalogue.materials[name],
        { ...maps, variation: this.#variation, detail: this.#detail },
        options,
      );
    });
  }

  decals(): Promise<Material> {
    return this.#once('decals', async () => createDecalSurface(await this.#load('decals', false)));
  }

  decal(name: DecalName): DecalCell {
    return decalCell(name);
  }

  dispose(): void {
    const ignore = (): void => undefined;
    for (const material of this.#materials.values()) material.then((made) => { made.dispose(); }, ignore);
    for (const maps of this.#maps.values()) {
      maps.then((made) => { for (const texture of [made.color, made.normal, made.orm]) texture.dispose(); }, ignore);
    }
    this.#variation.dispose();
    this.#detail.dispose();
    this.#loader.dispose();
  }

  /** Forgets failures, so that asking again tries again. */
  #once(key: string, make: () => Promise<Material>): Promise<Material> {
    let material = this.#materials.get(key);
    if (!material) {
      material = make();
      material.catch(() => this.#materials.delete(key));
      this.#materials.set(key, material);
    }
    return material;
  }

  #load(folder: string, repeat: boolean): Promise<Maps> {
    let maps = this.#maps.get(folder);
    if (!maps) {
      maps = this.#loadMaps(folder, repeat);
      maps.catch(() => this.#maps.delete(folder));
      this.#maps.set(folder, maps);
    }
    return maps;
  }

  async #loadMaps(folder: string, repeat: boolean): Promise<Maps> {
    const load = async (map: keyof Maps): Promise<Texture> => {
      const file = FILES[`/assets/materials/${folder}/${map}.ktx2`];
      if (!file) throw new Error(`assets/materials/${folder}/${map}.ktx2 is missing`);
      const texture = await this.#loader.loadAsync(file);
      texture.colorSpace = map === 'color' ? SRGBColorSpace : NoColorSpace;
      texture.wrapS = texture.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
      texture.anisotropy = this.#anisotropy;
      return texture;
    };
    const [color, normal, orm] = await Promise.all([load('color'), load('normal'), load('orm')]);
    return { color, normal, orm };
  }
}

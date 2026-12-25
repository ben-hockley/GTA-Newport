import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { attribute, uniform, vec4 } from 'three/tsl';
import { DoubleSide, type Material, MeshStandardNodeMaterial, SRGBColorSpace, type Texture } from 'three/webgpu';
import { graphics } from '../../engine/graphics.ts';
import { materials } from '../../engine/materials.ts';
import { storedTint } from '../buildings/glass.ts';
import { BuildingMaterials } from '../buildings/materials.ts';
import type { Drawn } from './slots.ts';

const MURALS = import.meta.glob<string>('../../../assets/landmarks/*/mural.ktx2', { query: '?url', import: 'default', eager: true });

/** The landmarks' materials, each made once for all of them. */
export class Looks {
  /** 0 by day, 1 at night. */
  readonly dark = uniform(0);
  readonly #buildings = new BuildingMaterials();
  readonly #own = new Map<string, Material>();
  readonly #loader = new KTX2Loader();
  readonly #murals = new Map<string, Promise<Material>>();
  readonly #pictures: Texture[] = [];

  get({ kind, name }: Drawn): Promise<Material> {
    switch (kind) {
      case 'library':
        return materials.get(name);
      case 'building':
        return this.#buildings.get(name);
      case 'window':
        return this.#buildings.get('glass');
      case 'mural': {
        const made = this.#murals.get(name) ?? this.#makeMural(name);
        this.#murals.set(name, made);
        return made;
      }
      case 'pane':
      case 'glow': {
        const made = this.#own.get(kind) ?? this.#glowing(kind);
        this.#own.set(kind, made);
        return Promise.resolve(made);
      }
    }
  }

  /** Glazed tiles, such as those that `tools/landmarks/mural.ts` draws. */
  async #makeMural(folder: string): Promise<Material> {
    const url = MURALS[`../../../assets/landmarks/${folder}/mural.ktx2`];
    if (url === undefined) throw new Error(`There is no assets/landmarks/${folder}/mural.ktx2`);
    const map = await this.#loader.detectSupport(graphics.renderer).loadAsync(url);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = Math.min(8, graphics.renderer.getMaxAnisotropy());
    this.#pictures.push(map);
    const material = new MeshStandardNodeMaterial({ name: 'landmark-mural', map, roughness: 0.4 });
    this.#own.set(`mural ${folder}`, material);
    return material;
  }

  #glowing(kind: 'pane' | 'glow'): Material {
    const clear = kind === 'pane';
    const material = new MeshStandardNodeMaterial({ name: `landmark-${kind}`, roughness: clear ? 0.12 : 0.45, ...(clear ? { transparent: true, depthWrite: false, side: DoubleSide } : {}) });
    const tint = storedTint();
    const glow = attribute<'vec2'>('glow', 'vec2');
    material.colorNode = vec4(tint, clear ? attribute<'vec4'>('tint', 'vec4').a : 1);
    material.emissiveNode = tint.mul(glow.y.mul(this.dark).add(glow.x));
    return material;
  }

  dispose(): void {
    this.#buildings.dispose();
    for (const material of this.#own.values()) material.dispose();
    for (const picture of this.#pictures) picture.dispose();
    this.#loader.dispose();
  }
}

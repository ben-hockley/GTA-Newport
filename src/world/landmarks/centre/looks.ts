import { attribute, uniform, vec4 } from 'three/tsl';
import { DoubleSide, type Material, MeshStandardNodeMaterial } from 'three/webgpu';
import { materials } from '../../../engine/materials.ts';
import { storedTint } from '../../buildings/glass.ts';
import { BuildingMaterials } from '../../buildings/materials.ts';
import type { Drawn } from './slots.ts';

/** The landmarks' materials, each made once for all of them. */
export class Looks {
  /** 0 by day, 1 at night. */
  readonly dark = uniform(0);
  readonly #buildings = new BuildingMaterials();
  readonly #own = new Map<string, Material>();

  get({ kind, name }: Drawn): Promise<Material> {
    switch (kind) {
      case 'library':
        return materials.get(name);
      case 'building':
        return this.#buildings.get(name);
      case 'window':
        return this.#buildings.get('glass');
      case 'pane':
      case 'glow': {
        const made = this.#own.get(kind) ?? this.#glowing(kind);
        this.#own.set(kind, made);
        return Promise.resolve(made);
      }
    }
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
  }
}

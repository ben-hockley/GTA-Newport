import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { attribute, texture, uv, vec4 } from 'three/tsl';
import { type Material, MeshStandardNodeMaterial, type Node, SRGBColorSpace, type Texture } from 'three/webgpu';
import signsUrl from '../../../assets/buildings/signs/color.ktx2?url';
import { graphics } from '../../engine/graphics.ts';
import { type MaterialName, materials } from '../../engine/materials.ts';
import { createFar } from './far.ts';
import { createGlass, storedTint } from './glass.ts';
import { BASE_COLOURS, type SurfaceName } from './looks.ts';
import { windowLight } from './night.ts';

/** Lettering. White in the atlas, coloured by the mesh, and lit at night by its `grime`. */
function createSignMaterial(map: Texture): MeshStandardNodeMaterial {
  const picture = texture(map, uv());
  const material = new MeshStandardNodeMaterial({
    name: 'building-signs',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    roughness: 0.55,
  });
  const colour = picture.rgb.mul(storedTint());
  material.colorNode = vec4(colour, picture.a);
  material.emissiveNode = colour.mul(attribute<'float'>('grime', 'float')).mul(windowLight.dark).mul(1.3);
  return material;
}

/** Every material that buildings use, each made once. All buildings share them. */
export class BuildingMaterials {
  readonly #made = new Map<SurfaceName, Promise<Material>>();
  readonly #loader = new KTX2Loader();
  #signs: Texture | undefined;

  get(name: SurfaceName): Promise<Material> {
    let material = this.#made.get(name);
    if (!material) {
      material = this.#make(name);
      material.catch(() => this.#made.delete(name));
      this.#made.set(name, material);
    }
    return material;
  }

  dispose(): void {
    const ignore = (): void => undefined;
    for (const [name, made] of this.#made) if (name !== 'decal') made.then((material) => { material.dispose(); }, ignore);
    this.#made.clear();
    this.#signs?.dispose();
    this.#loader.dispose();
  }

  async #make(name: SurfaceName): Promise<Material> {
    switch (name) {
      case 'glass':
        return createGlass();
      case 'far':
        return createFar();
      case 'decal':
        return materials.decals();
      case 'sign': {
        const map = await this.#loader.detectSupport(graphics.renderer).loadAsync(signsUrl);
        map.colorSpace = SRGBColorSpace;
        map.anisotropy = Math.min(8, graphics.renderer.getMaxAnisotropy());
        this.#signs = map;
        return createSignMaterial(map);
      }
      default:
        return tinted(name);
    }
  }
}

/** A copy of a library material that multiplies its colour by the one stored in the mesh. */
async function tinted(name: MaterialName): Promise<Material> {
  const bases: Partial<Record<MaterialName, string>> = BASE_COLOURS;
  const color = bases[name];
  if (color === undefined) throw new Error(`Buildings have no base colour for ${name}`);
  const shared = await materials.get(name, { color, grimeAttribute: true });
  const copy = new MeshStandardNodeMaterial().copy(shared);
  copy.name = `building-${name}`;
  if (!copy.colorNode) throw new Error(`${name} has no colour to tint`);
  copy.colorNode = vec4((copy.colorNode as Node<'vec4'>).rgb.mul(storedTint()), 1);
  return copy;
}

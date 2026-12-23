import type { Material } from 'three/webgpu';

/**
 * How any folder gets a material:
 *
 *     const brick = await materials.get('red-brick');
 *
 * `src/render/materials/` supplies them. The names live here because feature folders may import only
 * from `src/engine/`. docs/art-direction.md shows each one and says where to use it.
 */
export const MATERIAL_NAMES = [
  // Brick
  'red-brick',
  'red-brick-modern',
  'red-brick-old',
  'yellow-brick',
  'brown-brick',
  'painted-brick',
  'blue-brick',
  // Stone
  'bath-stone',
  'bath-stone-rough',
  'bath-stone-weathered',
  'rubble-stone',
  'dressed-stone',
  // Render and concrete
  'pebbledash',
  'render',
  'render-rough',
  'render-worn',
  'concrete-board',
  'concrete-cast',
  'concrete-ribbed',
  'concrete-block',
  // Roofs
  'slate-roof',
  'clay-roof',
  'concrete-tile-roof',
  'roofing-felt',
  // Metal
  'corrugated-steel',
  'corrugated-rusty',
  'steel-cladding',
  'painted-metal',
  'rusted-paint',
  'rust',
  'roller-shutter',
  // Streets
  'asphalt',
  'asphalt-worn',
  'asphalt-footway',
  'paving-slabs',
  'paving-granite',
  'block-paving',
  'granite-setts',
  'tactile-paving',
  'concrete-ground',
  'gravel',
  // Nature
  'grass',
  'grass-rough',
  'river-mud',
  'earth',
  'rock',
  // Timber
  'timber-weathered',
  'timber-painted',
] as const;

export type MaterialName = (typeof MATERIAL_NAMES)[number];

export interface MaterialOptions {
  /** Average colour, such as `'#2f4a3c'` for a painted shutter. The library's own by default. */
  color?: string;
  /**
   * `uv` (default): the mesh has UVs in metres. u runs to the right and v upwards, and on walls v is
   * 0 at the ground, which is where the grime gathers.
   * `world`: no UVs needed. The pattern follows world position, so use it only on things that never
   * move. On rounded shapes it stretches.
   */
  mapping?: 'uv' | 'world';
  /** World mapping only: height of the ground at the foot of the wall. Without it, no grime there. */
  groundY?: number;
  /** Height of the top of the wall above its foot, in metres. Adds streaks running down from it. */
  wallTop?: number;
  /** 0 is freshly cleaned, 1 (default) normal for the city, 2 neglected. */
  grime?: number;
  /**
   * The mesh has a float attribute `grime`, from 0 to 1, for dirt in places only the mesh knows:
   * under sills and gutters, in corners, along edges.
   */
  grimeAttribute?: boolean;
}

export const DECAL_NAMES = [
  'manhole-round',
  'manhole-square',
  'gully',
  'oil-stain',
  'moss',
  'patch',
  'patch-worn',
  'broken-strip-1',
  'broken-strip-2',
  'crack-long',
  'crack-web',
  'streaks',
  'damp',
  'rust-run',
  'leak',
  'gum',
  'leaves',
  'tag-1',
  'tag-2',
  'tag-3',
  'tag-4',
  'poster-1',
  'poster-2',
  'poster-3',
  'poster-4',
] as const;

export type DecalName = (typeof DECAL_NAMES)[number];

export interface DecalCell {
  /** Real size in metres. */
  readonly width: number;
  readonly height: number;
  /** Corners in the atlas. (u0, v0) is the bottom left of the picture and (u1, v1) the top right. */
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

export interface MaterialSource {
  get(name: MaterialName, options?: Readonly<MaterialOptions>): Promise<Material>;
  /** One material for every decal, so that all of them can share a draw call. */
  decals(): Promise<Material>;
  decal(name: DecalName): DecalCell;
}

class Materials implements MaterialSource {
  #source: MaterialSource | undefined;

  /** Called by `src/render/materials/`, before any other system's `init`. */
  provide(source: MaterialSource | undefined): void {
    this.#source = source;
  }

  /**
   * The same name and options always give the same object, so never change or dispose it. Multiply
   * its colour per instance with `InstancedMesh.setColorAt` or `BatchedMesh.setColorAt`.
   */
  get(name: MaterialName, options?: Readonly<MaterialOptions>): Promise<Material> {
    return this.#provided().get(name, options);
  }

  decals(): Promise<Material> {
    return this.#provided().decals();
  }

  decal(name: DecalName): DecalCell {
    return this.#provided().decal(name);
  }

  #provided(): MaterialSource {
    if (!this.#source) throw new Error('Materials are not ready. Ask for them in init or later.');
    return this.#source;
  }
}

export const materials = new Materials();

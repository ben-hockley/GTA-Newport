import { BufferAttribute, type BufferGeometry, DynamicDrawUsage, type Material, type Mesh } from 'three/webgpu';

/** Some of the triangles of a mesh. */
export interface Range {
  start: number;
  count: number;
}

/**
 * A mesh of many pieces, of which it draws only the chosen ones, in one call. The corners stay where they
 * are, and the list of triangles is copied together again when the choice changes.
 */
export class Chosen {
  readonly mesh: Mesh<BufferGeometry, Material>;
  readonly #all: Uint32Array;
  readonly #index: BufferAttribute;
  /** By name. */
  readonly #ranges: ReadonlyMap<string, Range>;

  constructor(mesh: Mesh<BufferGeometry, Material>, index: Uint32Array, ranges: ReadonlyMap<string, Range>) {
    this.mesh = mesh;
    this.#all = index;
    this.#ranges = ranges;
    this.#index = new BufferAttribute(new Uint32Array(index.length), 1).setUsage(DynamicDrawUsage);
    mesh.geometry.setIndex(this.#index);
    // The choice is made here, not by the renderer.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.visible = false;
  }

  /** `keys` names the pieces, as `ranges` does. */
  choose(keys: readonly string[]): void {
    let count = 0;
    for (const key of keys) {
      const range = this.#ranges.get(key);
      if (!range) continue;
      (this.#index.array as Uint32Array).set(this.#all.subarray(range.start, range.start + range.count), count);
      count += range.count;
    }
    this.mesh.visible = count > 0;
    this.mesh.geometry.setDrawRange(0, count);
    if (count === 0) return;
    this.#index.clearUpdateRanges();
    this.#index.addUpdateRange(0, count);
    this.#index.needsUpdate = true;
  }
}

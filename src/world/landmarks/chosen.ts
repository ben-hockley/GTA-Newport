import { BufferAttribute, type BufferGeometry, type Material, type Mesh } from 'three/webgpu';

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
  /** What it draws now. */
  #chosen: readonly string[] = [];

  constructor(mesh: Mesh<BufferGeometry, Material>, index: Uint32Array, ranges: ReadonlyMap<string, Range>) {
    this.mesh = mesh;
    this.#all = index;
    this.#ranges = ranges;
    // Not marked as dynamic: three.js would then send all of it again for every pass, changed or not.
    this.#index = new BufferAttribute(new Uint32Array(index.length), 1);
    mesh.geometry.setIndex(this.#index);
    // The choice is made here, not by the renderer.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.visible = false;
  }

  /** `keys` names the pieces, as `ranges` does. */
  choose(keys: readonly string[]): void {
    const known = keys.filter((key) => this.#ranges.has(key));
    if (known.length === this.#chosen.length && known.every((key, i) => key === this.#chosen[i])) return;
    this.#chosen = known;
    let count = 0;
    for (const key of known) {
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

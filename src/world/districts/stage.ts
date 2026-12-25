/** Brings meshes on during play without a pause, and takes them off again. */
import { BufferAttribute, type BufferGeometry, type Material, Mesh } from 'three/webgpu';

export type AnyMesh = Mesh<BufferGeometry, Material>;

/** At most this much is sent to the graphics card in a frame, unless a single mesh is larger. */
const FRAME_BYTES = 3_000_000;

const attributesOf = ({ geometry }: AnyMesh): BufferAttribute[] => [...Object.values(geometry.attributes), geometry.index].filter((attribute) => attribute instanceof BufferAttribute);
const bytesOf = (mesh: AnyMesh): number => attributesOf(mesh).reduce((sum, { array }) => sum + array.byteLength, 0);

/**
 * Frees everything. three.js keeps what it worked out for each view of a mesh, and the mesh with it, until
 * the mesh itself is disposed of.
 */
export function discard(mesh: AnyMesh): void {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.dispose();
}

/** Drops the copy of the corners in main memory, once the graphics card has its own. The triangles stay, because they may change. */
export function release({ geometry }: AnyMesh): void {
  for (const attribute of Object.values(geometry.attributes)) {
    // The type of the array still has to say what the numbers are.
    if (attribute instanceof BufferAttribute) attribute.array = attribute.array.slice(0, 0);
  }
}

interface Group {
  readonly waiting: AnyMesh[];
  readonly sent: { mesh: AnyMesh; culled: boolean }[];
  readonly ready: () => void;
}

/**
 * three.js sends a mesh when it first draws it. So each is drawn once with no triangles, a few in a frame, and
 * `ready` is called when all of its group are there.
 */
export class Stage {
  readonly #groups = new Set<Group>();
  #hurry = false;

  /** The meshes must be in the scene, and `ready` makes them visible. Returns a function that calls it off. */
  add(meshes: readonly AnyMesh[], ready: () => void): () => void {
    for (const mesh of meshes) mesh.visible = false;
    const group: Group = { waiting: [...meshes], sent: [], ready };
    this.#groups.add(group);
    return () => { this.#groups.delete(group); };
  }

  /** Sends everything that waits with the next frame, however long that takes. */
  rush(): void {
    this.#hurry = true;
  }

  /** Once in each frame, before it is drawn. */
  update(): void {
    const most = this.#hurry ? Infinity : FRAME_BYTES;
    this.#hurry = false;
    let bytes = 0;
    for (const group of this.#groups) {
      settle(group);
      if (group.waiting.length === 0) {
        this.#groups.delete(group);
        group.ready();
        continue;
      }
      for (let next = group.waiting.at(-1); next; next = group.waiting.at(-1)) {
        const own = bytesOf(next);
        if (bytes > 0 && bytes + own > most) return;
        bytes += own;
        group.waiting.pop();
        group.sent.push({ mesh: next, culled: next.frustumCulled });
        next.geometry.setDrawRange(0, 0);
        next.frustumCulled = false;
        next.visible = true;
      }
    }
  }
}

function settle({ sent }: Group): void {
  for (const { mesh, culled } of sent) {
    mesh.visible = false;
    mesh.frustumCulled = culled;
    mesh.geometry.setDrawRange(0, Infinity);
  }
  sent.length = 0;
}

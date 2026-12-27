/**
 * Finds the hidden things in a scene that need a shader which nothing before them has needed. Hidden things cannot be
 * compiled in advance, and the game stops for up to a fifth of a second when one of them is first shown.
 */
import type { BufferAttribute, InterleavedBufferAttribute, Mesh, Object3D } from 'three/webgpu';

/** Shaders depend on the material and on the kinds of numbers that a mesh has. */
function kindOf(mesh: Mesh): string {
  const materials = [mesh.material].flat();
  const numbers = Object.entries(mesh.geometry.attributes as Record<string, BufferAttribute | InterleavedBufferAttribute>)
    .map(([name, { array, itemSize, normalized }]) => `${name}:${array.constructor.name}${String(itemSize)}${normalized ? 'n' : ''}`).sort();
  const { isInstancedMesh = false, isBatchedMesh = false, instanceColor } = mesh as { isInstancedMesh?: boolean; isBatchedMesh?: boolean; instanceColor?: unknown };
  const coloured = Boolean(instanceColor);
  return [...materials.map(({ uuid }) => uuid), ...numbers, String(isInstancedMesh), String(isBatchedMesh), String(coloured), String(mesh.receiveShadow)].join(' ');
}

const isMesh = (object: Object3D): object is Mesh => (object as { isMesh?: boolean }).isMesh === true;

export class Unseen {
  readonly #known = new Set<string>();

  /**
   * Shows one hidden mesh of each new kind while `list` runs, next to all that can be seen already. Everything is as it
   * was when this returns.
   */
  show<T>(scene: Object3D, list: () => T): T {
    const wanted: Mesh[] = [];
    const visit = (object: Object3D, seen: boolean): void => {
      const shown = seen && object.visible;
      if (isMesh(object)) {
        const kind = kindOf(object);
        if (!shown && !this.#known.has(kind)) wanted.push(object);
        this.#known.add(kind);
      }
      for (const child of object.children) visit(child, shown);
    };
    visit(scene, true);

    const before = new Map<Object3D, boolean>();
    const set = (object: Object3D, visible: boolean): void => {
      if (!before.has(object)) before.set(object, object.visible);
      object.visible = visible;
    };
    const kept = new Set<Object3D>(wanted);
    for (const mesh of wanted) mesh.traverseAncestors((above) => kept.add(above));
    for (const object of kept) {
      if (object.visible) continue;
      // Showing a group must not show the rest of what is in it.
      for (const child of object.children) if (!kept.has(child)) set(child, false);
      set(object, true);
    }
    try {
      return list();
    } finally {
      for (const [object, visible] of before) object.visible = visible;
    }
  }
}

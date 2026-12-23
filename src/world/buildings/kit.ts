/**
 * The parts that tools/blender/buildings/kit.py makes, ready to be put into buildings. No renderer is
 * needed here, so tests and workers can use it.
 */

/** The faces of a part that share a slot. x runs to the viewer's right, y up and z out of the wall. */
export interface PartMesh {
  slot: string;
  position: Float32Array;
  normal: Float32Array;
  index: ArrayLike<number>;
}

export interface Part {
  /** The size it was drawn at. 0 means that it is not stretched that way. */
  width: number;
  height: number;
  /** This far from each edge nothing is stretched, so that frames keep their thickness. */
  margin: number;
  near: PartMesh[];
  /** Simpler, for a distance. Small parts have none. */
  far?: PartMesh[];
}

export type Kit = ReadonlyMap<string, Part>;

/** One node of the .glb. The positions already have the node's own transform applied. */
export interface KitNode {
  name: string;
  meshes: PartMesh[];
}

const NAME = /^(.+)_w(\d+)_h(\d+)_m(\d+)(_far)?$/;

export function assembleKit(nodes: readonly KitNode[]): Kit {
  const kit = new Map<string, Part>();
  // The near version of each part comes first.
  for (const { name, meshes } of nodes.toSorted((a, b) => a.name.length - b.name.length)) {
    const [, id, width, height, margin, far] = NAME.exec(name) ?? [];
    if (id === undefined) throw new Error(`"${name}" is not the name of a building part`);
    const known = kit.get(id);
    if (far) {
      if (!known) throw new Error(`${id} has no near version`);
      known.far = meshes;
    } else {
      kit.set(id, {
        width: Number(width) / 1000,
        height: Number(height) / 1000,
        margin: Number(margin) / 1000,
        near: meshes,
      });
    }
  }
  return kit;
}

/** The file faces -z, as every model does. Turns a point or direction to face +z. */
export function faceViewer(values: Float32Array): Float32Array {
  for (let i = 0; i < values.length; i += 3) {
    values[i] = -(values[i] ?? 0);
    values[i + 2] = -(values[i + 2] ?? 0);
  }
  return values;
}

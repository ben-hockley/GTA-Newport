/** Cuts a mesh that covers the whole map into tiles, so that only those in view are drawn. */
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three/webgpu';

/** Larger tiles draw more than is in view, and smaller ones take more draw calls. */
const TILE = 480;
/** A mesh with fewer triangles than this stays whole, as another draw call would cost more. */
const WORTH_CUTTING = 20_000;

/** One geometry for each tile with something in it, sharing the vertices of `whole`. A small mesh comes back as it is. */
export function cutIntoTiles(whole: BufferGeometry): BufferGeometry[] {
  const { position } = whole.attributes;
  const { index } = whole;
  if (!position || !index) return [];
  if (index.count / 3 < WORTH_CUTTING) return [whole];
  const tiles = new Map<string, number[]>();
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const middle = (axis: 'getX' | 'getZ'): number => Math.floor(corners.reduce((sum, corner) => sum + position[axis](corner), 0) / 3 / TILE);
    const id = `${String(middle('getX'))} ${String(middle('getZ'))}`;
    const list = tiles.get(id);
    if (list) list.push(...corners);
    else tiles.set(id, corners);
  }
  return [...tiles.values()].map((corners) => {
    const tile = new BufferGeometry();
    for (const [name, attribute] of Object.entries(whole.attributes)) tile.setAttribute(name, attribute);
    tile.setIndex(new BufferAttribute(Uint32Array.from(corners), 1));
    // Three.js would measure every vertex, not only the tile's.
    tile.boundingSphere = around(corners, position as BufferAttribute);
    return tile;
  });
}

function around(corners: readonly number[], position: BufferAttribute): Sphere {
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  const point = new Vector3();
  for (const corner of corners) {
    point.fromBufferAttribute(position, corner);
    low.min(point);
    high.max(point);
  }
  return new Sphere(low.clone().add(high).multiplyScalar(0.5), low.distanceTo(high) / 2);
}

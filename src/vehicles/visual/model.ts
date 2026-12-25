/** Reads the files that `tools/blender/vehicles/` makes. */
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Box3, BufferAttribute, BufferGeometry, Mesh, type Object3D, Vector3 } from 'three/webgpu';
import buggyUrl from '../../../assets/vehicles/golf-buggy.glb?url';
import hatchbackUrl from '../../../assets/vehicles/hatchback.glb?url';
import saloonUrl from '../../../assets/vehicles/saloon.glb?url';
import vanUrl from '../../../assets/vehicles/van.glb?url';
import type { ModelName } from './catalogue.ts';

/** What a triangle is made of. The same order as `SLOTS` in `tools/blender/vehicles/parts.py`. */
export const SLOTS = [
  'paint', 'trim', 'rubber', 'chrome', 'alloy', 'steel', 'tyre', 'under', 'cloth', 'dash', 'lining', 'reflector',
  'red', 'amber', 'clear', 'plate-front', 'plate-rear', 'badge', 'disc', 'window', 'gauge', 'cap', 'vinyl',
  'glass', 'lens',
  // Not in the files: the shade on the road below, from `shadeOf`.
  'shade',
] as const;
export type Slot = (typeof SLOTS)[number];

/** Slots from here on are seen through. */
const SEE_THROUGH = SLOTS.indexOf('glass');
const FAR_SLOTS: ReadonlyMap<number, number> = new Map([[SEE_THROUGH, SLOTS.indexOf('window')], [SLOTS.indexOf('lens'), SLOTS.indexOf('clear')]]);
export const LEVELS = 4;
/** The closest levels of detail have doors and lids of their own. */
export const OPENING_LEVELS = 2;

/** One part, or one part's glass. Either may be missing. */
export interface Piece {
  readonly solid: BufferGeometry | undefined;
  readonly glass: BufferGeometry | undefined;
}

/** The parts of one level of detail by name. `whole` is the body with everything on it closed. */
export type Level = ReadonlyMap<string, Piece>;

interface Arrays {
  position: Float32Array;
  normal: Int16Array;
  uv: Float32Array;
  /** Slot, lamp, light that reaches it, and nothing. */
  data: Uint8Array;
  index: Uint32Array;
}

function decode(mesh: Mesh, level: number): Arrays {
  const { geometry, matrixWorld } = mesh;
  const [from, normals, uvs, data] = [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.getAttribute('uv'), geometry.getAttribute('_data')];
  const order = geometry.getIndex();
  if (!order) throw new Error(`${mesh.name} has no index`);
  const count = from.count;
  const result: Arrays = { position: new Float32Array(count * 3), normal: new Int16Array(count * 4), uv: new Float32Array(count * 2), data: new Uint8Array(count * 4), index: Uint32Array.from(order.array) };
  const at = new Vector3();
  for (let i = 0; i < count; i++) {
    at.fromBufferAttribute(from, i).applyMatrix4(matrixWorld).toArray(result.position, i * 3);
    at.fromBufferAttribute(normals, i).normalize().multiplyScalar(32767);
    result.normal.set([Math.round(at.x), Math.round(at.y), Math.round(at.z)], i * 4);
    result.uv.set([uvs.getX(i), uvs.getY(i)], i * 2);
    const slot = data.getX(i);
    // Far away there is nothing behind the glass to be seen.
    result.data.set([level < OPENING_LEVELS ? slot : (FAR_SLOTS.get(slot) ?? slot), data.getY(i), data.getZ(i)], i * 4);
  }
  return result;
}

/** Joins the triangles that are seen through, or those that are not. */
function join(parts: readonly Arrays[], seeThrough: boolean): BufferGeometry | undefined {
  const kept = parts.map((part) => {
    const index: number[] = [];
    for (let i = 0; i < part.index.length; i += 3) {
      const [a = 0, b = 0, c = 0] = part.index.subarray(i, i + 3);
      if ((part.data[a * 4] ?? 0) >= SEE_THROUGH === seeThrough) index.push(a, b, c);
    }
    // Only the vertices that are still used.
    const renamed = new Map<number, number>();
    for (const corner of index) if (!renamed.has(corner)) renamed.set(corner, renamed.size);
    return { part, index, renamed };
  });
  const vertices = kept.reduce((sum, { renamed }) => sum + renamed.size, 0);
  if (vertices === 0) return undefined;
  const all: Arrays = {
    position: new Float32Array(vertices * 3), normal: new Int16Array(vertices * 4), uv: new Float32Array(vertices * 2), data: new Uint8Array(vertices * 4),
    index: new Uint32Array(kept.reduce((sum, { index }) => sum + index.length, 0)),
  };
  let [start, k] = [0, 0];
  for (const { part, index, renamed } of kept) {
    for (const [from, to] of renamed) {
      const at = start + to;
      all.position.set(part.position.subarray(from * 3, from * 3 + 3), at * 3);
      all.normal.set(part.normal.subarray(from * 4, from * 4 + 4), at * 4);
      all.uv.set(part.uv.subarray(from * 2, from * 2 + 2), at * 2);
      all.data.set(part.data.subarray(from * 4, from * 4 + 4), at * 4);
    }
    for (const corner of index) all.index[k++] = start + (renamed.get(corner) ?? 0);
    start += renamed.size;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(all.position, 3));
  geometry.setAttribute('normal', new BufferAttribute(all.normal, 4, true));
  geometry.setAttribute('uv', new BufferAttribute(all.uv, 2));
  geometry.setAttribute('data', new BufferAttribute(all.data, 4, true));
  geometry.setIndex(new BufferAttribute(all.index, 1));
  return geometry;
}

const piece = (parts: readonly Arrays[]): Piece => ({ solid: join(parts, false), glass: join(parts, true) });

/** Turns a loaded file into geometry that all parts of a batch can share. */
export function readModel(scene: Object3D): Level[] {
  scene.updateMatrixWorld(true);
  return Array.from({ length: LEVELS }, (_, level) => {
    const node = scene.getObjectByName(`LOD${String(level)}`);
    if (!node) throw new Error(`The model has no LOD${String(level)}`);
    const parts = new Map<string, Arrays>();
    for (const child of node.children) {
      child.traverse((object) => {
        if (object instanceof Mesh) parts.set(String(child.userData.name ?? child.name), decode(object as Mesh, level));
      });
    }
    const pieces = new Map<string, Piece>();
    const closed = [...parts].filter(([name]) => name !== 'wheel' && name !== 'steer');
    pieces.set('whole', piece(closed.map(([, arrays]) => arrays)));
    const outline = pieces.get('whole')?.solid;
    if (outline) pieces.set('shade', { solid: undefined, glass: shadeOf(outline) });
    for (const [name, arrays] of parts) if (level < OPENING_LEVELS || name === 'wheel') pieces.set(name, piece([arrays]));
    return pieces;
  });
}

/** A flat sheet that darkens the road under a car. Its `uv` is metres inwards from the car's edge, across and along. */
export function shadeOf(whole: BufferGeometry): BufferGeometry {
  whole.computeBoundingBox();
  const { min, max } = whole.boundingBox ?? new Box3();
  // Mirrors stick out, but throw no shade to speak of.
  const [half, spread, steps] = [Math.min(-min.x, max.x) - 0.12, 0.34, 6];
  const [position, uv]: [number[], number[]] = [[], []];
  const index: number[] = [];
  const along = (t: number, low: number, high: number): number => low - spread + (high - low + spread * 2) * t;
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      const [x, z] = [along(i / steps, -half, half), along(j / steps, min.z, max.z)];
      position.push(x, 0, z);
      uv.push(half - Math.abs(x), Math.min(z - min.z, max.z - z));
      const k = i * (steps + 1) + j;
      if (i < steps && j < steps) index.push(k, k + 1, k + steps + 1, k + 1, k + steps + 2, k + steps + 1);
    }
  }
  const count = position.length / 3;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(Int16Array.from({ length: count * 4 }, (_, i) => (i % 4 === 1 ? 32767 : 0)), 4, true));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('data', new BufferAttribute(Uint8Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? SLOTS.indexOf('shade') : i % 4 === 2 ? 255 : 0)), 4, true));
  geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return geometry;
}

const URLS: Readonly<Record<ModelName, string>> = { 'hatchback': hatchbackUrl, 'saloon': saloonUrl, 'van': vanUrl, 'golf-buggy': buggyUrl };

export async function loadModels(): Promise<ReadonlyMap<ModelName, readonly Level[]>> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const entries = Object.entries(URLS) as [ModelName, string][];
  return new Map(await Promise.all(entries.map(async ([name, url]) => [name, readModel((await loader.loadAsync(url)).scene)] as const)));
}

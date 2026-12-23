/**
 * All props' meshes in one set of arrays, cut into clusters of up to 64 triangles. `batch.ts` can then
 * draw any mix of props and levels of detail at once. No graphics card needed here.
 */
import { Builder, type Detail, type MeshData } from './builder.ts';

export const CLUSTER_TRIANGLES = 64;
export const CLUSTER_INDICES = CLUSTER_TRIANGLES * 3;
/** 32-bit words per vertex: position, normal, UV, colour and extra. */
export const VERTEX_WORDS = 8;
/** What each draw call shows. A prop can have parts in every one of them. */
export const LAYERS = ['solid', 'glass', 'plant'] as const;
export type Layer = (typeof LAYERS)[number];
export const DETAILS = [0, 1, 2] as const satisfies readonly Detail[];

export interface PropMeshes {
  readonly vertices: Uint32Array<ArrayBuffer>;
  readonly indices: Uint32Array<ArrayBuffer>;
  /** First cluster and number of clusters of every prop, detail and layer. See `rangeAt`. */
  readonly ranges: Uint32Array;
  /** Triangles of every prop and detail, all layers together. */
  readonly triangles: Uint32Array;
  /** Smallest and largest x, y and z of each prop's closest level. */
  readonly bounds: Float32Array;
}

/** Where a range starts in `PropMeshes.ranges`. */
export const rangeAt = (prop: number, detail: number, layer: number): number =>
  ((prop * DETAILS.length + detail) * LAYERS.length + layer) * 2;

const float = new Float32Array(1);
const word = new Uint32Array(float.buffer);
function bits(value: number): number {
  float[0] = value;
  return word[0] ?? 0;
}

const unit = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);
const pack4 = (a: number, b: number, c: number, d: number): number => ((d << 24) | (c << 16) | (b << 8) | a) >>> 0;

/** Folds a unit vector onto a square, so that it fits in two numbers. */
function packNormal(x: number, y: number, z: number): number {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let [u, v] = [x / sum, y / sum];
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  const half = (value: number): number => Math.round(Math.min(1, Math.max(-1, value)) * 32767) & 0xffff;
  return ((half(v) << 16) | half(u)) >>> 0;
}

export function buildMeshes(props: readonly { readonly build: (builder: Builder) => void }[]): PropMeshes {
  const vertices: number[] = [];
  const indices: number[] = [];
  const ranges = new Uint32Array(props.length * DETAILS.length * LAYERS.length * 2);
  const triangles = new Uint32Array(props.length * DETAILS.length);
  const bounds = new Float32Array(props.length * 6);
  let vertexCount = 0;

  const add = (mesh: MeshData): [first: number, count: number] => {
    const first = indices.length / CLUSTER_INDICES;
    if (mesh.index.length === 0) return [first, 0];
    const { position, normal, uv, color, extra } = mesh;
    for (let i = 0; i < position.length / 3; i++) {
      const at = (list: readonly number[], size: number, k: number): number => list[i * size + k] ?? 0;
      // Square roots keep steps between dark colours small.
      const tone = (k: number): number => unit(Math.sqrt(at(color, 4, k)));
      vertices.push(
        bits(at(position, 3, 0)), bits(at(position, 3, 1)), bits(at(position, 3, 2)),
        packNormal(at(normal, 3, 0), at(normal, 3, 1), at(normal, 3, 2)),
        bits(at(uv, 2, 0)), bits(at(uv, 2, 1)),
        pack4(tone(0), tone(1), tone(2), unit(at(color, 4, 3))),
        pack4(at(extra, 4, 0), unit(at(extra, 4, 1)), unit(at(extra, 4, 2)), unit(at(extra, 4, 3))),
      );
    }
    for (const index of mesh.index) indices.push(index + vertexCount);
    vertexCount += position.length / 3;
    // Fills the last cluster with triangles that have no area.
    const last = indices.at(-1) ?? 0;
    while (indices.length % CLUSTER_INDICES !== 0) indices.push(last);
    return [first, indices.length / CLUSTER_INDICES - first];
  };

  props.forEach(({ build }, prop) => {
    for (const detail of DETAILS) {
      const builder = new Builder(detail);
      build(builder);
      LAYERS.forEach((layer, l) => {
        ranges.set(add(builder[layer]), rangeAt(prop, detail, l));
        const at = prop * DETAILS.length + detail;
        triangles[at] = (triangles[at] ?? 0) + builder[layer].index.length / 3;
      });
      if (detail !== 0) continue;
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const layer of LAYERS) {
        builder[layer].position.forEach((value, i) => {
          box[i % 3] = Math.min(box[i % 3] ?? 0, value);
          box[(i % 3) + 3] = Math.max(box[(i % 3) + 3] ?? 0, value);
        });
      }
      bounds.set(box, prop * 6);
    }
  });
  return { vertices: new Uint32Array(vertices), indices: new Uint32Array(indices), ranges, triangles, bounds };
}

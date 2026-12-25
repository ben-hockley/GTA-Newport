/** What `tools/districts/build.ts` works out for a district, and how it is kept in `near.bin`, `far.bin` and `landmarks.bin`. */
import type { LampOptions } from '../../engine/lamps.ts';
import type { Rgb } from '../buildings/colour.ts';
import type { Part } from '../landmarks/shapes.ts';
import type { Area } from '../streaming/grid.ts';
import type { Packed } from './pack.ts';
import type { Paving } from './types.ts';
import type { Block, Finish } from './works.ts';

/** Whole numbers in the files stand for this many metres. The ground is welded, so its corners lie on a wider grid. */
export const UNIT = { ground: 1e-3, works: 1e-4, far: 1e-2, model: 1e-3 } as const;
/** Normals: this stands for 1. */
export const ONE = 32767;
/** Numbers in a block of `blocks`: its middle, half its size and its turn. */
export const BLOCK_SIZE = 10;

/** Triangles of the ground in one chunk, so that each chunk can be made solid by itself. */
export interface Tile {
  chunk: number;
  start: number;
  count: number;
}

export interface NearMeta {
  ground: { paving: Paving; corners: number; triangles: number; tiles: Tile[] }[];
  works: { finish: Finish; corners: number; triangles: number }[];
  lamps: LampOptions[];
}

export interface FarMeta {
  /** Round everything in `near.bin`. */
  area: Area;
  /** Everything that the district is made of, so that its materials can be made ready before play. */
  pavings: Paving[];
  finishes: Finish[];
  /** One after the other in the lists. The first is everything in flat colours. */
  parts: { /** For what keeps its own material. */ finish?: Finish; corners: number; triangles: number }[];
}

export interface LandmarksMeta {
  /** Round all of them, in world metres. */
  area: Area;
  models: { model: string; /** Of all levels. */ slots: string[]; parts: { slot: string; corners: number; indices: number }[] }[];
}

export interface Shape {
  position: Float32Array;
  /** Four numbers for each corner, because graphics cards read them in fours. The last means nothing. */
  normal: Int16Array;
  uv: Float32Array;
  index: Uint32Array;
}

export interface Near {
  ground: ({ paving: Paving; tiles: Tile[] } & Shape)[];
  works: ({ finish: Finish } & Shape)[];
  blocks: Block[];
  lamps: LampOptions[];
}

const list = ({ lists }: Packed, name: string): Int32Array => lists[name] ?? new Int32Array();
const scaled = (values: Int32Array, unit: number): Float32Array => Float32Array.from(values, (value) => value * unit);

function fours(normals: Int32Array): Int16Array {
  const values = new Int16Array((normals.length / 3) * 4);
  for (let i = 0, k = 0; i < normals.length; i += 3, k += 4) {
    values[k] = normals[i] ?? 0;
    values[k + 1] = normals[i + 1] ?? 0;
    values[k + 2] = normals[i + 2] ?? 0;
  }
  return values;
}

export function readNear(file: Packed): Near {
  const { ground, works, lamps } = file.meta as NearMeta;
  const cut = (kind: 'ground' | 'works'): ((corners: number, triangles: number) => Shape) => {
    const [position, normal, uv, index] = (['position', 'normal', 'uv', 'index'] as const).map((name) => list(file, `${kind} ${name}`)) as [Int32Array, Int32Array, Int32Array, Int32Array];
    let [v, k] = [0, 0];
    return (corners, triangles) => {
      const own = scaled(position.subarray(v * 3, (v + corners) * 3), UNIT[kind]);
      const shape: Shape = {
        position: own,
        normal: fours(normal.subarray(v * 3, (v + corners) * 3)),
        // Paving follows the map.
        uv: kind === 'ground' ? Float32Array.from({ length: corners * 2 }, (_, i) => (i % 2 === 0 ? (own[(i / 2) * 3] ?? 0) : -(own[((i - 1) / 2) * 3 + 2] ?? 0))) : scaled(uv.subarray(v * 2, (v + corners) * 2), UNIT.works),
        index: Uint32Array.from(index.subarray(k, k + triangles * 3)),
      };
      v += corners;
      k += triangles * 3;
      return shape;
    };
  };
  const [nextGround, nextWorks] = [cut('ground'), cut('works')];
  const blocks = list(file, 'blocks');
  return {
    ground: ground.map(({ paving, corners, triangles, tiles }) => ({ paving, tiles, ...nextGround(corners, triangles) })),
    works: works.map(({ finish, corners, triangles }) => ({ finish, ...nextWorks(corners, triangles) })),
    blocks: Array.from({ length: blocks.length / BLOCK_SIZE }, (_, i): Block => {
      const [x = 0, y = 0, z = 0, hx = 0, hy = 0, hz = 0, a = 0, b = 0, c = 0, d = 0] = blocks.subarray(i * BLOCK_SIZE, (i + 1) * BLOCK_SIZE);
      const u = UNIT.works;
      // Unit length again after rounding.
      const size = Math.hypot(a, b, c, d);
      return { x: x * u, y: y * u, z: z * u, hx: hx * u, hy: hy * u, hz: hz * u, turn: [a / size, b / size, c / size, d / size] };
    }),
    lamps,
  };
}

export interface FarPart {
  finish: Finish | undefined;
  position: Float32Array;
  normal: Int16Array;
  /** Linear. Only without a finish. */
  colour: Float32Array | undefined;
  index: Uint32Array;
}

/** A light copy of ground and structures: flat colours and no detail. Only glass and lights keep their materials. */
export interface Far {
  meta: FarMeta;
  parts: FarPart[];
}

export function readFar(file: Packed): Far {
  const meta = file.meta as FarMeta;
  const [position, normal, colour, index] = (['position', 'normal', 'colour', 'index'] as const).map((name) => list(file, name)) as [Int32Array, Int32Array, Int32Array, Int32Array];
  let [v, k] = [0, 0];
  const parts = meta.parts.map(({ finish, corners, triangles }): FarPart => {
    const own = {
      finish,
      position: scaled(position.subarray(v * 3, (v + corners) * 3), UNIT.far),
      normal: fours(normal.subarray(v * 3, (v + corners) * 3)),
      colour: finish === undefined ? scaled(colour, 1 / ONE) : undefined,
      index: Uint32Array.from(index.subarray(k, k + triangles * 3)),
    };
    v += corners;
    k += triangles * 3;
    return own;
  });
  return { meta, parts };
}

export const storedColour = (colour: Rgb): number[] => colour.map((value) => Math.round(value * ONE));

/** The simplest level of each model, by name. */
export function readLandmarks(file: Packed): Map<string, Part[]> {
  const [position, normal, uv, index] = (['position', 'normal', 'uv', 'index'] as const).map((name) => list(file, name)) as [Int32Array, Int32Array, Int32Array, Int32Array];
  let [v, k] = [0, 0];
  return new Map((file.meta as LandmarksMeta).models.map(({ model, parts }) => [model, parts.map(({ slot, corners, indices }): Part => {
    const part: Part = {
      slot,
      position: scaled(position.subarray(v * 3, (v + corners) * 3), UNIT.model),
      normal: scaled(normal.subarray(v * 3, (v + corners) * 3), 1 / ONE),
      uv: scaled(uv.subarray(v * 2, (v + corners) * 2), UNIT.model),
      index: Uint32Array.from(index.subarray(k, k + indices)),
    };
    v += corners;
    k += indices;
    return part;
  })]));
}

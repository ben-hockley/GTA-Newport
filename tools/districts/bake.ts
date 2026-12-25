/** Turns what stands in a district into the numbers of its `.bin` files. The game reads them with `src/world/districts/built.ts`. */
import { MeshoptSimplifier } from 'meshoptimizer';
import type { LampOptions } from '../../src/engine/lamps.ts';
import type { MaterialName } from '../../src/engine/materials.ts';
import { LIBRARY } from '../../src/render/materials/library.ts';
import { hex } from '../../src/world/buildings/colour.ts';
import { type FarMeta, type LandmarksMeta, type NearMeta, ONE, storedColour, type Tile, UNIT } from '../../src/world/districts/built.ts';
import type { Ground, Piece } from '../../src/world/districts/ground.ts';
import { pack } from '../../src/world/districts/pack.ts';
import type { Paving } from '../../src/world/districts/types.ts';
import type { Batch, Finish, Works } from '../../src/world/districts/works.ts';
import { limits } from '../../src/world/landmarks/gather.ts';
import { type LandmarkPlace, toWorld } from '../../src/world/landmarks/places.ts';
import type { Model } from '../../src/world/landmarks/read.ts';
import { type Area, chunkIndex } from '../../src/world/streaming/grid.ts';

const whole = (value: number, unit: number): number => Math.round(value / unit);

/** Corners that are used by several triangles, written once. */
class Corners {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly index: number[] = [];
  readonly #known = new Map<string, number>();

  get count(): number {
    return this.position.length / 3;
  }

  /** The number of a corner. */
  add(position: readonly number[], normal: readonly number[], uv: readonly number[]): number {
    const key = [...position, ...normal, ...uv].join();
    const known = this.#known.get(key);
    if (known !== undefined) return known;
    const made = this.count;
    this.#known.set(key, made);
    this.position.push(...position);
    this.normal.push(...normal);
    this.uv.push(...uv);
    return made;
  }
}

/** Neighbouring triangles after each other, which makes files smaller and drawing faster. */
const lists = (groups: readonly Corners[], name: 'position' | 'normal' | 'uv' | 'index'): number[] => groups.flatMap((group) => group[name]);

/** A paving's triangles, chunk by chunk. */
function groundOf(ground: Ground, pieces: readonly Piece[]): { paving: Paving; corners: Corners; tiles: Tile[] }[] {
  const byPaving = new Map<Paving, Map<number, number[]>>();
  for (const { paving, triangles } of pieces) {
    const chunks = byPaving.get(paving) ?? new Map<number, number[]>();
    byPaving.set(paving, chunks);
    for (let i = 0; i < triangles.length; i += 9) {
      const middle = (axis: 0 | 2): number => ((triangles[i + axis] ?? 0) + (triangles[i + axis + 3] ?? 0) + (triangles[i + axis + 6] ?? 0)) / 3;
      const chunk = chunkIndex(middle(0), middle(2));
      const own = chunks.get(chunk) ?? [];
      chunks.set(chunk, own);
      for (let k = i; k < i + 9; k++) own.push(triangles[k] ?? 0);
    }
  }
  return [...byPaving].map(([paving, chunks]) => {
    const corners = new Corners();
    const tiles = [...chunks].map(([chunk, values]): Tile => {
      const start = corners.index.length;
      for (let i = 0; i < values.length; i += 9) {
        const triangle = [0, 3, 6].map((k): number => {
          const at = [0, 1, 2].map((axis) => whole(values[i + k + axis] ?? 0, UNIT.ground));
          const [x, z] = [(at[0] ?? 0) * UNIT.ground, (at[2] ?? 0) * UNIT.ground];
          // Normals of ground are close to upright, and shared by corners in the same place.
          const [dx, dz] = [ground.sheetAt(x + 1, z) - ground.sheetAt(x - 1, z), ground.sheetAt(x, z + 1) - ground.sheetAt(x, z - 1)];
          const size = Math.hypot(dx, 2, dz);
          return corners.add(at, [-dx / size, 2 / size, -dz / size].map((value) => Math.round(value * ONE)), []);
        });
        // Slivers that rounding has closed.
        if (new Set(triangle).size === 3) corners.index.push(...triangle);
      }
      return { chunk, start, count: corners.index.length - start };
    });
    return { paving, corners, tiles };
  });
}

function cornersOf({ position, normal, uv }: Batch): Corners {
  const corners = new Corners();
  for (let i = 0; i < position.length / 3; i++) {
    corners.index.push(corners.add(
      position.slice(i * 3, i * 3 + 3).map((value) => whole(value, UNIT.works)),
      normal.slice(i * 3, i * 3 + 3).map((value) => Math.round(value * ONE)),
      uv.slice(i * 2, i * 2 + 2).map((value) => whole(value, UNIT.works)),
    ));
  }
  return corners;
}

export interface Standing {
  ground: Ground;
  pieces: readonly Piece[];
  works: Works;
  lamps: readonly LampOptions[];
}

export function bakeNear({ ground, pieces, works, lamps }: Standing): Uint8Array {
  const grounds = groundOf(ground, pieces);
  const built = [...works.batches].map(([finish, batch]) => ({ finish, corners: cornersOf(batch) }));
  const meta: NearMeta = {
    ground: grounds.map(({ paving, corners, tiles }) => ({ paving, corners: corners.count, triangles: corners.index.length / 3, tiles })),
    works: built.map(({ finish, corners }) => ({ finish, corners: corners.count, triangles: corners.index.length / 3 })),
    lamps: lamps.map((lamp) => ({ ...lamp, position: lamp.position.map((value) => Number(value.toFixed(3))) as [number, number, number], ...(lamp.direction ? { direction: lamp.direction.map((value) => Number(value.toFixed(4))) as [number, number, number] } : {}) })),
  };
  const of = (kind: readonly { corners: Corners }[]): Corners[] => kind.map(({ corners }) => corners);
  return pack(meta, {
    'ground position': { values: lists(of(grounds), 'position'), size: 3 },
    'ground normal': { values: lists(of(grounds), 'normal'), size: 3 },
    'ground index': { values: lists(of(grounds), 'index'), size: 1 },
    'works position': { values: lists(of(built), 'position'), size: 3 },
    'works normal': { values: lists(of(built), 'normal'), size: 3 },
    'works uv': { values: lists(of(built), 'uv'), size: 2 },
    'works index': { values: lists(of(built), 'index'), size: 1 },
    blocks: { values: works.blocks.flatMap(({ x, y, z, hx, hy, hz, turn }) => [...[x, y, z, hx, hy, hz].map((value) => whole(value, UNIT.works)), ...turn.map((value) => Math.round(value * ONE))]), size: 10 },
  });
}

// --- From far away ----------------------------------------------------------------------------------------

/** How far, in metres, the ground may move when it is simplified, and how much higher it then lies. The terrain is simpler there too. */
const FLATTER = 0.12;
const HIGHER = 0.06;
/** Between two layers of paving. Close by it is a few millimetres, which far away would flicker. */
const APART = 0.08;
/** Blocks with less than this many square metres on their largest side cannot be seen from there. */
const SMALLEST = 6;
/** Corners of a block in `Works`: two triangles on each of six sides. */
const BLOCK_CORNERS = 36;
/** At night these can be seen from further away than anything else, and flat colours cannot stand in for them. */
const OWN: readonly Finish[] = ['clear-glass', 'light-tube', 'lit-sign'];

const colourOf = (finish: Finish): number[] => {
  const [name, own] = finish.split(' ');
  return storedColour(hex(own ?? LIBRARY[name as MaterialName].albedo));
};

export async function bakeFar({ pieces, works }: Pick<Standing, 'pieces' | 'works'>, area: Area): Promise<Uint8Array> {
  await MeshoptSimplifier.ready;
  const [position, normal, colour, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  const add = (at: readonly number[], facing: readonly number[], paint: readonly number[]): number => {
    position.push(...at.map((value) => whole(value, UNIT.far)));
    normal.push(...facing.map((value) => Math.round(value * ONE)));
    colour.push(...paint);
    return position.length / 3 - 1;
  };
  pieces.forEach(({ paving, triangles }, layer) => {
    const corners = new Corners();
    for (let i = 0; i < triangles.length; i += 3) corners.index.push(corners.add(triangles.slice(i, i + 3).map((value) => whole(value, UNIT.ground)), [], []));
    if (corners.index.length === 0) return;
    const points = Float32Array.from(corners.position, (value) => value * UNIT.ground);
    const [simple] = MeshoptSimplifier.simplify(Uint32Array.from(corners.index), points, 3, 0, FLATTER, ['ErrorAbsolute']);
    const known = new Map<number, number>();
    const [paint, rise] = [colourOf(paving), HIGHER + (paving === 'asphalt-worn' ? 0 : APART * (1 + (layer % 3)))];
    for (const corner of simple) {
      const made = known.get(corner) ?? add([points[corner * 3] ?? 0, (points[corner * 3 + 1] ?? 0) + rise, points[corner * 3 + 2] ?? 0], [0, 1, 0], paint);
      known.set(corner, made);
      index.push(made);
    }
  });
  for (const [finish, batch] of works.batches) {
    if (OWN.includes(finish)) continue;
    const paint = colourOf(finish);
    for (let first = 0; first < batch.position.length / 3; first += BLOCK_CORNERS) {
      // Two corners apart lie across from each other on a side, in both of its triangles.
      const corner = (i: number): number[] => batch.position.slice((first + i) * 3, (first + i) * 3 + 3);
      let largest = 0;
      for (let side = 0; side < BLOCK_CORNERS; side += 6) {
        const [a, b, c] = [corner(side), corner(side + 1), corner(side + 2)];
        const length = (p: number[], q: number[]): number => Math.hypot(...p.map((value, i) => value - (q[i] ?? 0)));
        largest = Math.max(largest, length(a, b) * length(b, c));
      }
      if (largest < SMALLEST) continue;
      const known = new Map<string, number>();
      for (let i = 0; i < BLOCK_CORNERS; i++) {
        const [at, facing] = [corner(i), batch.normal.slice((first + i) * 3, (first + i) * 3 + 3)];
        // Nobody looks at undersides from there.
        if ((facing[1] ?? 0) < -0.9) continue;
        const key = [...at, ...facing].join();
        const made = known.get(key) ?? add(at, facing, paint);
        known.set(key, made);
        index.push(made);
      }
    }
  }
  const flat = { corners: position.length / 3, triangles: index.length / 3 };
  const own = OWN.flatMap((finish) => {
    const batch = works.batches.get(finish);
    if (!batch) return [];
    const corners = new Corners();
    for (let i = 0; i < batch.position.length; i += 3) {
      corners.index.push(corners.add(batch.position.slice(i, i + 3).map((value) => whole(value, UNIT.far)), batch.normal.slice(i, i + 3).map((value) => Math.round(value * ONE)), []));
    }
    position.push(...corners.position);
    normal.push(...corners.normal);
    index.push(...corners.index);
    return [{ finish, corners: corners.count, triangles: corners.index.length / 3 }];
  });
  const meta: FarMeta = { area, pavings: [...new Set(pieces.map(({ paving }) => paving))], finishes: [...works.batches.keys()], parts: [flat, ...own] };
  return pack(meta, { position: { values: position, size: 3 }, normal: { values: normal, size: 3 }, colour: { values: colour, size: 3 }, index: { values: index, size: 1 } });
}

export function bakeLandmarks(places: readonly LandmarkPlace[], models: ReadonlyMap<string, Model>): Uint8Array {
  const area: Area = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
  for (const place of places) {
    const [low, high] = limits(toWorld({ position: Float32Array.from(models.get(place.model)?.solid.points ?? []) }, place).position);
    area.minX = Math.min(area.minX, Math.floor(low[0]));
    area.minZ = Math.min(area.minZ, Math.floor(low[2]));
    area.maxX = Math.max(area.maxX, Math.ceil(high[0]));
    area.maxZ = Math.max(area.maxZ, Math.ceil(high[2]));
  }
  const last = [...models].map(([model, { levels }]) => ({ model, slots: [...new Set(levels.flat().map(({ slot }) => slot))], parts: levels.at(-1) ?? [] }));
  const parts = last.flatMap((own) => own.parts);
  const meta: LandmarksMeta = { area, models: last.map(({ model, slots, parts: own }) => ({ model, slots, parts: own.map(({ slot, position, index }) => ({ slot, corners: position.length / 3, indices: index.length })) })) };
  const values = (name: 'position' | 'normal' | 'uv', scale: number): number[] => parts.flatMap((part) => {
    // A part without normals still needs its place in the list.
    const from = name === 'normal' && part.normal.length === 0 ? new Float32Array(part.position.length) : part[name];
    return Array.from(from, (value) => Math.round(value * scale));
  });
  return pack(meta, {
    position: { values: values('position', 1 / UNIT.model), size: 3 },
    normal: { values: values('normal', ONE), size: 3 },
    uv: { values: values('uv', 1 / UNIT.model), size: 2 },
    index: { values: parts.flatMap(({ index }) => Array.from(index)), size: 1 },
  });
}

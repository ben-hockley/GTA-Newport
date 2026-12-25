/**
 * Puts the models of many places together, so that each material takes one draw call. Plain arrays, because a
 * worker does it: see `workshop.ts`.
 */
import type { Range } from './chosen.ts';
import { type LandmarkPlace, toWorld } from './places.ts';
import { readModel, type Solid } from './read.ts';
import { type Batch, batches, joined, lanterns, type Part, shadowOf, type Shape } from './shapes.ts';
import type { Drawn } from './slots.ts';

export type Point = [x: number, y: number, z: number];

/** Where a landmark is, and what the pieces of its levels are called. */
export interface Standing {
  names: string[];
  /** Corners of the box round it. */
  low: Point;
  high: Point;
}

export interface Gathered {
  /** One for each material. */
  sets: { key: string; look: Drawn; batch: Batch; ranges: Map<string, Range> }[];
  shadow?: { shape: Shape; ranges: Map<string, Range> };
  standing: Standing[];
}

/** One landmark: its levels, most detailed first. */
export interface Built {
  place: Pick<LandmarkPlace, 'model' | 'at' | 'faces'>;
  levels: readonly (readonly Part[])[];
}

const folderOf = (model: string): string => model.split('/')[0] ?? '';

/** From far away only the last level is there, and no shadow. */
export function gather(built: readonly Built[], far = false): Gathered {
  const sets = new Map<string, { look: Drawn; names: string[]; members: Batch[] }>();
  const shadows: { name: string; shape: Shape }[] = [];
  const standing = built.map(({ place, levels }, i): Standing => {
    const names = levels.map((_, level) => `${String(i)} ${String(level)}`);
    const boxes: Shape[] = [];
    levels.forEach((parts, at) => {
      const level = far ? 2 : at;
      const name = names[at] ?? '';
      for (const [key, { look, batch }] of batches(parts, level, folderOf(place.model))) {
        const set = sets.get(key) ?? { look, names: [], members: [] };
        sets.set(key, set);
        set.names.push(name);
        set.members.push(toWorld(batch, place));
      }
      // The nearest level would cost far more than its shadow shows.
      if (level === 0) return;
      const shape = toWorld(shadowOf(parts), place);
      boxes.push(shape);
      if (!far) shadows.push({ name, shape });
    });
    const [low, high] = limits(boxes[0]?.position ?? new Float32Array());
    return { names, low, high };
  });
  const gathered: Gathered = {
    sets: [...sets].map(([key, { look, names, members }]) => {
      const { batch, starts } = joined(members);
      return { key, look, batch, ranges: rangesOf(names, members, starts) };
    }),
    standing,
  };
  if (shadows.length > 0) {
    const shapes = shadows.map(({ shape }) => shape);
    const { batch, starts } = joined(shapes);
    gathered.shadow = { shape: batch, ranges: rangesOf(shadows.map(({ name }) => name), shapes, starts) };
  }
  return gathered;
}

function rangesOf(names: readonly string[], members: readonly Shape[], starts: readonly number[]): Map<string, Range> {
  return new Map(names.map((name, i) => [name, { start: starts[i] ?? 0, count: members[i]?.index.length ?? 0 }]));
}

export function limits(position: Float32Array): [low: Point, high: Point] {
  const [low, high]: [Point, Point] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < position.length; i++) {
    const [axis, value] = [(i % 3) as 0 | 1 | 2, position[i] ?? 0];
    low[axis] = Math.min(low[axis], value);
    high[axis] = Math.max(high[axis], value);
  }
  return [low, high];
}

/** What a worker is asked for: the landmarks of one district. */
export interface Order {
  places: readonly LandmarkPlace[];
  /** Of the model of each place. */
  urls: readonly string[];
}

export interface District {
  gathered: Gathered;
  /** For each place, in its model's own metres. */
  solids: Solid[];
  lanterns: Point[][];
}

export async function gatherDistrict({ places, urls }: Order): Promise<District> {
  const models = new Map(await Promise.all([...new Set(urls)].map(async (url) => [url, await readModel(url)] as const)));
  const own = urls.map((url) => {
    const model = models.get(url);
    if (!model) throw new Error(`There is no model at ${url}`);
    return model;
  });
  return {
    gathered: gather(places.map((place, i) => ({ place, levels: own[i]?.levels ?? [] }))),
    // Copies, because the same numbers cannot be handed over twice.
    solids: own.map(({ solid: { points, index } }) => ({ points: points.slice(), index: index.slice() })),
    lanterns: own.map(({ levels: [first = [] ] }, i) => (places[i]?.lamp ? lanterns(first) : [])),
  };
}

export function buffersOf({ gathered: { sets, shadow }, solids }: District): ArrayBuffer[] {
  const lists = [...sets.map(({ batch }) => batch), ...(shadow ? [shadow.shape] : []), ...solids];
  return [...new Set(lists.flatMap((list) => Object.values(list as object).filter((value) => ArrayBuffer.isView(value)).map(({ buffer }) => buffer as ArrayBuffer)))];
}

/** Turns the parts of a landmark's model into what the materials need. Plain arrays, so that it can be tested. */
import { baseColour } from '../buildings/looks.ts';
import { ROOM_KINDS, SEEDS } from '../buildings/builder.ts';
import { TINT_RANGE } from '../buildings/merge.ts';
import { LIGHT_GROUPS } from '../buildings/plot.ts';
import { type Drawn, drawn, keyOf } from './slots.ts';

/** Everything in one slot of one level, in the model's own metres. */
export interface Part {
  slot: string;
  position: Float32Array;
  normal: Float32Array;
  /** Metres, upwards. */
  uv: Float32Array;
  index: Uint32Array;
}

/** Corners and triangles. */
export interface Shape {
  position: Float32Array;
  normal?: Float32Array;
  index: Uint32Array;
}

export interface Batch extends Shape {
  normal: Float32Array;
  uv: Float32Array;
  /** Square root of the colour, as the buildings' materials expect it, and how much one sees through it. */
  tint: Uint8Array;
  grime: Float32Array;
  /** For windows: see `createGlass`. */
  room?: Float32Array;
  pane?: Float32Array;
  /** For what glows, by day and by night. */
  glow?: Float32Array;
}

const byte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);

/** Groups the corners that share a triangle. Gives each corner the number of its group. */
export function groups(index: Uint32Array, count: number): Uint32Array {
  const parent = Uint32Array.from({ length: count }, (_, i) => i);
  const root = (i: number): number => {
    let at = i;
    while (parent[at] !== at) {
      parent[at] = parent[parent[at] ?? 0] ?? 0;
      at = parent[at] ?? 0;
    }
    return at;
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = root(index[i] ?? 0);
    parent[root(index[i + 1] ?? 0)] = a;
    parent[root(index[i + 2] ?? 0)] = a;
  }
  return parent.map((_, i) => root(i));
}

/** The room behind each pane, and the pane's place in its wall. */
function rooms({ position, uv, index }: Part, kind: Extract<Drawn, { kind: 'window' }>['name']): { room: Float32Array; pane: Float32Array } {
  const count = uv.length / 2;
  const group = groups(index, count);
  const limits = new Map<number, [x0: number, y0: number, x1: number, y1: number, first: number]>();
  for (let i = 0; i < count; i++) {
    const [x, y] = [uv[i * 2] ?? 0, uv[i * 2 + 1] ?? 0];
    const own = limits.get(group[i] ?? 0) ?? [x, y, x, y, i];
    limits.set(group[i] ?? 0, [Math.min(own[0], x), Math.min(own[1], y), Math.max(own[2], x), Math.max(own[3], y), own[4]]);
  }
  const [room, pane] = [new Float32Array(count * 4), new Float32Array(count * 4)];
  for (let i = 0; i < count; i++) {
    const [x0, y0, x1, y1, first] = limits.get(group[i] ?? 0) ?? [0, 0, 1, 1, 0];
    const [px = 0, py = 0, pz = 0] = position.subarray(first * 3, first * 3 + 3);
    const noise = Math.abs(Math.sin(Math.round(px * 10) * 12.99 + Math.round(py * 10) * 78.23 + Math.round(pz * 10) * 37.7) * 43758.5);
    const pick = noise % 1;
    const share = (Math.floor(((noise * 7.3) % 1) * SEEDS) + 0.5) / SEEDS;
    const look = kind === 'home' ? (['curtains', 'nets', 'curtains', 'blind', 'drawn'] as const)[Math.floor(pick * 5)] ?? 'nets' : kind;
    room.set([x1 + x0, Math.max(y1 + 0.3, 2.7), kind === 'shop' ? 6 : 4.5, ROOM_KINDS.indexOf(look) + share], i * 4);
    pane.set([x0, y0, x1 - x0, y1 - y0 + LIGHT_GROUPS.indexOf(kind === 'store' ? 'office' : kind) * 100], i * 4);
  }
  return { room, pane };
}

/** Joins the parts of one level that share a material. */
export function batches(parts: readonly Part[], level: number, folder = ''): Map<string, { look: Drawn; batch: Batch }> {
  const sets = new Map<string, { look: Drawn; members: { part: Part; look: Drawn }[] }>();
  for (const part of parts) {
    const look = drawn(part.slot, level, folder);
    const set = sets.get(keyOf(look)) ?? { look, members: [] };
    sets.set(keyOf(look), set);
    set.members.push({ part, look });
  }
  const result = new Map<string, { look: Drawn; batch: Batch }>();
  for (const [key, { look, members }] of sets) {
    const vertices = members.reduce((sum, { part }) => sum + part.position.length / 3, 0);
    const batch: Batch = {
      position: new Float32Array(vertices * 3),
      normal: new Float32Array(vertices * 3),
      uv: new Float32Array(vertices * 2),
      index: new Uint32Array(members.reduce((sum, { part }) => sum + part.index.length, 0)),
      tint: new Uint8Array(vertices * 4),
      grime: new Float32Array(vertices),
      ...(look.kind === 'window' ? { room: new Float32Array(vertices * 4), pane: new Float32Array(vertices * 4) } : {}),
      ...(look.kind === 'pane' || look.kind === 'glow' ? { glow: new Float32Array(vertices * 2) } : {}),
    };
    let [v, k] = [0, 0];
    for (const { part, look: own } of members) {
      const count = part.position.length / 3;
      batch.position.set(part.position, v * 3);
      batch.normal.set(part.normal, v * 3);
      batch.uv.set(part.uv, v * 2);
      part.index.forEach((corner, i) => { batch.index[k + i] = corner + v; });
      const base = own.kind === 'building' ? baseColour(own.name) : ([1, 1, 1] as const);
      const alpha = 'alpha' in own ? own.alpha : 1;
      const colour = own.colour.map((value, i) => byte(Math.sqrt(value / (base[i] ?? 1) / TINT_RANGE)));
      for (let i = v; i < v + count; i++) batch.tint.set([...colour, byte(alpha)], i * 4);
      if ('glow' in own) for (let i = v; i < v + count; i++) batch.glow?.set(own.glow, i * 2);
      if (own.kind === 'window') {
        const { room, pane } = rooms(part, own.name);
        batch.room?.set(room, v * 4);
        batch.pane?.set(pane, v * 4);
      }
      v += count;
      k += part.index.length;
    }
    result.set(key, { look, batch });
  }
  return result;
}

/** Lays shapes of one kind end to end. `starts` says where the triangles of each begin. */
export function joined<T extends Shape>(shapes: readonly T[]): { batch: T; starts: number[] } {
  const [first] = shapes;
  if (!first) throw new Error('There is nothing to join');
  const names = (Object.keys(first) as (keyof T)[]).filter((name) => name !== 'index');
  const batch = { index: new Uint32Array(shapes.reduce((sum, { index }) => sum + index.length, 0)) } as T;
  for (const name of names) {
    const lists = shapes.map((shape) => shape[name] as Float32Array | Uint8Array);
    const size = lists.reduce((sum, list) => sum + list.length, 0);
    const whole = lists[0] instanceof Uint8Array ? new Uint8Array(size) : new Float32Array(size);
    let at = 0;
    for (const list of lists) {
      whole.set(list, at);
      at += list.length;
    }
    batch[name] = whole as T[keyof T];
  }
  const starts: number[] = [];
  let [v, k] = [0, 0];
  for (const { position, index } of shapes) {
    starts.push(k);
    for (const corner of index) batch.index[k++] = corner + v;
    v += position.length / 3;
  }
  return { batch, starts };
}

/** One mesh without materials that throws the shadow of everything one cannot see through. */
export function shadowOf(parts: readonly Part[]): { position: Float32Array; index: Uint32Array } {
  const solid = parts.filter(({ slot }) => drawn(slot, 0).kind !== 'pane' && !slot.startsWith('light-'));
  const position = new Float32Array(solid.reduce((sum, part) => sum + part.position.length, 0));
  const index = new Uint32Array(solid.reduce((sum, part) => sum + part.index.length, 0));
  let [v, k] = [0, 0];
  for (const part of solid) {
    position.set(part.position, v * 3);
    part.index.forEach((corner, i) => { index[k + i] = corner + v; });
    v += part.position.length / 3;
    k += part.index.length;
  }
  return { position, index };
}

/** The middle of every lantern and tube, found from its glass. What is less than 0.8 m apart belongs together. */
export function lanterns(parts: readonly Part[]): [x: number, y: number, z: number][] {
  const found: { sum: [number, number, number]; count: number }[] = [];
  for (const { slot, position } of parts) {
    if (!slot.startsWith('light-lantern') && !slot.startsWith('light-tube')) continue;
    for (let i = 0; i < position.length; i += 3) {
      const [x = 0, y = 0, z = 0] = position.subarray(i, i + 3);
      const near = found.find(({ sum, count }) => Math.hypot(sum[0] / count - x, sum[1] / count - y, sum[2] / count - z) < 0.8);
      if (near) {
        near.sum = [near.sum[0] + x, near.sum[1] + y, near.sum[2] + z];
        near.count++;
      } else found.push({ sum: [x, y, z], count: 1 });
    }
  }
  return found.map(({ sum: [x, y, z], count }) => [x / count, y / count, z / count]);
}

import type { Batch } from '../buildings/builder.ts';

/**
 * Leaves out the separate pieces of a building that are too thin to see from far away: garden walls,
 * railings, posts and gutters. A piece is thin if two of its three sides are shorter than `least` metres.
 */
export function withoutThin(batch: Batch, least: number): Batch {
  const { position, index } = batch;
  const count = position.length / 3;
  // Corners in the same place belong to the same piece, and so do those of a triangle.
  const parent = Array.from({ length: count }, (_, i) => i);
  const root = (i: number): number => {
    let at = i;
    for (let up = parent[at] ?? at; up !== at; up = parent[at] ?? at) {
      parent[at] = parent[up] ?? up;
      at = up;
    }
    return at;
  };
  const places = new Map<string, number>();
  const corner = (i: number): readonly [number, number, number] => [position[i * 3] ?? 0, position[i * 3 + 1] ?? 0, position[i * 3 + 2] ?? 0];
  for (let i = 0; i < count; i++) {
    const place = corner(i).map((value) => Math.round(value * 100)).join();
    const same = places.get(place);
    if (same === undefined) places.set(place, i);
    else parent[root(i)] = root(same);
  }
  for (let t = 0; t < index.length; t += 3) {
    const first = root(index[t] ?? 0);
    parent[root(index[t + 1] ?? 0)] = first;
    parent[root(index[t + 2] ?? 0)] = first;
  }

  const low = new Map<number, number[]>();
  const high = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const own = root(i);
    const at = corner(i);
    low.set(own, at.map((value, axis) => Math.min(value, low.get(own)?.[axis] ?? Infinity)));
    high.set(own, at.map((value, axis) => Math.max(value, high.get(own)?.[axis] ?? -Infinity)));
  }
  const thin = new Set<number>();
  for (const [own, from] of low) {
    const sides = from.map((value, axis) => (high.get(own)?.[axis] ?? value) - value).sort((a, b) => b - a);
    if ((sides[1] ?? 0) < least) thin.add(own);
  }
  if (thin.size === 0) return batch;

  const kept: Batch = { position: [], normal: [], uv: [], tint: [], grime: [], room: [], pane: [], index: [] };
  const moved = new Map<number, number>();
  const copy = (name: Exclude<keyof Batch, 'index'>, size: number, i: number): void => {
    for (let k = 0; k < size && batch[name].length > 0; k++) kept[name].push(batch[name][i * size + k] ?? 0);
  };
  for (const i of index) {
    if (thin.has(root(i))) continue;
    let at = moved.get(i);
    if (at === undefined) {
      at = moved.size;
      moved.set(i, at);
      copy('position', 3, i);
      copy('normal', 3, i);
      copy('uv', 2, i);
      copy('tint', 3, i);
      copy('grime', 1, i);
      copy('room', 4, i);
      copy('pane', 4, i);
    }
    kept.index.push(at);
  }
  return kept;
}

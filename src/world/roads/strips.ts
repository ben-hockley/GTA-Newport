/** Cross-sections along a road, and shapes swept along them. */
import type { Way } from './layout.ts';
import type { Spot } from './line.ts';
import type { Layer, MeshBuilder, Vertex } from './mesh.ts';

/** Longest piece of road between two cross-sections. */
const STATION = 16;
/** How far the road may be from its own line between two cross-sections, sideways and up. */
const SLACK = { aside: 0.02, up: 0.012 };

/** Where cross-sections go: at every bend in the line or its height, and wherever a kerb changes. */
export function stations(way: Way): number[] {
  const { line, start, end, drops, arms } = way;
  const breaks = [start, end];
  const drop = (from: number, to: number): void => {
    breaks.push(from - 0.7, from, to, to + 0.7);
  };
  for (const { from, to } of drops) drop(from, to);
  for (const arm of arms) {
    if (!arm.crossing) continue;
    const [a, b] = [arm.along(arm.crossing.from), arm.along(arm.crossing.to)];
    drop(Math.min(a, b), Math.max(a, b));
  }
  const sorted = breaks.filter((s) => s >= start && s <= end).sort((a, b) => a - b);
  const result: number[] = [];
  for (const s of sorted) {
    const last = result.at(-1);
    if (last === undefined) {
      result.push(s);
      continue;
    }
    if (s - last < 0.05) continue;
    fit(line, last, s, result);
  }
  // Both ends have to stay exact, or the road would not meet the junction.
  if (result.length > 1) result[result.length - 1] = end;
  return result;
}

/** Adds cross-sections up to `to`, close enough together that straight lines between them fit the road. */
function fit(line: Way['line'], from: number, to: number, result: number[]): void {
  const [a, b] = [line.at(from), line.at(to)];
  const length = to - from;
  let split = length > STATION || line.supportAt(from + 0.01) !== line.supportAt(to - 0.01);
  for (const t of [0.17, 0.33, 0.5, 0.67, 0.83]) {
    if (split) break;
    const spot = line.at(from + length * t);
    const mix = (p: number, q: number): number => p + (q - p) * t;
    split =
      Math.abs(spot.y - mix(a.y, b.y)) > SLACK.up ||
      Math.hypot(spot.x - mix(a.x, b.x), spot.z - mix(a.z, b.z)) > SLACK.aside ||
      // Tight bends need more, because the kerbs are further out than the line.
      spot.tx * a.tx + spot.tz * a.tz < 0.9985;
  }
  if (split && length > 1.6) {
    fit(line, from, from + length / 2, result);
    fit(line, from + length / 2, to, result);
  } else {
    result.push(to);
  }
}

type Outline = readonly (readonly [left: number, up: number])[];

/** Sweeps an outline along a road. Points of the outline are metres left and up, clockwise as seen looking along it. */
export function sweep(
  mesh: MeshBuilder,
  layer: Layer,
  way: Way,
  along: readonly number[],
  outline: Outline,
  options: { closed?: boolean; caps?: boolean; grime?: number } = {},
): void {
  sweepAt(mesh, layer, along.map((s) => ({ ...way.line.at(s), s })), outline, options);
}

/** Sweeps an outline through a row of places. `s` is the distance along, for the texture. */
export function sweepAt(
  mesh: MeshBuilder,
  layer: Layer,
  spots: readonly (Spot & { s: number })[],
  outline: Outline,
  options: { closed?: boolean; caps?: boolean; grime?: number } = {},
): void {
  const { closed = true, caps = false, grime = 0.2 } = options;
  const count = closed ? outline.length : outline.length - 1;
  const place = ({ x, y, z, tx, tz }: Spot, [left, up]: readonly [number, number]): Vertex => [x + tz * left, y + up, z - tx * left];
  let v = 0;
  for (let i = 0; i < count; i++) {
    const [p, q] = [outline[i], outline[(i + 1) % outline.length]];
    if (!p || !q) continue;
    const size = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let before: [number, number] | undefined;
    for (const spot of spots) {
      const pair: [number, number] = [
        mesh.vertex(layer, place(spot, p), spot.s, v, grime),
        mesh.vertex(layer, place(spot, q), spot.s, v + size, grime),
      ];
      if (before) {
        mesh.triangle(layer, before[0], before[1], pair[0]);
        mesh.triangle(layer, pair[0], before[1], pair[1]);
      }
      before = pair;
    }
    v += size;
  }
  if (!caps) return;
  const [first, last] = [spots[0], spots.at(-1)];
  if (!first || !last) return;
  for (const [spot, forwards] of [[first, false], [last, true]] as const) {
    const ring = outline.map((p) => mesh.vertex(layer, place(spot, p), p[0], p[1], grime));
    for (let i = 1; i < ring.length - 1; i++) {
      const [a = 0, b = 0, c = 0] = [ring[0], ring[i], ring[i + 1]];
      if (forwards) mesh.triangle(layer, a, c, b);
      else mesh.triangle(layer, a, b, c);
    }
  }
}

/**
 * Tunnels. The terrain has a trench where each one runs, because its ground cannot have a hole in it.
 * This adds the lining, a roof of earth that joins the hill on both sides, and a wall at each end.
 */
import { stations, sweep } from './strips.ts';
import { clamp, ease, type Way } from './layout.ts';
import type { MeshBuilder, Vertex } from './mesh.ts';

const HEIGHT = 5.6;
/** From the kerb to the wall. */
const MARGIN = 1.2;
/** How far each way from the middle the roof of earth reaches, beyond the banks of the trench. */
const ROOF = 26;
/** Least depth of earth over the lining. */
const EARTH = 1;
/** From the end of the road's tunnel to the wall. */
const SET_BACK = 6;
const PARAPET = 0.9;

export function buildTunnel(mesh: MeshBuilder, way: Way, ground: (x: number, z: number) => number): void {
  const { line, half } = way;
  const [from, to] = [SET_BACK, line.length - SET_BACK];
  const wide = half + MARGIN;
  const arch: [left: number, up: number][] = [[-wide, -0.4], [-wide, HEIGHT * 0.72], [-wide * 0.72, HEIGHT], [wide * 0.72, HEIGHT], [wide, HEIGHT * 0.72], [wide, -0.4]];
  const along = [from, ...stations(way).filter((s) => s > from + 0.5 && s < to - 0.5), to];
  mesh.begin(`${way.road.id}/tunnel`);
  sweep(mesh, 'concrete-cast', way, along, arch, { closed: false, grime: 0.7 });
  // Between the kerb and the wall.
  for (const side of [1, -1] as const) {
    const ledge: [number, number][] = [[side * half, 0.15], [side * wide, 0.15]];
    sweep(mesh, 'concrete-ground', way, along, side === 1 ? ledge.toReversed() : ledge, { closed: false });
  }

  // One bore for each direction.
  const pier = (way.road.centralReserve ?? 0) / 2 - 0.4;
  if (pier > 0) {
    sweep(mesh, 'concrete-cast', way, [from - 0.5, ...along.slice(1, -1), to + 0.5], [[pier, -0.4], [pier, HEIGHT + 0.1], [-pier, HEIGHT + 0.1], [-pier, -0.4]].reverse() as [number, number][], { caps: true, grime: 0.7 });
  }

  const place = (s: number, left: number, y: number): Vertex => {
    const { x, z, tx, tz } = line.at(s);
    return [x + tz * left, y, z - tx * left];
  };
  const hill = (s: number, left: number): number => {
    const [x, , z] = place(s, left, 0);
    return ground(x, z);
  };
  /** Height of the roof of earth. */
  const roof = (s: number, left: number): number => {
    const share = clamp((left / ROOF + 1) / 2, 0, 1);
    const across = hill(s, -ROOF) * (1 - share) + hill(s, ROOF) * share;
    const least = line.at(s).y + HEIGHT + EARTH - 0.55 * Math.max(0, Math.abs(left) - half);
    const over = Math.max(across, least);
    // Meets the ground at its edges, and goes just under it.
    const inside = ease(clamp((ROOF - Math.abs(left)) / 7, 0, 1));
    return Math.max(over * inside + (hill(s, left) - 0.25) * (1 - inside), Math.abs(left) > ROOF - 1 ? -Infinity : hill(s, left) + 0.05);
  };
  const columns = [-ROOF, -ROOF + 1.5, -21, -18, -wide, -9, -4.5, 0, 4.5, 9, wide, 18, 21, ROOF - 1.5, ROOF];
  const steps = Math.ceil((to - from) / 4);
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / steps;
    return columns.map((left) => mesh.vertex('grass-rough', place(s, left, roof(s, left))));
  });
  rows.forEach((row, i) => {
    const next = rows[i + 1];
    if (!next) return;
    for (let k = 0; k < row.length - 1; k++) {
      const [a = 0, b = 0, c = 0, d = 0] = [row[k], row[k + 1], next[k], next[k + 1]];
      mesh.up('grass-rough', a, c, b);
      mesh.up('grass-rough', b, c, d);
    }
  });

  // The wall at each end stands on both sides of the opening and holds the earth back.
  const opening = (left: number): number => {
    const away = Math.abs(left);
    return HEIGHT * (away <= wide * 0.72 ? 1 : 1 - (0.28 * (away - wide * 0.72)) / (wide * 0.28));
  };
  const lefts = [-ROOF, -21, -18, -wide, -wide * 0.72, 0, wide * 0.72, wide, 18, 21, ROOF];
  for (const [s, outwards] of [[from, -1], [to, 1]] as const) {
    const y = line.at(s).y;
    const top = (left: number): number => roof(s, left) + PARAPET;
    // A wall faces right of its direction, which is towards the traffic on the way in.
    const run = outwards === 1 ? lefts : lefts.toReversed();
    const face = (at: number, points: readonly number[], low: (left: number) => number, high: (left: number) => number): void => {
      mesh.wall('concrete-cast', points.map((left) => place(at, left, low(left))), points.map((left) => place(at, left, high(left))), 0.6);
    };
    const front = s + outwards * 0.5;
    for (const part of [run.filter((left) => left <= -wide), run.filter((left) => left >= wide)]) face(front, part, () => y - 1.5, top);
    face(front, run.filter((left) => Math.abs(left) <= wide), (left) => y + opening(left), top);
    // The back shows above the grass, and the top between them.
    face(s, run.toReversed(), (left) => roof(s, left) - 0.5, top);
    const [near, far] = [front, s].map((at) => run.map((left) => mesh.vertex('concrete-cast', place(at, left, top(left)), left, at)));
    for (let k = 0; k < run.length - 1; k++) {
      const [a = 0, b = 0, c = 0, d = 0] = [near?.[k], near?.[k + 1], far?.[k], far?.[k + 1]];
      mesh.up('concrete-cast', a, b, c);
      mesh.up('concrete-cast', b, d, c);
    }
    // The thickness of the wall inside the opening.
    sweep(mesh, 'concrete-cast', way, outwards === 1 ? [s, front] : [front, s], arch, { closed: false, grime: 0.7 });
  }
}

/** Works out the woods and the hedges of a district from its plan. */
import { hash, seeded } from '../../src/world/props/random.ts';
import type { Planting, Point } from '../../src/world/districts/types.ts';
import { contains } from '../map/geometry.ts';

export interface Plant {
  prop: string;
  x: number;
  z: number;
  /** Degrees clockwise from north. */
  turn: number;
  scale?: number;
}

/** Length of one piece of hedge. */
const PIECE = 2;
const cut = (value: number, digits = 2): number => Number(value.toFixed(digits));

function wood({ id, corners, spacing, plants }: Planting['woods'][number]): Plant[] {
  const random = seeded(hash(id));
  const outline = corners.map(([x, z]): [number, number] => [x, z]);
  const total = plants.reduce((sum, [, share]) => sum + share, 0);
  const [xs, zs] = [corners.map(([x]) => x), corners.map(([, z]) => z)];
  const found: Plant[] = [];
  for (let z = Math.min(...zs); z < Math.max(...zs); z += spacing) {
    for (let x = Math.min(...xs); x < Math.max(...xs); x += spacing) {
      // Always the same count of numbers for a tree, so that a moved corner leaves the others alone.
      const [dx, dz, pick, turn, size] = [random(), random(), random(), random(), random()];
      const at: [number, number] = [x + dx * spacing, z + dz * spacing];
      if (!contains(outline, at)) continue;
      let rest = pick * total;
      const prop = plants.find(([, share]) => (rest -= share) < 0)?.[0] ?? plants[0]?.[0] ?? '';
      found.push({ prop, x: cut(at[0]), z: cut(at[1]), turn: Math.round(turn * 360), scale: cut(0.8 + size * 0.45) });
    }
  }
  return found;
}

/** A line at one side of another, to the right for positive distances. */
function beside(line: readonly Point[], out: number): Point[] {
  return line.map(([x, z], i): Point => {
    const [ax, az] = line[Math.max(0, i - 1)] ?? [x, z];
    const [bx, bz] = line[Math.min(line.length - 1, i + 1)] ?? [x, z];
    const length = Math.hypot(bx - ax, bz - az) || 1;
    return [x - ((bz - az) / length) * out, z + ((bx - ax) / length) * out];
  });
}

function hedge({ id, plant, line, road, trees }: Planting['hedges'][number], roadLine: (id: string) => readonly Point[]): Plant[] {
  const random = seeded(hash(id));
  let way = line ?? [];
  let [from, to] = [0, Infinity];
  if (road) {
    way = beside(roadLine(road.id), road.out);
    from = road.from ?? 0;
    to = road.to ?? Infinity;
  }
  const found: Plant[] = [];
  let next = from + PIECE / 2;
  let passed = 0;
  let count = 0;
  for (let i = 1; i < way.length; i++) {
    const [[ax, az], [bx, bz]] = [way[i - 1] ?? [0, 0], way[i] ?? [0, 0]];
    const length = Math.hypot(bx - ax, bz - az);
    for (; next <= passed + length && next + PIECE / 2 <= to; next += PIECE) {
      const t = (next - passed) / length;
      const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
      const along = (Math.atan2(bz - az, bx - ax) * 180) / Math.PI;
      // Hedges in the country are never quite straight, or all of one height.
      found.push({ prop: plant, x: cut(x), z: cut(z), turn: Math.round(along + (random() < 0.5 ? 180 : 0) + random() * 4 - 2), scale: cut(1.02 + random() * 0.16) });
      count++;
      if (trees && count % Math.round(trees.every / PIECE) === 0) found.push({ prop: trees.prop, x: cut(x + random() - 0.5), z: cut(z + random() - 0.5), turn: Math.round(random() * 360), scale: cut(0.75 + random() * 0.4) });
    }
    passed += length;
  }
  return found;
}

/** Everything that the plan plants, in order. What stands in the way of it is up to the caller. */
export function grow({ woods = [], hedges = [], open = [] }: Partial<Planting>, roadLine: (id: string) => readonly Point[]): Plant[] {
  const outlines = open.map((corners) => corners.map(([x, z]): [number, number] => [x, z]));
  return [...hedges.flatMap((one) => hedge(one, roadLine)), ...woods.flatMap(wood)].filter(({ x, z }) => !outlines.some((outline) => contains(outline, [x, z])));
}

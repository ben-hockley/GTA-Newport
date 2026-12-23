/** Cuts and fills the natural ground so that roads, buildings and the river fit it. */
import { HIGH_WATER, type Cover, type GridShape } from '../../src/world/terrain/format.ts';
import { HeightField } from '../../src/world/terrain/heights.ts';
import { borderPoints, bounds, contains, segments } from '../map/geometry.ts';
import type { MapData, Point } from '../map/types.ts';
import { blur, clamp, fill, mix, smoothstep } from './grid.ts';
import { fractal } from './noise.ts';
import type { Profile } from './profiles.ts';
import { fitRoads } from './roads.ts';
import { bankFinder, bedAt, type Quay } from './river.ts';

/** Level ground for a landmark. Its height follows from the hill it stands on. */
export interface Pad {
  id: string;
  x: number;
  z: number;
  radius: number;
}

/** The lowest dry land. */
export const LAND_FLOOR = HIGH_WATER + 1;

const REACH = 100;
/** How deep plots beside a road are, and how much they may slope. */
const PLOT_DEPTH = 22;
const PLOT_SLOPE = 0.07;
const BANK_SLOPE = 0.55;
const TUNNEL_COVER = 10;
const PORTAL_LENGTH = 14;
const SLUMP_ROUNDS = 60;

/** How far the ground may be above or below a road, by distance from its edge. */
function allowance(distance: number, plots: boolean): number {
  if (!plots) return distance * BANK_SLOPE;
  return Math.min(distance, PLOT_DEPTH) * PLOT_SLOPE + Math.max(0, distance - PLOT_DEPTH) * BANK_SLOPE;
}

/** Everything that wants the ground at a certain height, gathered sample by sample. */
class Demands {
  readonly #shape: GridShape;
  /** Weighted heights where the ground must match exactly. */
  readonly #exact: Float32Array;
  readonly #weight: Float32Array;
  readonly #low: Float32Array;
  readonly #lowAt: Float32Array;
  readonly #high: Float32Array;
  readonly #highAt: Float32Array;
  /** The nearest piece of the line being added. */
  readonly #distance: Float32Array;
  readonly #height: Float32Array;

  constructor(shape: GridShape) {
    this.#shape = shape;
    const count = shape.columns * shape.rows;
    this.#exact = new Float32Array(count);
    this.#weight = new Float32Array(count);
    this.#low = new Float32Array(count).fill(-Infinity);
    this.#lowAt = new Float32Array(count);
    this.#high = new Float32Array(count).fill(Infinity);
    this.#highAt = new Float32Array(count);
    this.#distance = new Float32Array(count).fill(Infinity);
    this.#height = new Float32Array(count);
  }

  /** `pieces` are straight and joined up: a road, a railway, or a point for a pad. */
  add(pieces: readonly { a: Point; b: Point; from: number; to: number }[], halfWidth: number, plots: boolean): void {
    const { minX, minZ, step, columns, rows } = this.#shape;
    const near: number[] = [];
    for (const { a, b, from, to } of pieces) {
      const reach = halfWidth + REACH;
      const firstColumn = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - reach - minX) / step));
      const lastColumn = Math.min(columns - 1, Math.floor((Math.max(a[0], b[0]) + reach - minX) / step));
      const firstRow = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - reach - minZ) / step));
      const lastRow = Math.min(rows - 1, Math.floor((Math.max(a[1], b[1]) + reach - minZ) / step));
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const squared = dx * dx + dz * dz || 1;
      for (let row = firstRow; row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
          const x = minX + column * step - a[0];
          const z = minZ + row * step - a[1];
          const t = clamp((x * dx + z * dz) / squared, 0, 1);
          const distance = Math.hypot(x - t * dx, z - t * dz);
          if (distance > reach) continue;
          const i = row * columns + column;
          const known = this.#distance[i] ?? 0;
          if (distance >= known) continue;
          if (known === Infinity) near.push(i);
          this.#distance[i] = distance;
          this.#height[i] = mix(from, to, t);
        }
      }
    }
    for (const i of near) {
      const distance = this.#distance[i] ?? 0;
      const height = this.#height[i] ?? 0;
      this.#distance[i] = Infinity;
      if (distance <= halfWidth) {
        const weight = 1 / (distance + 0.3) ** 4;
        this.#exact[i] = (this.#exact[i] ?? 0) + weight * height;
        this.#weight[i] = (this.#weight[i] ?? 0) + weight;
        continue;
      }
      const away = distance - halfWidth;
      const slack = allowance(away, plots);
      if (height - slack > (this.#low[i] ?? 0)) {
        this.#low[i] = height - slack;
        this.#lowAt[i] = away;
      }
      if (height + slack < (this.#high[i] ?? 0)) {
        this.#high[i] = height + slack;
        this.#highAt[i] = away;
      }
    }
  }

  /** The height nearest to `natural` that meets the demands. The closest demand wins a conflict. */
  settle(i: number, natural: number): number {
    const weight = this.#weight[i] ?? 0;
    if (weight > 0) return (this.#exact[i] ?? 0) / weight;
    const low = this.#low[i] ?? -Infinity;
    const high = this.#high[i] ?? Infinity;
    if (low <= high) return clamp(natural, low, high);
    const toLow = 1 / (this.#lowAt[i] ?? 1) ** 3;
    const toHigh = 1 / (this.#highAt[i] ?? 1) ** 3;
    return (low * toLow + high * toHigh) / (toLow + toHigh);
  }

  /** Whether a road or a pad fixes this sample's height. */
  fixed(i: number): boolean {
    return (this.#weight[i] ?? 0) > 0;
  }

  /** 1 on roads and pads, falling to 0 over `fade` metres. */
  touched(i: number, fade: number): number {
    if ((this.#weight[i] ?? 0) > 0) return 1;
    const away = Math.min(
      Number.isFinite(this.#low[i]) ? (this.#lowAt[i] ?? fade) : fade,
      Number.isFinite(this.#high[i]) ? (this.#highAt[i] ?? fade) : fade,
    );
    return 1 - smoothstep(0, fade, away);
  }
}

/**
 * Lets steep ground slump until it can be drawn on this grid. Without it, cliffs between two
 * demands come out as rows of ribs.
 */
function slump(heights: Float32Array, { columns, rows, step }: GridShape, fixed: (i: number) => boolean): void {
  const slope = (i: number): number =>
    Math.hypot(
      (heights[i + 1] ?? 0) - (heights[i - 1] ?? 0),
      (heights[i + columns] ?? 0) - (heights[i - columns] ?? 0),
    ) / (2 * step);
  for (let round = 0; round < SLUMP_ROUNDS; round++) {
    for (let row = 1; row < rows - 1; row++) {
      for (let i = row * columns + 1; i < (row + 1) * columns - 1; i++) {
        const share = smoothstep(0.6, 1, slope(i));
        if (share === 0 || fixed(i)) continue;
        const around =
          (heights[i + 1] ?? 0) + (heights[i - 1] ?? 0) + (heights[i + columns] ?? 0) + (heights[i - columns] ?? 0);
        heights[i] = mix(heights[i] ?? 0, around / 4, share);
      }
    }
  }
}

/** How built up each district is, from open country at 0 to paved over at 1. */
const URBAN: Readonly<Record<string, number>> = {
  centre: 1,
  riverfront: 0.85,
  stowhill: 0.55,
  pill: 0.8,
  docks: 1,
  maindee: 0.6,
  ring: 0.1,
  spytty: 0.5,
  steelworks: 0.85,
  caerleon: 0.05,
  celtic: 0,
  tredegar: 0.2,
};

export interface ShapeInput {
  shape: GridShape;
  natural: Float32Array;
  map: MapData;
  profiles: readonly Profile[];
  pads: readonly Pad[];
  quays: readonly Quay[];
}

export function shapeGround({ shape, natural, map, profiles, pads, quays }: ShapeInput): {
  heights: Float32Array;
  cover: Cover;
  /** Not zero under a road. */
  roads: Uint8Array;
} {
  const demands = new Demands(shape);
  const { columns } = shape;
  const at = (x: number, z: number): number =>
    natural[Math.round((z - shape.minZ) / shape.step) * columns + Math.round((x - shape.minX) / shape.step)] ?? 0;
  const motorway = new Set(map.roads.roads.filter((road) => road.class === 'motorway').map(({ id }) => id));

  const tunnels: { a: Point; b: Point; from: number; to: number; halfWidth: number }[] = [];
  for (const { id, kind, samples, halfWidth } of profiles) {
    let run: { a: Point; b: Point; from: number; to: number }[] = [];
    const flush = (): void => {
      if (run.length > 0) demands.add(run, halfWidth, kind === 'road' && !motorway.has(id));
      run = [];
    };
    samples.forEach((sample, i) => {
      const next = samples[i + 1];
      if (!next) return;
      const piece = { a: [sample.x, sample.z], b: [next.x, next.z], from: sample.y, to: next.y } as const;
      if (sample.support === 'tunnel' && next.support !== 'bridge') tunnels.push({ ...piece, halfWidth });
      else if (sample.support === 'ground' && next.support === 'ground') run.push(piece);
      else flush();
    });
    flush();
  }
  for (const { x, z, radius } of pads) {
    let height = Math.max(at(x, z), LAND_FLOOR);
    // A pad may not stand on a cliff above the road beside it, or in a pit below.
    for (const { samples, halfWidth } of profiles) {
      for (const sample of samples) {
        const gap = Math.hypot(sample.x - x, sample.z - z) - radius - halfWidth;
        if (sample.support !== 'ground' || gap > PLOT_DEPTH) continue;
        const slack = allowance(Math.max(gap, 0), false) * 0.5 + 0.2;
        height = clamp(height, sample.y - slack, sample.y + slack);
      }
    }
    demands.add([{ a: [x, z], b: [x, z], from: height, to: height }], radius, true);
  }

  const findBank = bankFinder(map.river);
  const hills = fill(shape, (x, z, i) => {
    let height = Math.max(natural[i] ?? 0, LAND_FLOOR);
    for (const { a, b, from, to, halfWidth } of tunnels) {
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz);
      if (t < -2 || t > 3) continue;
      const u = clamp(t, 0, 1);
      const away = Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz);
      height = Math.max(height, mix(from, to, u) + TUNNEL_COVER - 0.5 * Math.max(0, away - halfWidth));
    }
    return height;
  });
  // Portals: the hill starts a little way in, so that the road meets a headwall and not a wedge.
  const portals = tunnels.flatMap(({ a, b }, i) => {
    const before = tunnels[i - 1];
    const after = tunnels[i + 1];
    const starts = before?.b[0] !== a[0] || before.b[1] !== a[1];
    const ends = after?.a[0] !== b[0] || after.a[1] !== b[1];
    return [...(starts ? [a] : []), ...(ends ? [b] : [])];
  });

  const depths = new Float32Array(natural.length);
  const heights = fill(shape, (x, z, i) => {
    let height = hills[i] ?? 0;
    for (const [px, pz] of portals) {
      const away = Math.hypot(x - px, z - pz);
      if (away < PORTAL_LENGTH) height = Math.min(height, natural[i] ?? 0);
    }
    height = demands.settle(i, height);
    const place = findBank(x, z);
    depths[i] = place.inside;
    if (place.inside < -60) return height;
    for (const quay of quays) {
      if (quay.bank !== place.bank || z < quay.fromZ - 8 || z > quay.toZ + 8 || place.inside > 4) continue;
      // A level quayside, out of the way of the road behind it.
      const share = (1 - smoothstep(8, 26, -place.inside)) * (1 - demands.touched(i, 12));
      const ends = smoothstep(quay.fromZ - 8, quay.fromZ, z) * (1 - smoothstep(quay.toZ, quay.toZ + 8, z));
      height = mix(height, quay.top, Math.max(share, place.inside > -4 ? 1 : 0) * ends);
    }
    return place.inside > -3 ? Math.min(height, bedAt(place, quays)) : height;
  });

  // Where roads of different slopes meet, the blend can miss the junction by a few centimetres.
  const ground = new HeightField(shape, heights);
  for (const node of map.roads.nodes) {
    const sample = profiles
      .flatMap(({ samples }) => [samples[0], samples.at(-1)])
      .find((end) => end?.x === node.x && end.z === node.z);
    if (!sample) continue;
    const off = sample.y - ground.heightAt(node.x, node.z);
    const column = Math.round((node.x - shape.minX) / shape.step);
    const row = Math.round((node.z - shape.minZ) / shape.step);
    for (let j = row - 7; j <= row + 7; j++) {
      for (let i = column - 7; i <= column + 7; i++) {
        const away = Math.hypot(shape.minX + i * shape.step - node.x, shape.minZ + j * shape.step - node.z);
        const at = j * columns + i;
        heights[at] = (heights[at] ?? 0) + off * (1 - smoothstep(3, 14, away));
      }
    }
  }
  const railways = new Demands(shape);
  for (const { kind, samples, halfWidth } of profiles) {
    if (kind !== 'rail') continue;
    samples.forEach((sample, i) => {
      const next = samples[i + 1];
      if (next && sample.support === 'ground' && next.support === 'ground') {
        railways.add([{ a: [sample.x, sample.z], b: [next.x, next.z], from: sample.y, to: next.y }], halfWidth, false);
      }
    });
  }
  const roads = fitRoads(heights, shape, map, profiles, (i) => railways.fixed(i) || (depths[i] ?? 0) > -3);
  slump(heights, shape, (i) => roads[i] !== 0 || demands.fixed(i) || (depths[i] ?? 0) > -6);

  const borders = map.districts.districts.map((district) => ({
    urban: URBAN[district.id] ?? 0,
    border: borderPoints(district.border, map),
  }));
  // Borders are blurred afterwards, so a coarse grid is enough.
  const coarse = { ...shape, step: 8, columns: Math.ceil(columns / 4), rows: Math.ceil(shape.rows / 4) };
  const flat = fill(coarse, (x, z) => {
    const inside: Point = [
      clamp(x, bounds.minX + 1, bounds.maxX - 1),
      clamp(z, bounds.minZ + 1, bounds.maxZ - 1),
    ];
    return borders.find(({ border }) => contains(border, inside))?.urban ?? 0;
  });
  const urban = new HeightField(coarse, blur(flat, coarse, 14));
  const cover: Cover = { mud: new Uint8Array(heights.length), urban: new Uint8Array(heights.length) };
  fill(shape, (x, z, i) => {
    const height = heights[i] ?? 0;
    const inside = depths[i] ?? 0;
    const ragged = 0.5 * fractal(x / 11, z / 11, 21);
    const mud = smoothstep(-1, 2, inside) * (1 - smoothstep(HIGH_WATER + 0.1, HIGH_WATER + 0.7, height + ragged));
    const patchy = clamp(urban.heightAt(x, z) + 0.7 * fractal(x / 40, z / 40, 22, 5), 0, 1);
    cover.mud[i] = Math.round(mud * 255);
    cover.urban[i] = Math.round(smoothstep(0.1, 1, patchy) * (1 - mud) * 255);
    return 0;
  });
  return { heights, cover, roads };
}

/** Points of the quay's edge, north to south, for the wall the game builds along it. */
export function quayEdge(map: MapData, quay: Quay): Point[] {
  const findBank = bankFinder(map.river);
  const direction = quay.bank === 'west' ? -1 : 1;
  const centre = segments(map.river.centreline.map(({ x, z }): Point => [x, z]));
  const points: Point[] = [];
  for (let z = quay.fromZ - 2; z <= quay.toZ + 2; z += 4) {
    const segment = centre.find(([a, b]) => z >= a[1] && z <= b[1]);
    if (!segment) continue;
    const [a, b] = segment;
    const middle = mix(a[0], b[0], (z - a[1]) / (b[1] - a[1]));
    let low = 0;
    let high = 200;
    for (let i = 0; i < 30; i++) {
      const half = (low + high) / 2;
      if (findBank(middle + direction * half, z).inside > 0) low = half;
      else high = half;
    }
    points.push([middle + direction * low, z]);
  }
  return points;
}

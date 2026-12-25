/** Works out every building of a district from `plan.json` and the streets. */
import { roadPoints } from '../../../tools/map/geometry.ts';
import type { Roads } from '../../../tools/map/types.ts';
import { solidsOf } from '../buildings/collision.ts';
import { placementOf } from '../buildings/merge.ts';
import { generateBuilding } from '../buildings/generate.ts';
import type { Plot } from '../buildings/plot.ts';
import { mix } from '../buildings/random.ts';
import { buildingRow } from '../buildings/row.ts';
import { doorsOf, type Door } from './doors.ts';
import { frontage } from './frontage.ts';
import type { Ground } from './ground.ts';
import type { Plan, Point, Single } from './types.ts';

export interface Placed {
  /** Id of its row or of the building in `plan.json`. */
  id: string;
  plot: Plot;
  doors: Door[];
}

/** An upright box on the ground plan: its corners in order, and how high it reaches. */
export interface Footprint {
  corners: Point[];
  top: number;
}

/** Back walls and yards may cut into each other by this much without showing. */
const OVERLAP = 0.12;
const SHALLOWEST = 5.5;

export function footprints(plot: Plot): Footprint[] {
  const { right, out, origin } = placementOf(plot);
  return solidsOf(plot).flatMap((solid): Footprint[] => {
    if (solid.shape !== 'box') return [];
    const { min, max } = solid;
    const corner = (x: number, z: number): Point => [origin[0] + right[0] * x + out[0] * z, origin[2] + right[1] * x + out[1] * z];
    return [{ corners: [corner(min[0], max[2]), corner(max[0], max[2]), corner(max[0], min[2]), corner(min[0], min[2])], top: origin[1] + max[1] }];
  });
}

/** Whether the upright boxes around two shapes meet. Quick, and no shapes that overlap fail it. */
function close(a: readonly Point[], b: readonly Point[]): boolean {
  for (const axis of [0, 1] as const) {
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const point of a) [a0, a1] = [Math.min(a0, point[axis]), Math.max(a1, point[axis])];
    for (const point of b) [b0, b1] = [Math.min(b0, point[axis]), Math.max(b1, point[axis])];
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}

/** How far two convex shapes reach into each other. 0 or less if they do not. */
export function overlap(a: readonly Point[], b: readonly Point[]): number {
  let least = Infinity;
  for (const shape of [a, b]) {
    shape.forEach(([x, z], i) => {
      const [nx, nz] = shape[(i + 1) % shape.length] ?? [x, z];
      const size = Math.hypot(nx - x, nz - z);
      if (size < 1e-6) return;
      const [ax, az] = [(nz - z) / size, -(nx - x) / size];
      const along = (points: readonly Point[]): [number, number] => {
        const values = points.map(([px, pz]) => px * ax + pz * az);
        return [Math.min(...values), Math.max(...values)];
      };
      const [[a0, a1], [b0, b1]] = [along(a), along(b)];
      least = Math.min(least, Math.min(a1, b1) - Math.max(a0, b0));
    });
  }
  return least;
}

export class Layout {
  readonly placed: Placed[] = [];
  /** Buildings that found no room, for whoever edits the plan. */
  readonly dropped: string[] = [];
  /** Buildings placed by hand that stand on a street or in each other. */
  readonly clashes: string[] = [];
  readonly #taken: { id: string; shape: Footprint }[] = [];
  readonly #ground: Ground;
  readonly #onRoad: (x: number, z: number) => boolean;

  constructor(plan: Plan, roads: Roads, ground: Ground, onRoad: (x: number, z: number) => boolean, keepClear: readonly { id: string; corners: readonly Point[] }[] = []) {
    this.#ground = ground;
    this.#onRoad = onRoad;
    for (const { id, corners } of [...plan.reserved, ...keepClear]) this.#taken.push({ id, shape: { corners: [...corners], top: 0 } });
    for (const single of plan.singles) this.#single(single);
    const names = new Set<string>();
    for (const row of plan.rows) {
      const road = roads.roads.find(({ id }) => id === row.road);
      const line = road && roadPoints(road, roads);
      if (!line) throw new Error(`plan.json: ${row.id} is on ${row.road}, which is no road`);
      const pavement = row.side === 'left' ? road.pavement.left : road.pavement.right;
      const fronts = frontage({ line, side: row.side, offset: road.width / 2 + pavement + (row.setback ?? 0), from: row.from, to: row.to, gaps: row.gaps ?? [] });
      fronts.forEach(({ from, to, start, end }, i) => {
        const share = ((start + end) / 2 - row.from) / (row.to - row.from);
        const plots = buildingRow({
          from,
          to,
          style: row.style,
          seed: mix(row.seed, i),
          wear: row.wear[0] + (row.wear[1] - row.wear[0]) * share,
          names,
          ground: (x, z) => ground.heightAt(x, z),
          ...(row.depth === undefined ? {} : { depth: row.depth }),
          ...(row.storeys === undefined ? {} : { storeys: row.storeys }),
        });
        for (const plot of plots) {
          for (let tries = 0; row.flat && tries < 60 && generateBuilding(plot, 3, new Map()).features.get('top') !== 'cornice'; tries++) plot.seed = mix(plot.seed, 31);
          this.#fit(row.id, plot);
        }
      });
    }
    for (const { id, ...terrace } of plan.terraces) {
      for (const plot of buildingRow({ ...terrace, names, ground: (x, z) => ground.heightAt(x, z) })) this.#fit(id, plot);
    }
  }

  #single({ id, x, z, faces, width, depth, seed, y, ...rest }: Single): void {
    const turn = (-faces * Math.PI) / 180;
    const plot: Plot = { x, y: y ?? this.#ground.heightAt(x, z), z, turn, width, depth, seed, ...rest };
    if (!this.#free(id, plot)) this.clashes.push(id);
    this.#add(id, plot, y !== undefined);
  }

  /** Makes a building shallower until it clears the street behind it and the buildings already there. */
  #fit(id: string, plot: Plot): void {
    // There is no room on a pavement for columns and steps.
    while (plot.style === 'civic-stone' && footprints(plot).length > 1) plot.seed = mix(plot.seed, 29);
    for (let tries = 0; tries < 14; tries++) {
      if (this.#free(id, plot)) {
        this.#add(id, plot);
        return;
      }
      if (plot.depth * 0.87 < SHALLOWEST) break;
      plot.depth *= 0.87;
    }
    this.dropped.push(`${id} ${plot.style} ${plot.x.toFixed(0)},${plot.z.toFixed(0)}`);
  }

  #free(id: string, plot: Plot): boolean {
    for (const { corners } of footprints(plot)) {
      if (this.#hitsRoad(corners)) return false;
      // The backs of a row that bends reach into each other, which nobody sees.
      if (this.#taken.some((other) => close(corners, other.shape.corners) && overlap(corners, other.shape.corners) > (other.id === id ? 3.5 : OVERLAP))) return false;
    }
    return true;
  }

  #hitsRoad(corners: readonly Point[]): boolean {
    return corners.some(([ax, az], i) => {
      const [bx, bz] = corners[(i + 1) % corners.length] ?? [ax, az];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az));
      // Walls stand right at the pavement, so its very edge does not count.
      const [cx, cz] = [corners.reduce((sum, [x]) => sum + x, 0) / corners.length, corners.reduce((sum, [, z]) => sum + z, 0) / corners.length];
      return Array.from({ length: steps + 1 }, (_, k) => k / Math.max(1, steps)).some((t) => {
        const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
        const size = Math.hypot(cx - x, cz - z) || 1;
        return this.#onRoad(x + ((cx - x) / size) * 0.15, z + ((cz - z) / size) * 0.15);
      });
    });
  }

  /** Puts the floor at the height of the street at its doors, and the foundations below the lowest ground. */
  #add(id: string, plot: Plot, level = false): void {
    let doors = doorsOf(plot);
    if (!level && doors.length > 0) {
      const heights = doors.map(({ x, z, outX, outZ }) => this.#ground.heightAt(x + outX * 0.3, z + outZ * 0.3));
      plot.y = Math.max(...heights) + 0.01;
      doors = doorsOf(plot);
    }
    const shapes = footprints(plot);
    const lowest = Math.min(...shapes.flatMap(({ corners }) => corners.map(([x, z]) => this.#ground.heightAt(x, z))));
    plot.drop = 0.6 + Math.max(0, plot.y - lowest);
    this.placed.push({ id, plot, doors });
    for (const shape of shapes) this.#taken.push({ id, shape });
  }
}

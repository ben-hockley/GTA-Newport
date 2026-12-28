/** Feet stand on what is solid, so stairs have to be solid where one sees them, and not a slope through the steps. */
import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readLandmark, type Triangles, trianglesOf } from './site.ts';

type Corners = readonly [ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number];

/** Heaps of scrap are climbed as slopes. */
const NOT_STAIRS = new Set(['docks/scrap']);
const CELL = 0.5;
const APART = 0.11;
/** Metres between what one sees and what is solid that nobody notices. */
const CLOSE = 0.03;

/** The triangles that face up by this much. */
function facing({ points, index }: Triangles, least: number, most: number): Corners[] {
  const found: Corners[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const corners = [0, 1, 2].flatMap((k) => points.slice((index[i + k] ?? 0) * 3, (index[i + k] ?? 0) * 3 + 3)) as unknown as Corners;
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = corners;
    const [nx, ny, nz] = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)];
    const size = Math.hypot(nx, ny, nz);
    if (size > 1e-9 && ny / size > least && ny / size < most) found.push(corners);
  }
  return found;
}

const between = ([ax, , az, bx, , bz, cx, , cz]: Corners): [x0: number, x1: number, z0: number, z1: number] => [Math.min(ax, bx, cx), Math.max(ax, bx, cx), Math.min(az, bz, cz), Math.max(az, bz, cz)];

/** Height of a triangle at a place, if it is there. */
function heightAt([ax, ay, az, bx, by, bz, cx, cy, cz]: Corners, x: number, z: number): number | undefined {
  const size = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(size) < 1e-9) return undefined;
  const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / size;
  const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / size;
  return u < 0 || v < 0 || u + v > 1 ? undefined : u * ay + v * by + (1 - u - v) * cy;
}

/** Slopes that people walk on where one sees level steps. */
function hiddenRamps(drawn: Triangles, solid: Triangles): string[] {
  const cells = new Map<string, Corners[]>();
  for (const flat of facing(drawn, 0.9999, 2)) {
    const [x0, x1, z0, z1] = between(flat).map((value) => Math.floor(value / CELL)) as [number, number, number, number];
    for (let i = x0; i <= x1; i++) {
      for (let k = z0; k <= z1; k++) {
        const key = `${String(i)},${String(k)}`;
        const cell = cells.get(key);
        if (cell) cell.push(flat);
        else cells.set(key, [flat]);
      }
    }
  }
  return facing(solid, 0.64, 0.96).flatMap((slope) => {
    const [x0, x1, z0, z1] = between(slope);
    const levels = new Set<number>();
    let [places, off] = [0, 0];
    for (let x = x0 + 0.02; x < x1; x += APART) {
      for (let z = z0 + 0.02; z < z1; z += APART) {
        const y = heightAt(slope, x, z);
        if (y === undefined) continue;
        places++;
        let seen = -Infinity;
        for (const flat of cells.get(`${String(Math.floor(x / CELL))},${String(Math.floor(z / CELL))}`) ?? []) {
          const height = heightAt(flat, x, z);
          if (height !== undefined && Math.abs(height - y) < 0.3) seen = Math.max(seen, height);
        }
        if (seen === -Infinity) continue;
        levels.add(Math.round(seen * 50));
        if (Math.abs(seen - y) > CLOSE) off++;
      }
    }
    // A few levels, and most of the slope away from them.
    return levels.size > 2 && levels.size < places / 6 && off > places / 2 ? [`${String(levels.size)} steps near ${x0.toFixed(1)}, ${z0.toFixed(1)}`] : [];
  });
}

test('every staircase is as solid as it looks', async () => {
  const found: string[] = [];
  for (const folder of readdirSync('assets/landmarks')) {
    for (const file of readdirSync(`assets/landmarks/${folder}`)) {
      const name = `${folder}/${file.replace('.glb', '')}`;
      if (!file.endsWith('.glb') || NOT_STAIRS.has(name)) continue;
      const { levels: [near], solid } = await readLandmark(name);
      if (near) found.push(...hiddenRamps(trianglesOf(near), solid).map((what) => `${name}: ${what}`));
    }
  }
  expect(found).toEqual([]);
}, 60_000);

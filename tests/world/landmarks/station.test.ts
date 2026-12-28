import { readFileSync } from 'node:fs';
import { Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { buildDistrict } from '../../../tools/districts/files.ts';
import { addLandmark, buildSite, placeOf, readLandmark, walkAll } from './site.ts';

type Point3 = [x: number, z: number, y: number];
interface Platforms {
  rail: number;
  platform: number;
  step: number;
  platforms: { id: string; from: number; to: number; edge: number; track: number }[];
  /** The railway's middle, with the height of the ballast. */
  line: Point3[];
}

const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));
const stops = read('data/districts/station/platforms.json') as Platforms;

/** Half of a carriage's width, the height above the ballast from which it needs room, and that of its wires. */
const [HALF, FLOOR, WIRES] = [1.4, 0.25, 5.6];

/** A place `s` metres along the line and `n` to the south of it. */
function along(s: number, n: number, up: number): Vector3 {
  const k = Math.min(stops.line.length - 2, Math.floor(s / stops.step));
  const [a, b] = [stops.line[k] as Point3, stops.line[k + 1] as Point3];
  const t = s / stops.step - k;
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dz);
  return new Vector3(a[0] + dx * t - (dz / long) * n, a[2] + (b[2] - a[2]) * t + up, a[1] + dz * t + (dx / long) * n);
}

describe('the line past the platforms', () => {
  const middle = stops.line.map(([x, z]) => [x, z] as const);

  test('is the one that the models were built along', () => {
    const { assets } = (read('assets/landmarks/station/manifest.json') as { assets: { id: string; source: { params?: { line?: Point3[] } } }[] });
    const built = assets.filter(({ source }) => source.params?.line);
    expect(built.map(({ id }) => id).sort()).toEqual(['station-footbridge', 'station-platforms-east', 'station-platforms-west']);
    for (const { source } of built) expect(source.params?.line).toEqual(stops.line);
  });

  test('follows the railway on the map, and its ballast', () => {
    const { lines } = (read('data/map/rail.json') as { lines: { id: string; points: [number, number][] }[] });
    const map = lines.find(({ id }) => id === 'main-line')?.points ?? [];
    const away = (x: number, z: number, points: readonly (readonly number[])[]): number => Math.min(...points.slice(1).map((to, i) => {
      const [ax = 0, az = 0] = points[i] ?? [];
      const [dx, dz] = [(to[0] ?? 0) - ax, (to[1] ?? 0) - az];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - ax - dx * t, z - az - dz * t);
    }));
    for (const [x, z] of middle) expect(away(x, z, map), `${String(x)}, ${String(z)}`).toBeLessThan(1.1);
    const profile = (read('data/terrain/profiles.json') as { lines: { id: string; samples: Point3[] }[] }).lines.find(({ id }) => id === 'main-line')?.samples ?? [];
    for (const [x, z, y] of stops.line) {
      const near = profile.reduce((best, at) => (Math.hypot(at[0] - x, at[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? at : best));
      expect(Math.abs(near[2] - y), `${String(x)}, ${String(z)}`).toBeLessThan(0.25);
    }
  });

  test('bends gently enough for long carriages', () => {
    for (let i = 5; i < middle.length - 5; i++) {
      const [[ax, az], [bx, bz], [cx, cz]] = [middle[i - 5], middle[i], middle[i + 5]] as [[number, number], [number, number], [number, number]];
      const turn = Math.abs(Math.atan2(cz - bz, cx - bx) - Math.atan2(bz - az, bx - ax));
      expect(20 / turn, `radius at ${String(bx)}, ${String(bz)}`).toBeGreaterThan(180);
    }
  });

  test('leaves room for a train at every platform', async () => {
    const problems: string[] = [];
    for (const [model, x, z] of [['station/platforms-west', -150, -100], ['station/platforms-east', -150, -100], ['station/footbridge', -150, -100], ['centre/station', -178, -65]] as const) {
      const { points, index } = (await readLandmark(model)).solid;
      // Every corner as metres along the line, to the south of it and above the ballast.
      const corners = Array.from({ length: points.length / 3 }, (_, i) => fromLine((points[i * 3] ?? 0) + x, points[i * 3 + 1] ?? 0, (points[i * 3 + 2] ?? 0) + z));
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => corners[index[i + k] ?? 0]) as [Vector3, Vector3, Vector3];
        const [low, high] = [Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z)];
        for (const { id, from, to, track } of stops.platforms) {
          if (low > track + HALF || high < track - HALF) continue;
          const count = Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.4);
          for (let u = 0; u <= count; u++) {
            for (let v = 0; u + v <= count; v++) {
              const at = a.clone().addScaledVector(b.clone().sub(a), u / count).addScaledVector(c.clone().sub(a), v / count);
              if (at.x > from - 20 && at.x < to + 20 && Math.abs(at.z - track) < HALF && at.y > FLOOR && at.y < WIRES) problems.push(`${model} at platform ${id}, ${at.x.toFixed(1)} m along and ${at.y.toFixed(1)} m up`);
            }
          }
        }
      }
    }
    expect(problems).toEqual([]);
  }, 30_000);

  test('passes close enough to step into a train', () => {
    for (const { id, edge, track } of stops.platforms) expect(Math.abs(edge - track), `platform ${id}`).toBeCloseTo(HALF + 0.1);
  });
});

/** Metres along the line, above its ballast and to the south of it. */
function fromLine(x: number, y: number, z: number): Vector3 {
  let [best, s] = [Infinity, 0];
  stops.line.slice(1).forEach(([bx, bz], i) => {
    const [ax, az] = stops.line[i] as Point3;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    const away = Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
    if (away < best) [best, s] = [away, (i + t) * stops.step];
  });
  const [here, south] = [along(s, 0, 0), along(s, 1, 0)];
  return new Vector3(s, y - here.y, (x - here.x) * (south.x - here.x) + (z - here.z) * (south.z - here.z));
}

describe('someone on foot', () => {
  const near = (reached: readonly Vector3[], [x, y, z]: readonly [number, number, number]): boolean => reached.some((at) => Math.hypot(at.x - x, at.y - y, at.z - z) < 1.5);

  test('gets from Queensway to every platform, over both bridges and to the street behind, and back again', async () => {
    const { physics } = await buildSite('station');
    // The terminals are in the centre's list.
    await addLandmark(physics, placeOf(await buildDistrict('centre'), 'centre/station'));
    physics.step();
    const { reached, stuck } = walkAll(physics, new Vector3(-178, 9, -47), [-236, -148, -72, -44]);
    const top = (s: number, n: number): [number, number, number] => along(s, n, stops.platform).toArray();
    for (const [name, at] of Object.entries({
      'the south hall': [-178, 7.6, -62],
      'the gallery': [-170.2, 17.8, -64.8],
      'the bridge between the terminals': [-178, 18.2, -91.5],
      'the north hall': [-182, 18.6, -125],
      'platform 1': top(120, 14),
      'its far end': top(182, 14.5),
      'platforms 2 and 3': top(140, -0.2),
      'platform 4': top(140, -9),
      'the ramps in front': [-147.5, 11.7, -66],
      'the footbridge': along(137.5, 2, 0).setY(16.95).toArray(),
      'its end in Devon Place': [-176.5, 15, -141],
      'the offices': [-103, 6.4, -80.5],
      'the underpass to the castle': [-71.5, 1.9, -98],
      'Mill Street': [-100, 4.9, -147.4],
    } satisfies Record<string, [number, number, number]>)) expect(near(reached, at), name).toBe(true);
    expect(stuck.map(({ x, y, z }) => `${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`)).toEqual([]);
  }, 180_000);

  test('gets from the station side of Queensway to High Street', async () => {
    const { physics } = await buildSite('centre');
    const { reached } = walkAll(physics, new Vector3(-100, 7, -42), [-108, -46, 10, 62]);
    expect(reached.some(({ x, z }) => Math.hypot(x + 62, z - 37) < 3)).toBe(true);
  }, 180_000);
});

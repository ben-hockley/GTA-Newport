import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { pick, readCameras, sampleRoute, type Route } from '../../tools/shot/cameras.ts';

const { cameras, routes } = readCameras(path.resolve(import.meta.dirname, '../..'));

describe('the named cameras', () => {
  const poses = [
    ...Object.entries(cameras),
    ...Object.entries(routes).flatMap(([name, route]) =>
      route.points.map((pose, i) => [`${name} ${String(i)}`, pose] as const),
    ),
  ];

  it.each(poses)('%s is inside the map and looks somewhere', (_, { position, target }) => {
    for (const [x, y, z] of [position, target]) {
      expect(x).toBeGreaterThanOrEqual(-1150);
      expect(x).toBeLessThanOrEqual(1350);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(z).toBeGreaterThanOrEqual(-800);
      expect(z).toBeLessThanOrEqual(1550);
    }
    expect(position).not.toEqual(target);
  });

  it('has the defaults of both tools', () => {
    expect(cameras).toHaveProperty('old-green');
    expect(routes).toHaveProperty('streets');
  });
});

describe('cameras of districts', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'cameras-'));
  afterAll(() => { rmSync(root, { recursive: true }); });
  const write = (file: string, cameras: object): void => {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), JSON.stringify({ cameras }));
  };
  const pose = { position: [0, 2, 0], target: [0, 2, 9] };

  it('are read with the others, and need names of their own', () => {
    write('data/cameras.json', { bridge: pose });
    write('data/districts/docks/cameras.json', { 'docks-gate': pose });
    expect(Object.keys(readCameras(root).cameras)).toEqual(['bridge', 'docks-gate']);
    write('data/districts/pill/cameras.json', { bridge: pose });
    expect(() => readCameras(root)).toThrow('data/districts/pill/cameras.json: another file has "bridge"');
  });
});

describe('pick', () => {
  it('lists the choices when a name is wrong', () => {
    expect(pick({ a: 1 }, 'camera', 'a')).toBe(1);
    expect(() => pick({ b: 1, a: 2 }, 'camera', 'toString')).toThrow('No camera "toString". Choose from: a, b');
  });
});

describe('sampleRoute', () => {
  const route: Route = {
    seconds: 3,
    points: [0, 10, 20, 30].map((x) => ({ position: [x, 2, 0], target: [x, 2, -x] })),
  };

  it('starts and ends at the ends, and passes through every point', () => {
    const poses = sampleRoute(route, 10);
    expect(poses).toHaveLength(31);
    expect(poses[0]?.position).toEqual([0, 2, 0]);
    expect(poses[10]?.position[0]).toBeCloseTo(10);
    expect(poses[20]?.target[2]).toBeCloseTo(-20);
    expect(poses[30]?.position[0]).toBeCloseTo(30);
  });

  it('never jumps', () => {
    const xs = sampleRoute(route, 10).map((pose) => pose.position[0]);
    for (const [i, x] of xs.entries()) {
      if (i > 0) expect(Math.abs(x - (xs[i - 1] ?? 0))).toBeLessThan(2);
    }
  });

  it('stands still on a single point', () => {
    const still = sampleRoute({ seconds: 1, points: route.points.slice(1, 2) }, 2);
    expect(still.map((pose) => pose.position)).toEqual([[10, 2, 0], [10, 2, 0], [10, 2, 0]]);
  });
});

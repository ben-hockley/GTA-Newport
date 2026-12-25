/** Reads the named cameras and benchmark routes in `data/cameras.json`, and the cameras of each district. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { CameraPose, Point } from './pose.ts';

export interface Route {
  seconds: number;
  /** Evenly spaced in time. The camera passes smoothly through each one. */
  points: CameraPose[];
}

export interface CameraFile {
  cameras: Record<string, CameraPose>;
  routes: Record<string, Route>;
}

export function readCameras(root: string): CameraFile {
  const read = (file: string): Partial<CameraFile> => JSON.parse(readFileSync(path.join(root, file), 'utf8')) as Partial<CameraFile>;
  const { cameras = {}, routes = {} } = read('data/cameras.json');
  const all: CameraFile = { cameras: { ...cameras }, routes: { ...routes } };
  const folder = path.join(root, 'data/districts');
  for (const id of existsSync(folder) ? readdirSync(folder).sort() : []) {
    const file = `data/districts/${id}/cameras.json`;
    if (!existsSync(path.join(root, file))) continue;
    const own = read(file);
    for (const kind of ['cameras', 'routes'] as const) {
      const taken = Object.keys(own[kind] ?? {}).find((name) => Object.hasOwn(all[kind], name));
      if (taken !== undefined) throw new Error(`${file}: another file has "${taken}" in its ${kind} already. Start the name with the district's.`);
      Object.assign(all[kind], own[kind]);
    }
  }
  return all;
}

/** Looks up a name and, if it is missing, fails with the names there are. */
export function pick<T>(items: Record<string, T>, kind: string, name: string): T {
  const item = Object.hasOwn(items, name) ? items[name] : undefined;
  if (item === undefined) {
    throw new Error(`No ${kind} "${name}". Choose from: ${Object.keys(items).sort().join(', ')}`);
  }
  return item;
}

/** Catmull-Rom, which passes through `b` and `c`. */
function spline(a: number, b: number, c: number, d: number, t: number): number {
  return (
    b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  );
}

/** Poses along the route, `perSecond` apart, including both ends. */
export function sampleRoute(route: Route, perSecond: number): CameraPose[] {
  const { points, seconds } = route;
  const last = points.length - 1;
  const at = (index: number): CameraPose => {
    const point = points[Math.min(Math.max(index, 0), last)];
    if (!point) throw new Error('A route needs at least one point');
    return point;
  };
  const count = Math.max(1, Math.round(seconds * perSecond));
  return Array.from({ length: count + 1 }, (_, i) => {
    const along = (i / count) * last;
    const from = Math.min(Math.floor(along), Math.max(last - 1, 0));
    const near = [at(from - 1), at(from), at(from + 1), at(from + 2)] as const;
    const mix = (key: 'position' | 'target'): Point => {
      const axis = (n: 0 | 1 | 2): number =>
        spline(near[0][key][n], near[1][key][n], near[2][key][n], near[3][key][n], along - from);
      return [axis(0), axis(1), axis(2)];
    };
    return { position: mix('position'), target: mix('target') };
  });
}

import type { CameraView } from '../../engine/contracts.ts';
import type { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { streaming } from '../../world/streaming/index.ts';

const SPEED = 180 / 3.6;
/** How far ahead of the car the world also has to be there, in metres. */
const AHEAD = 100;
/** Height of the camera above the road. */
const EYE = 2.2;
/** A frame longer than this, in milliseconds, is a hitch. */
const HITCH = 50;

export interface Lap {
  seconds: number;
  frames: number;
  /** Frames in which the road under the car, or 100 m ahead, was not loaded. */
  unloadedHere: number;
  unloadedAhead: number;
  hitches: number;
  worstFrameMs: number;
  /** Main thread: loading alone, and preparing the drawing, uploads included. */
  streamingMs: { average: number; worst: number };
  drawMs: { average: number; worst: number };
  mostDrawCalls: number;
  mostTriangles: number;
  /** At the end of the lap. */
  meshMB: number;
  gpuMB: number;
  heapMB: number;
}

type Point = readonly [number, number, number];

/** Goes round a closed line at a steady speed. */
class RingView implements CameraView {
  readonly #points: readonly Point[];
  readonly #lengths: number[] = [0];
  along = 0;

  constructor(points: readonly Point[]) {
    this.#points = points;
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length] ?? a;
      this.#lengths.push((this.#lengths.at(-1) ?? 0) + Math.hypot(b[0] - a[0], b[2] - a[2]));
    });
  }

  get length(): number {
    return this.#lengths.at(-1) ?? 0;
  }

  at(along: number): Point {
    const wanted = along % this.length;
    let [low, high] = [0, this.#points.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((this.#lengths[middle] ?? 0) <= wanted) low = middle;
      else high = middle - 1;
    }
    const a = this.#points[low] ?? [0, 0, 0];
    const b = this.#points[(low + 1) % this.#points.length] ?? a;
    const start = this.#lengths[low] ?? 0;
    const t = (wanted - start) / ((this.#lengths[low + 1] ?? start) - start || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  update(camera: Parameters<CameraView['update']>[0], dt: number): void {
    this.along += SPEED * dt;
    const [x, y, z] = this.at(this.along);
    const [ax, ay, az] = this.at(this.along + 40);
    camera.position.set(x, y + EYE, z);
    camera.lookAt(ax, ay + EYE, az);
  }
}

const heap = (): number => (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
const round = (value: number): number => Number(value.toFixed(2));

/** Drives `laps` times round the ring, and measures every frame. */
export async function drive(game: Game, points: readonly Point[], laps: number, show: (text: string) => void): Promise<Lap[]> {
  const view = new RingView(points);
  const [x, , z] = view.at(0);
  await streaming.arrive(x, z);
  const release = game.camera.pushView(view);
  const results: Lap[] = [];
  const { info } = graphics.renderer;
  // Not part of the lap: after the jump to the start, everything there is announced and lit.
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const origin = view.along;
  for (let number = 1; number <= laps; number++) {
    const lap: Lap = { seconds: 0, frames: 0, unloadedHere: 0, unloadedAhead: 0, hitches: 0, worstFrameMs: 0, streamingMs: { average: 0, worst: 0 }, drawMs: { average: 0, worst: 0 }, mostDrawCalls: 0, mostTriangles: 0, meshMB: 0, gpuMB: 0, heapMB: 0 };
    const end = origin + number * view.length;
    await new Promise<void>((resolve) => {
      let previous: number | undefined;
      let began: number | undefined;
      const frame = (now: number): void => {
        began ??= now;
        if (previous !== undefined) {
          const ms = now - previous;
          const { draw, systems } = game.timings;
          const own = systems.find(({ id }) => id === 'world/streaming')?.ms ?? 0;
          lap.frames++;
          lap.worstFrameMs = Math.max(lap.worstFrameMs, ms);
          if (ms > HITCH) lap.hitches++;
          lap.streamingMs.average += own;
          lap.streamingMs.worst = Math.max(lap.streamingMs.worst, own);
          lap.drawMs.average += draw;
          lap.drawMs.worst = Math.max(lap.drawMs.worst, draw);
          lap.mostDrawCalls = Math.max(lap.mostDrawCalls, info.render.drawCalls);
          lap.mostTriangles = Math.max(lap.mostTriangles, info.render.triangles);
          const [hx, , hz] = view.at(view.along);
          const [ax, , az] = view.at(view.along + AHEAD);
          if (!streaming.loaded(hx, hz)) lap.unloadedHere++;
          if (!streaming.loaded(ax, az)) lap.unloadedAhead++;
        }
        previous = now;
        if (view.along >= end) {
          lap.seconds = (now - began) / 1000;
          resolve();
          return;
        }
        if (lap.frames % 30 === 0) show(`Lap ${String(number)} of ${String(laps)}, ${String(Math.round((1 - (end - view.along) / view.length) * 100))}%`);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    lap.streamingMs = { average: round(lap.streamingMs.average / lap.frames), worst: round(lap.streamingMs.worst) };
    lap.drawMs = { average: round(lap.drawMs.average / lap.frames), worst: round(lap.drawMs.worst) };
    lap.seconds = round(lap.seconds);
    lap.worstFrameMs = round(lap.worstFrameMs);
    lap.meshMB = round(streaming.stats?.meshMB ?? 0);
    lap.gpuMB = round(info.memory.total / 1e6);
    lap.heapMB = round(heap() / 1e6);
    results.push(lap);
  }
  release();
  return results;
}

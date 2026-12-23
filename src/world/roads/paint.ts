/** Flat shapes laid on the road: paint, tyre marks and puddles, all in one mesh. */
import { ShapeUtils, Vector2 } from 'three/webgpu';
import type { Point } from '../../../tools/map/types.ts';
import type { Place } from '../../../tools/roads/types.ts';
import type { Surface } from './surface.ts';

/** What the shader makes of a shape. */
export const PAINT = 0;
export const TRACK = 1;
export const PUDDLE = 2;

/** Width of the strip that both wheel tracks of a lane lie on. */
export const TRACKS = 2.3;

export interface Style {
  /** Linear colour, 0 to 1. */
  colour: readonly [number, number, number];
  kind: typeof PAINT | typeof TRACK | typeof PUDDLE;
  /** 0 fresh, 1 nearly gone. */
  wear: number;
}

/** From flat coordinates of any kind to a place on the road. */
export type On = (u: number, v: number) => Place;

export class Paint {
  readonly positions: number[] = [];
  /** Red, green, blue and opacity, 0 to 255. */
  readonly colours: number[] = [];
  /** Wear, kind, how far across a strip of tracks, and one that is not used. 0 to 255. */
  readonly looks: number[] = [];
  readonly index: number[] = [];

  vertex([x, y, z]: Place, { colour, kind, wear }: Style, alpha = 1): number {
    this.positions.push(x, y, z);
    this.colours.push(...colour.map((value) => Math.round(value * 255)), Math.round(alpha * 255));
    this.looks.push(Math.round(wear * 255), kind, 0, 0);
    return this.positions.length / 3 - 1;
  }

  /** The corners can come in either order: it always faces up. */
  triangle(a: number, b: number, c: number): void {
    const { positions: p } = this;
    const [ax, az] = [p[a * 3] ?? 0, p[a * 3 + 2] ?? 0];
    const cross = ((p[b * 3 + 2] ?? 0) - az) * ((p[c * 3] ?? 0) - ax) - ((p[b * 3] ?? 0) - ax) * ((p[c * 3 + 2] ?? 0) - az);
    if (Math.abs(cross) < 1e-7) return;
    if (cross > 0) this.index.push(a, b, c);
    else this.index.push(a, c, b);
  }

  /** A line through flat points, with its corners joined. */
  ribbon(points: readonly Point[], width: number, on: On, style: Style): void {
    let before: [number, number] | undefined;
    points.forEach(([u, v], i) => {
      const [pu, pv] = points[i - 1] ?? [u, v];
      const [nu, nv] = points[i + 1] ?? [u, v];
      const [inU, inV, outU, outV] = [...unit(u - pu, v - pv), ...unit(nu - u, nv - v)];
      let [tu, tv] = unit(inU + outU, inV + outV);
      if (tu === 0 && tv === 0) [tu, tv] = [inU, inV];
      // Wider at a corner, so that both sides keep the line's width.
      const square = Math.max(0.4, i > 0 && i < points.length - 1 ? tu * inU + tv * inV : 1);
      const [du, dv] = [(-tv * width) / 2 / square, (tu * width) / 2 / square];
      const pair: [number, number] = [this.vertex(on(u + du, v + dv), style), this.vertex(on(u - du, v - dv), style)];
      if (before) {
        this.triangle(before[0], before[1], pair[0]);
        this.triangle(before[1], pair[1], pair[0]);
      }
      before = pair;
    });
  }

  polygon(points: readonly Point[], on: On, style: Style): void {
    const first = this.positions.length / 3;
    for (const [u, v] of points) this.vertex(on(u, v), style);
    for (const [a = 0, b = 0, c = 0] of ShapeUtils.triangulateShape(points.map(([u, v]) => new Vector2(u, v)), [])) this.triangle(first + a, first + b, first + c);
  }

  /** A disc that follows the road and can fade at its edge. */
  disc(x: number, z: number, radius: number, on: On, style: Style, options: { rings?: number; sides?: number; alphas?: readonly number[]; outline?: (angle: number) => number } = {}): void {
    const { rings = 2, sides = 20, alphas, outline = () => 1 } = options;
    const middle = this.vertex(on(x, z), style, alphas?.[0]);
    let before: number[] = [];
    for (let ring = 1; ring <= rings; ring++) {
      const now = Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * Math.PI * 2;
        const r = (radius * outline(angle) * ring) / rings;
        return this.vertex(on(x + Math.cos(angle) * r, z + Math.sin(angle) * r), style, alphas?.[ring]);
      });
      now.forEach((a, i) => {
        const b = now[(i + 1) % sides] ?? a;
        if (ring === 1) this.triangle(middle, a, b);
        else {
          const [c, d] = [before[i] ?? 0, before[(i + 1) % sides] ?? 0];
          this.triangle(c, a, d);
          this.triangle(d, a, b);
        }
      });
      before = now;
    }
  }

  /** What the wheels of a lane's traffic leave: two soft bands, which the shader draws across one strip. */
  tracks(points: readonly { at: Point; aside: Point; alpha: number }[], on: On, style: Style): void {
    let before: [number, number] | undefined;
    for (const { at: [u, v], aside: [du, dv], alpha } of points) {
      const pair: [number, number] = [this.vertex(on(u - (du * TRACKS) / 2, v - (dv * TRACKS) / 2), style, alpha), this.vertex(on(u + (du * TRACKS) / 2, v + (dv * TRACKS) / 2), style, alpha)];
      this.looks[pair[1] * 4 + 2] = 255;
      if (before) {
        this.triangle(before[0], before[1], pair[0]);
        this.triangle(before[1], pair[1], pair[0]);
      }
      before = pair;
    }
  }
}

export function unit(u: number, v: number): [number, number] {
  const size = Math.hypot(u, v);
  return size > 1e-9 ? [u / size, v / size] : [0, 0];
}

/** Puts places on the road's surface. `near` is about how high it is there. */
export function lay(surface: Surface, x: number, z: number, near: number): Place {
  return [x, surface.heightAt(x, z, near + 0.6) ?? near, z];
}

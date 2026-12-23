import type { Quat } from '../../engine/contracts.ts';

/** Turns world metres into canvas pixels, with the given heading pointing up. */
export class Projection {
  /** As for `CanvasRenderingContext2D.setTransform`. */
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;

  /**
   * Puts the world point (x, z) at the pixel (centreX, centreY). `heading` is clockwise from north
   * in radians, and `scale` is in pixels to the metre.
   */
  set(
    x: number,
    z: number,
    heading: number,
    scale: number,
    centreX: number,
    centreY: number,
  ): void {
    const cos = Math.cos(heading) * scale;
    const sin = Math.sin(heading) * scale;
    this.a = cos;
    this.b = -sin;
    this.c = sin;
    this.d = cos;
    this.e = centreX - cos * x - sin * z;
    this.f = centreY + sin * x - cos * z;
  }

  x(x: number, z: number): number {
    return this.a * x + this.c * z + this.e;
  }

  y(x: number, z: number): number {
    return this.b * x + this.d * z + this.f;
  }

  apply(context: CanvasRenderingContext2D): void {
    context.setTransform(this.a, this.b, this.c, this.d, this.e, this.f);
  }
}

/**
 * The compass direction something faces: 0 is north and a quarter turn is east. `fallback` is for
 * looking straight up or down, where there is none.
 */
export function headingOf({ x, y, z, w }: Readonly<Quat>, fallback: number): number {
  const east = -2 * (x * z + w * y);
  const south = -(1 - 2 * (x * x + y * y));
  if (Math.hypot(east, south) < 0.01) return fallback;
  return Math.atan2(east, -south);
}

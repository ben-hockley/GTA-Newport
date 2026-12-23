/** Linear, 0 to 1. */
export type Rgb = readonly [r: number, g: number, b: number];

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function hex(colour: string): Rgb {
  const part = (at: number): number => toLinear(parseInt(colour.slice(at, at + 2), 16) / 255);
  return [part(1), part(3), part(5)];
}

/** Lighter or darker, with an optional lean towards yellow. */
export function shift([r, g, b]: Rgb, light: number, warmth = 0): Rgb {
  return [r * light * (1 + warmth), g * light, b * light * (1 - warmth)];
}

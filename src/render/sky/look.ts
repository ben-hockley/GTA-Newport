/** How the light of a clear day changes with the height of the sun, and what each weather does to it. */
import type { Weather } from '../../engine/events.ts';
import { CHANNELS, type Rgb } from './atmosphere.ts';

/**
 * Everything is linear. Radiance is in the units of the material pages: a white wall in full noon sun is
 * a little above 1 before exposure.
 */
export interface Look {
  /** Multiplies the calculated blue sky, whose range is far wider than a picture can hold. */
  gain: number;
  /** Light that the calculated sky lacks: scattered many times by day, twilight and city lights later. */
  zenith: Rgb;
  horizon: Rgb;
  /** The band of colour above the place where the sun has set or will rise. */
  glow: Rgb;
  /** Direct sun on a surface that faces it, below a clear sky. */
  sun: Rgb;
  /** Sun on the clouds, which see it before and after the ground does. */
  cloudSun: Rgb;
  /** One divided by the distance, in metres, at which two thirds of what is behind the air is lost. */
  haze: number;
  exposure: number;
  /** Multiplies the light of the sky on surfaces. Above 1 keeps the ground readable against a dim sky. */
  fill: number;
  /** Colour grade: see `grade.ts`. */
  saturation: number;
  contrast: number;
  shadows: Rgb;
  highlights: Rgb;
}

type Key = Readonly<Look> & { readonly altitude: number };

/** Lowest sun first. Altitudes are in degrees. */
const KEYS: readonly Key[] = [
  {
    altitude: -16, gain: 1.2, zenith: [0.0011, 0.0019, 0.0044], horizon: [0.0056, 0.0051, 0.0056], glow: [0, 0, 0],
    sun: [0, 0, 0], cloudSun: [0, 0, 0], haze: 0.00036, fill: 2, exposure: 7,
    saturation: 1.15, contrast: 1.08, shadows: [0.94, 1, 1.1], highlights: [1.04, 1, 0.94],
  },
  {
    altitude: -10, gain: 1.2, zenith: [0.003, 0.006, 0.0145], horizon: [0.0115, 0.0118, 0.0165], glow: [0.022, 0.011, 0.006],
    sun: [0, 0, 0], cloudSun: [0, 0, 0], haze: 0.00036, fill: 2, exposure: 5,
    saturation: 1.2, contrast: 1.1, shadows: [0.95, 1, 1.08], highlights: [1.05, 1, 0.92],
  },
  {
    altitude: -5, gain: 1.2, zenith: [0.019, 0.034, 0.066], horizon: [0.052, 0.053, 0.066], glow: [0.23, 0.1, 0.04],
    sun: [0, 0, 0], cloudSun: [0.05, 0.016, 0.01], haze: 0.00038, fill: 1.9, exposure: 2.9,
    saturation: 1.25, contrast: 1.12, shadows: [0.98, 0.99, 1.05], highlights: [1.07, 1, 0.9],
  },
  {
    altitude: -1, gain: 1.1, zenith: [0.06, 0.092, 0.155], horizon: [0.15, 0.137, 0.145], glow: [0.62, 0.27, 0.1],
    sun: [0, 0, 0], cloudSun: [0.7, 0.26, 0.13], haze: 0.0004, fill: 1.6, exposure: 1.95,
    saturation: 1.22, contrast: 1.16, shadows: [1, 0.99, 1.02], highlights: [1.08, 1, 0.89],
  },
  {
    altitude: 4, gain: 0.6, zenith: [0.13, 0.168, 0.245], horizon: [0.27, 0.25, 0.26], glow: [0.4, 0.2, 0.09],
    sun: [1.25, 0.66, 0.32], cloudSun: [1.7, 0.95, 0.52], haze: 0.0004, fill: 1.3, exposure: 1.4,
    saturation: 1.12, contrast: 1.24, shadows: [0.99, 0.99, 1.03], highlights: [1.07, 1, 0.9],
  },
  {
    altitude: 12, gain: 0.28, zenith: [0.18, 0.24, 0.34], horizon: [0.34, 0.355, 0.385], glow: [0.1, 0.06, 0.03],
    sun: [2.6, 1.85, 1.2], cloudSun: [2.8, 2.15, 1.55], haze: 0.00036, fill: 1.1, exposure: 0.98,
    saturation: 1.06, contrast: 1.32, shadows: [0.97, 1, 1.04], highlights: [1.05, 1, 0.93],
  },
  {
    altitude: 28, gain: 0.15, zenith: [0.23, 0.315, 0.45], horizon: [0.42, 0.465, 0.52], glow: [0, 0, 0],
    sun: [3.7, 3.15, 2.5], cloudSun: [3.7, 3.25, 2.75], haze: 0.00032, fill: 1, exposure: 0.78,
    saturation: 1, contrast: 1.38, shadows: [0.97, 1, 1.04], highlights: [1.03, 1, 0.95],
  },
  {
    altitude: 62, gain: 0.06, zenith: [0.28, 0.385, 0.55], horizon: [0.47, 0.52, 0.585], glow: [0, 0, 0],
    sun: [4.3, 3.9, 3.35], cloudSun: [4.2, 3.9, 3.5], haze: 0.0003, fill: 1, exposure: 0.72,
    saturation: 1, contrast: 1.38, shadows: [0.97, 1, 1.04], highlights: [1.03, 1, 0.95],
  },
];

const NUMBERS = ['gain', 'haze', 'exposure', 'fill', 'saturation', 'contrast'] as const;
const COLOURS = ['zenith', 'horizon', 'glow', 'sun', 'cloudSun', 'shadows', 'highlights'] as const;
const SUNLIT = ['sun', 'cloudSun', 'glow'] as const;

export function createLook(): Look {
  return {
    gain: 0, haze: 0, exposure: 1, fill: 1, saturation: 1, contrast: 1,
    zenith: [0, 0, 0], horizon: [0, 0, 0], glow: [0, 0, 0], sun: [0, 0, 0], cloudSun: [0, 0, 0],
    shadows: [1, 1, 1], highlights: [1, 1, 1],
  };
}

/** Light spans a factor of 100 from day to night, so it is blended by ratio where it can be. */
function blend(a: number, b: number, t: number): number {
  return a > 0 && b > 0 ? a * (b / a) ** t : a + (b - a) * t;
}

/**
 * `altitude` is the sun's, in degrees. `evening` is 0 in the morning and 1 in the evening, with every value
 * between them at noon and midnight. Mornings are cooler and mistier.
 */
export function readLook(altitude: number, evening: number, out: Look): Look {
  let upper = 0;
  while (upper < KEYS.length - 1 && (KEYS[upper]?.altitude ?? 0) < altitude) upper++;
  const b = KEYS[upper];
  const a = KEYS[Math.max(0, upper - 1)];
  if (!a || !b) return out;
  const t = a === b ? 0 : Math.min(1, Math.max(0, (altitude - a.altitude) / (b.altitude - a.altitude)));
  for (const name of NUMBERS) out[name] = blend(a[name], b[name], t);
  for (const name of COLOURS) {
    const from = a[name];
    const to = b[name];
    for (const i of CHANNELS) out[name][i] = blend(from[i], to[i], t);
  }
  const morning = 1 - evening;
  for (const name of SUNLIT) {
    out[name][0] *= 1 - 0.06 * morning;
    out[name][1] *= 1 + 0.03 * morning;
    out[name][2] *= 1 + 0.16 * morning;
  }
  out.haze *= 1 + 0.5 * morning * Math.max(0, 1 - Math.abs(altitude - 4) / 16);
  return out;
}

export interface WeatherLook {
  /** Share of the sky that heaps of low cloud cover, 0 to 1. */
  heaps: number;
  /** How closed the flat grey layer below them is, 0 to 1. */
  layer: number;
  /** Thin streaks high up, 0 to 1. */
  streaks: number;
  /** Share of direct sun and moon that reaches the ground. */
  direct: number;
  /** Multiplies haze. */
  haze: number;
  /** Brightness of the grey layer. 1 is a pale, dry overcast. */
  brightness: number;
}

export const WEATHER_LOOKS: Readonly<Record<Weather, Readonly<WeatherLook>>> = {
  clear: { heaps: 0.14, layer: 0, streaks: 0.45, direct: 1, haze: 0.85, brightness: 1 },
  brokenCloud: { heaps: 0.5, layer: 0.06, streaks: 0.5, direct: 0.88, haze: 1, brightness: 1 },
  overcast: { heaps: 0.75, layer: 0.93, streaks: 0.5, direct: 0.14, haze: 1.6, brightness: 1 },
  drizzle: { heaps: 0.85, layer: 0.97, streaks: 0, direct: 0.05, haze: 2.6, brightness: 0.85 },
  heavyRain: { heaps: 1, layer: 1, streaks: 0, direct: 0.02, haze: 4, brightness: 0.62 },
  fog: { heaps: 0.6, layer: 1, streaks: 0, direct: 0.08, haze: 20, brightness: 0.95 },
  storm: { heaps: 1, layer: 0.96, streaks: 0, direct: 0.01, haze: 3.2, brightness: 0.42 },
};

/** Moves `current` towards `target`. `share` is from 0, no change, to 1, all the way. */
export function easeWeather(current: WeatherLook, target: Readonly<WeatherLook>, share: number): void {
  current.heaps += (target.heaps - current.heaps) * share;
  current.layer += (target.layer - current.layer) * share;
  current.streaks += (target.streaks - current.streaks) * share;
  current.direct += (target.direct - current.direct) * share;
  current.haze += (target.haze - current.haze) * share;
  current.brightness += (target.brightness - current.brightness) * share;
}

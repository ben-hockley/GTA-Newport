/**
 * The clear sky of three's `SkyNode`, worked out on the processor. The haze and the light from the
 * ground have to match the sky, and reading its pixels back from the graphics card would be slow.
 *
 * Ported from `three/addons/objects/SkyMesh.js` of three 0.188. It leaves out the clouds, the sun's disc and
 * the faint light of the night. The defaults for `mieColor`, `mieAlbedo` and `absorptionColor` are built in.
 */
import type { Vec3 } from '../../engine/contracts.ts';

/** Linear red, green and blue. */
export type Rgb = [r: number, g: number, b: number];

export interface Air {
  /** Blueness. 1 is a clean sky. */
  rayleigh: number;
  /** Haze: the glow around the sun and the paleness of the horizon. */
  mie: number;
  /** How tight the glow around the sun is, below 1. */
  mieG: number;
}

const RAYLEIGH = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5] as const;
const MIE = 0.434 * 0.2 * 2 * 10e-18 * 4.0790479543861094e14;
const MIE_COLOR = [0.451084, 0.681483, 1] as const;
const OZONE = [0.3125 * 0.016, 0.016, 0.04375 * 0.016] as const;
/** Red, green and blue as positions in an `Rgb`. */
export const CHANNELS = [0, 1, 2] as const;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const smooth = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** `direction` and `sun` must be unit vectors. Writes to `out` and returns it. */
export function clearSky(direction: Readonly<Vec3>, sun: Readonly<Vec3>, air: Readonly<Air>, out: Rgb): Rgb {
  const cosTheta = direction.x * sun.x + direction.y * sun.y + direction.z * sun.z;
  const sunlight = 1000 * Math.max(0, 1 - Math.exp(-((1.6110731556870734 - Math.acos(clamp(sun.y, -1, 1))) / 1.5)));
  const sunCos = Math.max(0, sun.y);
  const ozonePath = 1 / Math.sqrt(sunCos * sunCos + 0.004);
  const fade = 1 - clamp(1 - Math.exp(sun.y), 0, 1);
  const up = Math.max(0, direction.y);
  const path = 1 / (up + 0.02739 / (up * (up * 26 + 18.6) + 1));

  const c = cosTheta * smooth(-0.15, 0, direction.y) * 0.5 + 0.5;
  const rayleighPhase = 0.05968310365946075 * (1 + c * c);
  const g = air.mieG;
  const inverse = 1 / Math.sqrt(Math.max(1e-4, 1 - 2 * g * cosTheta + g * g));
  const miePhase = 0.07957747154594767 * (1 - g * g) * inverse ** 3 * smooth(-0.06, 0, direction.y);
  const low = clamp(1 - sun.y, 0, 1) ** 5;

  for (const i of CHANNELS) {
    const betaR = RAYLEIGH[i] * Math.max(0, air.rayleigh - (1 - fade));
    const betaM = MIE * air.mie * MIE_COLOR[i];
    const through = Math.exp(-(betaR * 8400 * path + betaM * 1250 * path));
    const lit = (sunlight * Math.exp(-OZONE[i] * ozonePath) * (betaR * rayleighPhase + betaM * miePhase)) / (betaR + betaM);
    const base = Math.max(0, lit * (1 - through));
    const tint = 1 + (Math.sqrt(Math.max(0, lit * through)) - 1) * low;
    out[i] = base * Math.sqrt(base) * tint * 0.04;
  }
  return out;
}

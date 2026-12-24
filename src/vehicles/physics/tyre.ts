import type { WheelSurface } from '../../engine/vehicles.ts';

/** How much of its best grip a tyre has. `slip` is 1 at the best slip angle; `slide` is what is left far beyond it. */
export function gripCurve(slip: number, slide: number): number {
  if (slip < 1) return slip * (2 - slip);
  const past = (slip - 1) * 0.6;
  return slide + (1 - slide) / (1 + past * past);
}

/** A tyre grips less for its load the more it carries. `load` is relative to the load at rest. */
export function loadFactor(load: number, sensitivity: number): number {
  return Math.min(1.15, Math.max(0.6, 1 - sensitivity * (load - 1)));
}

/** Grip relative to dry asphalt; the power of the weather's grip that applies; drag as a part of the load. */
export const SURFACES: Readonly<Record<WheelSurface, { grip: number; wet: number; drag: number }>> = {
  asphalt: { grip: 1, wet: 1, drag: 0.012 },
  concrete: { grip: 0.96, wet: 1, drag: 0.013 },
  // Smooth slabs get slippery.
  paving: { grip: 0.94, wet: 1.25, drag: 0.015 },
  // Mud.
  grass: { grip: 0.6, wet: 1.6, drag: 0.07 },
  ground: { grip: 0.62, wet: 1.5, drag: 0.06 },
  other: { grip: 0.7, wet: 1, drag: 0.02 },
};

/** `roadGrip` comes from `weatherChanged`. */
export function surfaceGrip(surface: WheelSurface, roadGrip: number): number {
  const { grip, wet } = SURFACES[surface];
  return roadGrip === 1 ? grip : grip * Math.pow(roadGrip, wet);
}

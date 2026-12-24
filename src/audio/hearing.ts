/** How a sound changes on its way to the ear. Plain arithmetic, so it runs without a browser. */

/** Metres per second. */
export const SOUND_SPEED = 343;

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
export const smoothstep = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Volume at a distance: full up to `near`, then half for every doubling, and nothing from `reach` on. */
export function loudnessAt(distance: number, near: number, reach: number): number {
  if (distance >= reach) return 0;
  return (near / Math.max(near, distance)) * (1 - smoothstep(reach * 0.6, reach, distance));
}

/** Air takes the high notes first. Returns the highest frequency that gets through, in hertz. */
export function airCutoff(distance: number): number {
  return clamp(20_000 / (1 + distance / 60), 700, 20_000);
}

/** What a wall in between leaves over. `hidden` is 0 in the open and 1 behind a wall. */
export const WALL = { volume: 0.4, cutoff: 650 } as const;

export function wallVolume(hidden: number): number {
  return 1 + (WALL.volume - 1) * hidden;
}

/** The cutoff moves in octaves, as the ear hears it. */
export function wallCutoff(open: number, hidden: number): number {
  return open <= WALL.cutoff ? open : open * (WALL.cutoff / open) ** hidden;
}

/** Changes the pitch of something that comes closer or goes away. Both speeds are in m/s, positive towards each other. */
export function doppler(source: number, listener: number): number {
  return clamp((SOUND_SPEED + clamp(listener, -120, 120)) / (SOUND_SPEED - clamp(source, -120, 120)), 0.6, 1.7);
}

/**
 * Left and right, from -1 to 1. Never quite on one side only, which is unpleasant on headphones, and in the middle for
 * something so close that it is all around.
 */
export function panOf(sideways: number, distance: number): number {
  return (0.85 * sideways) / Math.max(distance, 0.01) * smoothstep(0.3, 4, distance);
}

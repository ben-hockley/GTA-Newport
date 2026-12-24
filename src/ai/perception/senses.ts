/** What anyone can see. The same rules hold for pedestrians and the police. */
import type { Vec3 } from '../../engine/contracts.ts';

/** Half the angle that someone sees, to each side of where they face. */
const SIDE = (100 * Math.PI) / 180;
/** Closer than this they notice what is behind them, in metres. */
const NEAR = 2.5;
const COS_SIDE = Math.cos(SIDE);

/** Metres that someone sees well enough to know what is going on, by the light and the weather. */
export function sightRange(hour: number, visibility: number): number {
  // Street lamps keep the night from being quite dark.
  const light = hour < 5 || hour > 21 ? 0.55 : hour < 7 || hour > 18.5 ? 0.75 : 1;
  return Math.min(visibility, 75 * light);
}

/** Whether a place lies in someone's view, without asking what is in between. `heading` is to the left of north. */
export function inView(eye: Readonly<Vec3>, heading: number, target: Readonly<Vec3>, range: number): boolean {
  const [dx, dy, dz] = [target.x - eye.x, target.y - eye.y, target.z - eye.z];
  const far = dx * dx + dy * dy + dz * dz;
  if (far > range * range) return false;
  if (far < NEAR * NEAR) return true;
  return -dx * Math.sin(heading) - dz * Math.cos(heading) > COS_SIDE * Math.sqrt(dx * dx + dz * dz);
}

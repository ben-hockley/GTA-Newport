/** What the river's shaders share. `river-view.ts` keeps it up to date. The mud reads it too, to know where it is wet. */
import { uniform } from 'three/tsl';
import { Matrix4 } from 'three/webgpu';
import { tideLevel } from './tide.ts';

/** How many floating hulls can keep the water out at once. */
export const MAX_HULLS = 6;

export const waterState = {
  /** Height of the surface. */
  level: uniform(tideLevel(0, 9.5)),
  /** The tide's speed, positive towards the sea. */
  stream: uniform(0.5),
  /** Seconds. Starts again after an hour, which keeps it exact. */
  time: uniform(0),
  /** 0 to 1. The pipeline adds its own reflections to wet ground, so the water's give way to them in rain. */
  wetness: uniform(0),
  /** `scene.environmentIntensity`, which goes with the sky's light. */
  skyFill: uniform(1),
  /** From the world to each dry hull, where it fills the cube from -1 to 1. */
  hulls: Array.from({ length: MAX_HULLS }, () => new Matrix4()),
  hullCount: uniform(0, 'int'),
};

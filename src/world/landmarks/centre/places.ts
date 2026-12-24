/** Where each landmark of the centre stands. Their models come from `tools/blender/landmarks/`. */
import type { Pier } from '../../water/index.ts';

export type LandmarkId = 'castle' | 'bridge' | 'steel-wave' | 'station' | 'market' | 'westgate-hotel' | 'underpass-bridge' | 'underpass-station';

export interface LandmarkPlace {
  readonly id: LandmarkId;
  /** The model's own zero, in world metres. */
  readonly at: readonly [x: number, y: number, z: number];
  /** Where its front looks, in degrees clockwise from north. */
  readonly faces: number;
  /** What feet and wheels sound like on it. */
  readonly surface: 'concrete' | 'paving' | 'metal';
  /** What its lanterns give off. */
  readonly lamp?: { readonly colour: string; readonly candela: number; readonly range: number; readonly always?: boolean };
  /** What stands in the river, in the model's own metres. */
  readonly piers?: readonly Pier[];
}

/** Along the road from Old Green, as in the model. */
const BRIDGE_PIERS = [76, 102, 128, 154];

/** Subways are lit all day. */
const SUBWAY = { colour: '#fff0d8', candela: 5, range: 7, always: true };

export const PLACES: readonly LandmarkPlace[] = [
  { id: 'castle', at: [30, 2.23, -61], faces: 90, surface: 'concrete' },
  {
    id: 'bridge',
    at: [0, 0, 0],
    // The road runs from Old Green to (215, -5), and the model's front is its south side.
    faces: 180 - (Math.atan2(5, 215) * 180) / Math.PI,
    surface: 'concrete',
    lamp: { colour: '#ffd6a0', candela: 14, range: 20 },
    piers: BRIDGE_PIERS.map((x) => ({ x, z: 0, width: 4, length: 19 })),
  },
  { id: 'steel-wave', at: [76, -0.7, 170], faces: 90, surface: 'metal' },
  { id: 'station', at: [-178, 0, -65], faces: 180, surface: 'metal' },
  { id: 'market', at: [-46.6, 1.02, 123.9], faces: 105, surface: 'paving', lamp: { colour: '#ffe2b4', candela: 9, range: 13, always: true } },
  { id: 'westgate-hotel', at: [-89.4, 8, 235.3], faces: 73, surface: 'concrete', lamp: { colour: '#ffd6a0', candela: 6, range: 9 } },
  // From the castle, under the way onto the bridge, to the riverside; and from the station side to the castle.
  { id: 'underpass-bridge', at: [38, 0, -36], faces: 180, surface: 'concrete', lamp: SUBWAY },
  { id: 'underpass-station', at: [-68, 0, -98], faces: 90, surface: 'concrete', lamp: SUBWAY },
];

/** Turn about the y axis, in radians, for something modelled with its front towards +z. */
export const turnOf = (faces: number): number => ((180 - faces) * Math.PI) / 180;

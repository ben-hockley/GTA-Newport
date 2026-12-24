/** Where each landmark of the centre stands. Their models come from `tools/blender/landmarks/`. */
import type { Pier } from '../../water/index.ts';

export type LandmarkId = 'castle' | 'bridge' | 'steel-wave' | 'station' | 'market' | 'westgate-hotel' | 'underpass-bridge' | 'underpass-station' | 'murenger' | 'post-office' | 'newport-arcade' | 'market-front' | 'gothic-row' | 'westgate-buildings' | 'library' | 'friars-walk' | 'alacrity-house' | 'chartists' | 'morgan' | 'transporter-clock' | 'market-place' | 'town-mural';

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
  // Streets and squares that no other town has. See docs/reference/centre.md.
  { id: 'murenger', at: [-85.06, 1.95, 50.49], faces: 119.8, surface: 'concrete' },
  { id: 'post-office', at: [-59.7, 2.32, 28.8], faces: 149, surface: 'concrete' },
  { id: 'newport-arcade', at: [-102.97, 1.7, 81.7], faces: 119.8, surface: 'paving', lamp: { colour: '#ffe2b4', candela: 9, range: 11, always: true } },
  { id: 'market-front', at: [-102.5, 2.15, 105.04], faces: 299.8, surface: 'paving', lamp: { colour: '#ffe2b4', candela: 9, range: 11, always: true } },
  { id: 'gothic-row', at: [-72.5, 6.67, 236.47], faces: 252.9, surface: 'concrete' },
  { id: 'westgate-buildings', at: [-78.97, 5.99, 256.2], faces: 72.9, surface: 'concrete' },
  { id: 'library', at: [-34, 4.4, 297], faces: 163, surface: 'concrete', lamp: { colour: '#ffe2b4', candela: 9, range: 11 } },
  { id: 'friars-walk', at: [54, 1, 338], faces: 83, surface: 'paving', lamp: { colour: '#fff0d8', candela: 17, range: 18 } },
  { id: 'alacrity-house', at: [106, 0.55, 316], faces: 255, surface: 'concrete' },
  // Sculptures, and the stalls outside the market.
  { id: 'chartists', at: [-96.6, 10, 217.3], faces: 75, surface: 'paving', lamp: { colour: '#ffd6a0', candela: 5, range: 6 } },
  { id: 'morgan', at: [-106.6, 10.2, 202.8], faces: 80, surface: 'paving' },
  { id: 'transporter-clock', at: [-26, 4.32, 318], faces: 163, surface: 'metal', lamp: { colour: '#ffe2b8', candela: 14, range: 12 } },
  { id: 'town-mural', at: [59.8, 0.95, 293.38], faces: 167.2, surface: 'concrete' },
  { id: 'market-place', at: [-34, 0.42, 117.5], faces: 92, surface: 'paving', lamp: { colour: '#ffdca4', candela: 5, range: 9 } },
];

/** Turn about the y axis, in radians, for something modelled with its front towards +z. */
export const turnOf = (faces: number): number => ((180 - faces) * Math.PI) / 180;

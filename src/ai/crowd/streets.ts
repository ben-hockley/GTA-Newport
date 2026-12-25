/** The shape of `data/generated/crowd/streets.json`: where people walk and what they do there. `tools/crowd/` writes it. */

export type Point = readonly [x: number, y: number, z: number];

export interface StreetPath {
  /** Numbers of the nodes at its ends. */
  from: number;
  to: number;
  /** Clear width, in metres. */
  width: number;
  /** Number of its district. */
  district: number;
  /** Number of the crossing that it is. */
  crossing?: number;
  /** From one end to the other. */
  points: Point[];
}

export interface StreetCrossing {
  /** As in `walk.json`. */
  id: string;
  kind: 'zebra' | 'pelican' | 'signals' | 'informal';
  depth: number;
  /** Where its traffic lights take their time from. */
  node?: string;
  phase?: number;
  phases?: number;
}

export type SpotKind = 'sit' | 'chat' | 'smoke' | 'phone' | 'lean' | 'shelter' | 'window-shop' | 'busk' | 'bus-stop' | 'door';

/** Somewhere to go. */
export interface StreetSpot {
  kind: SpotKind;
  at: Point;
  /** Radians, as for people. 0 looks north. */
  heading: number;
  /** The node where they leave the pavement. */
  node: number;
  /** Doors only: a shop and not somebody's home or office. */
  shop?: boolean;
}

export interface Streets {
  districts: string[];
  nodes: Point[];
  paths: StreetPath[];
  crossings: StreetCrossing[];
  spots: StreetSpot[];
}

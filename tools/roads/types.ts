/** The formats of the files in `data/generated/nav/`. See its `README.md`. World metres; +x east, +z south, y up. */

export type Place = readonly [x: number, y: number, z: number];

/** Whoever may drive there. Cars keep out of bus lanes. */
export type LaneUse = 'car' | 'bus';

export type Turn = 'straight' | 'left' | 'right' | 'u-turn' | 'enter' | 'around' | 'leave';

export interface Lane {
  id: string;
  use: LaneUse;
  /** Along the middle of the lane, in the direction of travel. */
  points: Place[];
  length: number;
  width: number;
  /** Metres per second. */
  speed: number;
  /** Lanes that carry straight on from its end. Empty only where the road leaves the map. */
  next: string[];
  /** Lanes beside it in the same direction that a driver may change to. */
  left?: string;
  right?: string;
  /** On a road: its id in `roads.json`, whether the lane runs from `from` to `to`, and 0 for the lane nearest the kerb. */
  road?: string;
  forward?: boolean;
  index?: number;
  /** Inside a junction: its node, what the lane does there and which others it meets or crosses. */
  node?: string;
  turn?: Turn;
  conflicts?: string[];
  /** Has right of way over the lanes it conflicts with that do not. */
  priority?: boolean;
  /** Crosses the opposite carriageway of the M4 on the level. Goes when #92 builds the bridges. */
  crossesMotorway?: boolean;
}

/** Where a lane has to wait, always at its end unless it is at a crossing between junctions. */
export interface StopLine {
  lane: string;
  /** Metres along the lane. */
  at: number;
  kind: 'signals' | 'give-way' | 'stop' | 'roundabout' | 'zebra' | 'pelican';
  /** The junction or crossing. */
  id: string;
  /** Signals only. See `signalState` in `src/world/props/streets.ts`. */
  phase?: number;
  phases?: number;
}

export interface LaneFile {
  lanes: Lane[];
  stops: StopLine[];
}

export interface WalkNode {
  id: string;
  at: Place;
}

export interface WalkPath {
  from: string;
  to: string;
  kind: 'pavement' | 'pedestrian' | 'crossing';
  /** Clear width to walk in. */
  width: number;
  points: Place[];
  /** Crossings only: the entry in `crossings`. */
  crossing?: string;
}

export interface Crossing {
  id: string;
  /** `informal`: nothing marks it, but it is where people cross. They have to wait for a gap. */
  kind: 'zebra' | 'pelican' | 'signals' | 'informal';
  road: string;
  node?: string;
  /** The two kerbs, left of the road's direction first. */
  ends: [Place, Place];
  depth: number;
  phase?: number;
  phases?: number;
}

export interface WalkFile {
  nodes: WalkNode[];
  paths: WalkPath[];
  crossings: Crossing[];
}

export interface ParkingBay {
  road: string;
  /** Its middle. */
  at: Place;
  /** Turn about y in radians for a vehicle that is parked facing the traffic beside it. */
  turn: number;
  length: number;
  width: number;
}

/** Where rain gathers. */
export interface Puddle {
  at: Place;
  radius: number;
  /** Metres of water when it is full. */
  depth: number;
}

export interface PlaceFile {
  parking: ParkingBay[];
  puddles: Puddle[];
}

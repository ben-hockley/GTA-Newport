/** The formats of the files in `data/map/`. Metres; +x east, +z south. See `data/map/README.md`. */

export type Point = readonly [x: number, z: number];
export type Bank = 'west' | 'east';

export interface Landmark {
  id: string;
  name: string;
  x: number;
  z: number;
  bank: Bank;
  /** Id of the district it stands in. */
  district: string;
  /** The GitHub issue that builds it. */
  issue: number;
}

export interface Crossing {
  id: string;
  name: string;
  z: number;
  carries: 'road' | 'rail' | 'foot' | 'gondola';
}

export interface River {
  name: string;
  /** North to south, so z always increases. */
  centreline: { x: number; z: number; width: number }[];
  crossings: Crossing[];
}

/** Shares that add up to 1. */
export type Mix = Record<string, number>;

export interface District {
  id: string;
  name: string;
  issue: number;
  /** 1 loads first, 3 last. */
  streamingPriority: number;
  /** Corners in order. See `data/map/README.md` for the kinds of corner. */
  border: string[];
  buildings: Mix;
  crowd: Mix;
  vehicles: Mix;
}

export interface Districts {
  vertices: Record<string, Point>;
  districts: District[];
  edges: { side: 'north' | 'south' | 'west' | 'east'; barrier: string }[];
}

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  junction:
    | 'bend'
    | 'priority'
    | 'signals'
    | 'mini-roundabout'
    | 'roundabout'
    | 'grade-separated'
    | 'end';
  /** Why the road stops here. Required on every node with only one road. */
  deadEnd?: string;
}

/** Traffic drives on the left. "Forward" is the direction `from` to `to`. */
export interface Road {
  id: string;
  name: string;
  class: 'motorway' | 'trunk' | 'primary' | 'secondary' | 'residential' | 'service' | 'pedestrian';
  from: string;
  to: string;
  /** Points between the two nodes. */
  via?: Point[];
  /** Kerb to kerb, with the central reserve and any hard shoulders. */
  width: number;
  /** Width of the strip between the two directions of a dual carriageway. */
  centralReserve?: number;
  /** Lanes in each direction. A one-way road has no backward lanes. */
  lanes: { forward: number; backward: number };
  oneWay: boolean;
  speedLimitMph: number;
  busLane: 'none' | 'forward' | 'backward' | 'both';
  /** Width of the pavement on each side; 0 for none. */
  pavement: { left: number; right: number };
  /** Id of the river crossing this road uses. */
  crossing?: string;
  tunnel?: boolean;
  /** Height order where roads cross without a junction: the higher number is on top. 0 if left out. */
  level?: number;
  /** Whether this road goes over or under the railway where they cross. */
  rail?: 'over' | 'under';
}

export interface Roads {
  nodes: RoadNode[];
  roads: Road[];
  /** The A48 and M4 loop: road ids in driving order. */
  ring: string[];
  /** The road routes from the ring into the centre, each a list of road ids in order. */
  centreRoutes: { name: string; roads: string[] }[];
}

export interface Rail {
  lines: {
    id: string;
    name: string;
    tracks: number;
    points: Point[];
    crossing?: string;
    /** Each runs between two of the line's points. */
    tunnels?: { from: Point; to: Point }[];
  }[];
  /** Each station is a landmark on a line. */
  stations: { landmark: string; line: string }[];
}

export interface MapData {
  landmarks: Landmark[];
  river: River;
  districts: Districts;
  roads: Roads;
  rail: Rail;
}

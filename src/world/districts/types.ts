/** What `data/districts/<id>/plan.json` holds. Metres. Turns are in degrees, clockwise from north, as in `docs/props.md`. */
import type { BuildingStyle, Trade } from '../buildings/plot.ts';

export type Point = readonly [x: number, z: number];

/** Buildings along one side of a street. */
export interface Row {
  id: string;
  /** Id in `data/map/roads.json`. Distances run from its `from` node. */
  road: string;
  /** Looking along the road. */
  side: 'left' | 'right';
  from: number;
  to: number;
  style: [BuildingStyle, number][];
  seed: number;
  /** At the start and the end of the row: 0 smart, 1 run down. */
  wear: [number, number];
  /** Openings between the buildings, for alleys and gates. */
  gaps?: [number, number][];
  /** From the pavement to the front walls. */
  setback?: number;
  depth?: number;
  storeys?: number;
  /** Only buildings that a walkway can cross. */
  flat?: boolean;
  /** Nobody stops to look in its windows. */
  quiet?: boolean;
}

/** Buildings side by side on a straight line that is not one of the map's roads, such as a back street. */
export interface Terrace {
  id: string;
  /** The line that the front walls stand on, from left to right as seen from the street. */
  from: [number, number];
  to: [number, number];
  style: [BuildingStyle, number][];
  seed: number;
  /** 0 smart, 1 run down. */
  wear: number;
  depth?: number;
  storeys?: number;
}

/** One building placed by hand. */
export interface Single {
  id: string;
  style: BuildingStyle;
  /** Middle of the front wall. */
  x: number;
  z: number;
  /** Where the front looks. */
  faces: number;
  width: number;
  depth: number;
  seed: number;
  storeys?: number;
  wear?: number;
  trade?: Trade;
  sign?: string;
  shopfront?: boolean;
  /** Height of the ground floor, where the ground's own will not do. */
  y?: number;
}

export type Paving = 'asphalt-worn' | 'paving-slabs' | 'paving-granite' | 'block-paving' | 'granite-setts' | 'grass';

/** A convex piece of ground with a surface of its own. Later ones lie on earlier ones. */
export interface Zone {
  id: string;
  paving: Paving;
  /** Corners in order. */
  corners: [number, number][];
}

/** A wall that follows the ground. */
export interface Wall {
  from: [number, number];
  to: [number, number];
  height: number;
  finish: 'red-brick-old' | 'rubble-stone' | 'concrete-block' | 'corrugated-steel';
}

/**
 * A steel walkway from point to point. A point without a height lies on the roof below it, or on the
 * ground. Rails stand on both sides unless `open` names one.
 */
export interface Walkway {
  id: string;
  points: { x: number; z: number; y?: number }[];
  open?: ('left' | 'right')[];
}

/** An outside staircase of steel, from the ground up to the roof or walkway at its top. */
export interface Stairs {
  id: string;
  /** The foot of its first flight. */
  x: number;
  z: number;
  /** Which way the first flight climbs, in degrees clockwise from north. */
  faces: number;
  /** Height of its top landing. */
  top: number;
}

/** Steps up to a door, which `tools/districts/build.ts` works out. */
export interface Doorstep {
  /** Middle of the door, at the height of the floor. */
  x: number;
  y: number;
  z: number;
  /** Out of the door, a unit vector. */
  out: [number, number];
  width: number;
  /** From the pavement up to the floor. */
  rise: number;
}

/** Woods and hedges, which the builder turns into props. It leaves out what would stand in a road, a building or a reserved place. */
export interface Planting {
  /** Trees and bushes at random in any outline, about `spacing` apart. Numbers beside the props are their shares. */
  woods: { id: string; corners: Point[]; spacing: number; plants: [prop: string, share: number][] }[];
  /** `hedge-tall` or `hedge-low` along a line, or beside a road: `out` metres from its middle, to the right if positive. */
  hedges: {
    id: string;
    plant: string;
    line?: Point[];
    road?: { id: string; out: number; from?: number; to?: number };
    /** Trees that were left to grow in it. */
    trees?: { prop: string; every: number };
  }[];
  /** Outlines where nothing is planted: gates, fairways and views. */
  open: Point[][];
}

export type SpotKind = 'phone' | 'smoke' | 'sit' | 'window-shop' | 'chat' | 'busk' | 'shelter' | 'lean';

export interface Plan {
  /**
   * The rectangle that the district looks after. Street furniture in it counts for the district's marked places.
   * Without it, that is everything inside the district's border in `data/map/districts.json`.
   */
  area?: { minX: number; minZ: number; maxX: number; maxZ: number };
  /** The views that the district is judged by, each by day, in rain and at night. */
  views: { id: string; position: [number, number, number]; target: [number, number, number]; fov: number }[];
  /** A car park of five decks: where its corner is, which way the street runs from there, and the height of its floor. */
  carPark?: { x: number; z: number; heading: [number, number]; y: number };
  /** A stretch of a street under a glass roof, in metres along the road. */
  canopy?: { road: string; from: number; to: number };
  walls: Wall[];
  walkways: Walkway[];
  stairs: Stairs[];
  rows: Row[];
  terraces: Terrace[];
  singles: Single[];
  /** Convex places where a landmark of `landmarks.json` stands. Buildings and props keep out. */
  reserved: { id: string; corners: Point[] }[];
  /** Props by hand, as in `docs/props.md`. `tools/districts/build.ts` adds what stands in a doorway or in a wall to `clear`. */
  props: {
    clear: { x: number; z: number; radius: number; props?: string[] }[];
    add: { prop: string; x: number; z: number; turn: number; scale?: number }[];
  };
  /** Rows of parking bays on open ground. `share` of them have a car: a sixth if left out. Each car is a real one, so keep it low. */
  parking: { from: [number, number]; to: [number, number]; faces: number; share?: number }[];
  /** `on` puts one on the open top of the car park. */
  spawns: { id: string; x: number; z: number; faces: number; on?: 'car-park' }[];
  /**
   * Ways to walk that are not beside one of the map's roads, such as the pavements of a back street. Each end joins the
   * nearest pavement or earlier footpath within 12 m.
   */
  footpaths: { id: string; points: [number, number][]; width: number }[];
  activities: { kind: SpotKind; x: number; z: number; faces: number }[];
  /** Everything between the streets inside these outlines is paved with asphalt. */
  blocks: { id: string; corners: [number, number][] }[];
  zones: Zone[];
  planting: Partial<Planting>;
}

/** What the file holds. Everything may be left out. */
export type PlanFile = Partial<Omit<Plan, 'props'>> & { props?: Partial<Plan['props']> };

export function complete({ props, ...plan }: PlanFile): Plan {
  return {
    views: [], walls: [], walkways: [], stairs: [], rows: [], terraces: [], singles: [], reserved: [], parking: [], spawns: [], footpaths: [], activities: [], blocks: [], zones: [], planting: {},
    ...plan,
    props: { clear: [], add: [], ...props },
  };
}

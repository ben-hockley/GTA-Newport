/** Where people near the player can walk, and how they get round each other: Detour's navigation mesh and crowd. */
import { Crowd, type CrowdAgent, Detour, init, NavMesh, NavMeshParams, type NavMeshQuery, type QueryFilter, UnsignedCharArray } from 'recast-navigation';
import type { Vec3 } from '../../engine/contracts.ts';
import { Area, Flag, MAX_POLYS, MAX_TILES, ORIGIN, TILE, unpack } from './grid.ts';

const FILES = import.meta.glob<string>('../../../data/generated/crowd/*.bin', { query: '?url', import: 'default' });
const files = new Map(Object.entries(FILES).map(([path, load]) => [path.replace(/^.*\/|\.bin$/g, ''), load]));

/** Metres from the middle of a person to their side. */
export const RADIUS = 0.3;
/** How far from a wanted place the nearest place to walk may be. */
const REACH = { x: 1.6, y: 2, z: 1.6 };

const STRANGER = { x: 0.5, y: 0.8, z: 0.5 };

/** Where someone may go, as the number of a filter of the crowd. */
export const Way = {
  /** Pavements and crossings. */
  calm: 0,
  /** Everywhere. */
  free: 1,
  /** Everywhere, but off the road as soon as they can. */
  back: 2,
} as const;
export type WayName = keyof typeof Way;

/** Detour's flags to look ahead round corners, avoid and keep away from others, and straighten the way in two manners. */
const EVERYTHING = 1 | 2 | 4 | 8 | 16;

interface Loaded {
  column: number;
  row: number;
  refs: number[];
  ready: Promise<void>;
}

const CHUNK = TILE * 4;
/** Metres around a place that are loaded, and beyond which they go. */
const LOAD = 150;
const LEAVE = 220;
/** Metres from a coordinate to the nearest edge of a column or row. */
const away = (column: number, x: number): number => Math.max(column * CHUNK - x, x - (column + 1) * CHUNK, 0);

export class Navigation {
  readonly #mesh: NavMesh;
  readonly #query: NavMeshQuery;
  readonly crowd: Crowd;
  readonly #filters: Readonly<Record<WayName, QueryFilter>>;
  #stranger: CrowdAgent | undefined;
  readonly #chunks = new Map<string, Loaded>();

  static async load(agents: number): Promise<Navigation> {
    await init();
    return new Navigation(agents);
  }

  private constructor(agents: number) {
    this.#mesh = new NavMesh();
    this.#mesh.initTiled(NavMeshParams.create({ orig: { ...ORIGIN }, tileWidth: TILE, tileHeight: TILE, maxTiles: MAX_TILES, maxPolys: MAX_POLYS }));
    this.crowd = new Crowd(this.#mesh, { maxAgents: agents, maxAgentRadius: 1 });
    this.#query = this.crowd.navMeshQuery;
    const filter = (way: WayName, exclude: number, road: number): QueryFilter => {
      const each = this.crowd.getFilter(Way[way]);
      each.includeFlags = Flag.foot | Flag.road | Flag.crossing;
      each.excludeFlags = exclude;
      each.setAreaCost(Area.open, 1.6);
      each.setAreaCost(Area.paved, 1);
      each.setAreaCost(Area.crossing, 1);
      each.setAreaCost(Area.road, road);
      return each;
    };
    this.#filters = { calm: filter('calm', Flag.road, 1), free: filter('free', 0, 1.3), back: filter('back', 0, 8) };
    // Fewer guesses than Detour makes by itself: people are slow, and there are many of them.
    for (let i = 0; i < 4; i++) {
      const params = this.crowd.raw.getObstacleAvoidanceParams(i);
      params.adaptiveDivs = 5;
      params.adaptiveRings = 2;
      params.adaptiveDepth = i === 0 ? 1 : 2;
      params.velBias = 0.5;
      params.horizTime = 2;
      this.crowd.raw.setObstacleAvoidanceParams(i, params);
    }
  }

  /** Loads the parts of the map around a place, and lets go of those far away. Resolves when all are there. */
  async follow(x: number, z: number): Promise<void> {
    for (const [id, { column, row }] of this.#chunks) {
      if (away(column, x) > LEAVE || away(row, z) > LEAVE) this.#unload(id);
    }
    const loads: Promise<void>[] = [];
    for (let column = Math.floor((x - LOAD) / CHUNK); column * CHUNK < x + LOAD; column++) {
      for (let row = Math.floor((z - LOAD) / CHUNK); row * CHUNK < z + LOAD; row++) loads.push(this.#load(column, row));
    }
    await Promise.all(loads);
  }

  #load(column: number, row: number): Promise<void> {
    const id = `${String(column)},${String(row)}`;
    let loaded = this.#chunks.get(id);
    if (!loaded) {
      loaded = { column, row, refs: [], ready: Promise.resolve() };
      this.#chunks.set(id, loaded);
      loaded.ready = this.#fetch(id, loaded);
    }
    return loaded.ready;
  }

  async #fetch(id: string, loaded: Loaded): Promise<void> {
    const file = files.get(id);
    // Nobody walks there.
    if (!file) return;
    const response = await fetch(await file());
    if (!response.ok || !response.body) throw new Error(`Could not load where people walk: ${String(response.status)}`);
    const bytes = new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    // Gone again in the meantime.
    if (this.#chunks.get(id) !== loaded) return;
    for (const { data } of unpack(bytes)) {
      const array = new UnsignedCharArray();
      array.copy(data);
      loaded.refs.push(this.#mesh.addTile(array, Detour.DT_TILE_FREE_DATA, 0).tileRef);
    }
  }

  #unload(id: string): void {
    for (const ref of this.#chunks.get(id)?.refs ?? []) this.#mesh.removeTile(ref);
    this.#chunks.delete(id);
  }

  /** Someone who walks by themselves from now on. Undefined if there is nowhere to stand. */
  add(at: Readonly<Vec3>, way: WayName): CrowdAgent | undefined {
    const { success, nearestRef, nearestPoint } = this.#query.findNearestPoly(at, { filter: this.#filters[way], halfExtents: REACH });
    if (!success || !nearestRef) return undefined;
    const agent = this.crowd.addAgent(nearestPoint, {
      radius: RADIUS, height: 1.8, maxAcceleration: 5, maxSpeed: 1.4, collisionQueryRange: 3.2, pathOptimizationRange: 8, separationWeight: 1.2,
      updateFlags: EVERYTHING,
      obstacleAvoidanceType: 1, queryFilterType: Way[way],
    });
    return agent.agentIndex < 0 ? undefined : agent;
  }

  /** Puts someone in everyone's way who goes where they like: the player. Undefined takes them out again. */
  stand(at: Readonly<Vec3> | undefined): void {
    let agent = this.#stranger;
    // The mesh holds an agent back at walls and edges, and the player climbs.
    if (agent && (!at || Math.hypot(agent.raw.get_npos(0) - at.x, agent.raw.get_npos(2) - at.z) > 0.6)) {
      this.crowd.removeAgent(agent);
      agent = undefined;
    }
    if (at && !agent) {
      const { success, nearestRef, nearestPoint } = this.#query.findNearestPoly(at, { filter: this.#filters.free, halfExtents: STRANGER });
      // On a roof or in a hole nobody minds them.
      if (success && nearestRef) {
        agent = this.crowd.addAgent(nearestPoint, { radius: RADIUS + 0.1, height: 1.8, maxAcceleration: 0, maxSpeed: 0, collisionQueryRange: 1, pathOptimizationRange: 1, separationWeight: 0, updateFlags: 0, queryFilterType: Way.free });
        if (agent.agentIndex < 0) agent = undefined;
      }
    }
    this.#stranger = agent;
    if (!agent || !at) return;
    agent.raw.set_npos(0, at.x);
    agent.raw.set_npos(2, at.z);
  }

  remove(agent: CrowdAgent): void {
    this.crowd.removeAgent(agent);
  }

  /** Sends someone somewhere. Returns false if nobody can stand there. */
  go(agent: CrowdAgent, to: Readonly<Vec3>, way: WayName): boolean {
    const { success, nearestRef, nearestPoint } = this.#query.findNearestPoly(to, { filter: this.#filters[way], halfExtents: REACH });
    if (!success || !nearestRef) return false;
    return this.crowd.raw.requestMoveTarget(agent.agentIndex, nearestRef, [nearestPoint.x, nearestPoint.y, nearestPoint.z]);
  }

  /** The nearest place to stand, if there is one. */
  nearest(at: Readonly<Vec3>, way: WayName): Vec3 | undefined {
    const { success, nearestRef, nearestPoint } = this.#query.findNearestPoly(at, { filter: this.#filters[way], halfExtents: REACH });
    return success && nearestRef ? nearestPoint : undefined;
  }

  /** Moves something along the ground, and stops it at walls. Changes `at`. For the few whom a clip or a blow moves. */
  slide(at: Vec3, to: Readonly<Vec3>): void {
    const start = this.#query.findNearestPoly(at, { filter: this.#filters.free, halfExtents: REACH });
    if (!start.success || !start.nearestRef) return;
    const { success, resultPosition, visited } = this.#query.moveAlongSurface(start.nearestRef, at, to, { filter: this.#filters.free, maxVisitedSize: 16 });
    const last = visited.at(-1);
    if (!success || last === undefined) return;
    at.x = resultPosition.x;
    at.z = resultPosition.z;
    const height = this.#query.getPolyHeight(last, resultPosition);
    if (height.success) at.y = height.height;
  }

  step(dt: number): void {
    this.crowd.update(dt);
  }

  dispose(): void {
    // Parts of the map that are still on their way must not be added to a mesh that is gone.
    this.#chunks.clear();
    this.crowd.destroy();
    this.#mesh.destroy();
  }
}


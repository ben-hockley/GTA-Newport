import type { Collider } from '@dimforge/rapier3d-compat';
import type { StreamedChunk, World } from '../../engine/contracts.ts';
import type { Plot } from '../buildings/plot.ts';
import type { Focus } from './focus.ts';
import { type Area, chunkIndex, distanceToArea } from './grid.ts';
import { addGroup, type SolidGroup, solidGroups } from './shapes.ts';
import type { BuildQueue } from './workers.ts';

/** Chunks this near are solid, and those this far away are let go, in metres. */
export const SOLID_REACH = 200;
export const SOLID_LEAVE = 290;
/** Milliseconds per step for making and removing colliders. */
const STEP_MS = 1.2;
/** Solid ground goes before anything that is only seen. */
const FIRST = -1000;

/** Takes back what a source made for a chunk. */
export type Unload = () => void;

/** Anything else that comes and goes with a chunk, such as its navigation data or a district's own props. */
export interface ChunkSource {
  /** The chunk is not announced to the game until this has finished. Keep it short, or do it in a worker. */
  load(chunk: StreamedChunk): Unload | undefined | Promise<Unload | undefined>;
}

type State = 'out' | 'shaping' | 'adding' | 'waiting' | 'stepped' | 'in' | 'removing';

class SolidChunk {
  state: State = 'out';
  readonly chunk: StreamedChunk;
  readonly area: Area;
  readonly plots: readonly Plot[];
  readonly colliders: Collider[] = [];
  /** What its buildings are solid like, once a worker has found out. Small, so it is kept. */
  groups: readonly SolidGroup[] | undefined;
  asked = false;
  readonly unloads: Unload[] = [];
  /** Sources that have not finished. */
  pending = 0;

  constructor(chunk: StreamedChunk, plots: readonly Plot[]) {
    this.chunk = chunk;
    this.plots = plots;
    this.area = { minX: chunk.minX, minZ: chunk.minZ, maxX: chunk.minX + chunk.size, maxZ: chunk.minZ + chunk.size };
  }
}

/** Makes chunks solid around the player, a little in each step, and tells the game about it. */
export class Solids {
  readonly #world: Pick<World, 'events' | 'physics'>;
  readonly #queue: Pick<BuildQueue, 'add'>;
  readonly #chunks: readonly SolidChunk[];
  readonly #sources: readonly ChunkSource[];
  readonly #onError: (error: unknown) => void;
  /** Chunks that something has to be done for. */
  #active = 0;

  constructor(world: Pick<World, 'events' | 'physics'>, queue: Pick<BuildQueue, 'add'>, chunks: readonly StreamedChunk[], plots: readonly (readonly Plot[])[], sources: readonly ChunkSource[], onError: (error: unknown) => void) {
    this.#world = world;
    this.#queue = queue;
    this.#sources = sources;
    this.#onError = onError;
    this.#chunks = chunks.map((chunk, i) => new SolidChunk(chunk, plots[i] ?? []));
  }

  /** Whether the chunk at a place has its colliders and has been announced. */
  has(x: number, z: number): boolean {
    return this.#chunks[chunkIndex(x, z)]?.state === 'in';
  }

  get count(): number {
    return this.#chunks.reduce((sum, { state }) => sum + (state === 'in' ? 1 : 0), 0);
  }

  /** Once per step, before the physics world moves on. */
  update(focus: Focus): void {
    const end = performance.now() + STEP_MS;
    this.#active = 0;
    this.#announce(focus);
    for (const own of this.#chunks) this.#plan(own, focus);
    if (this.#active === 0) return;
    // Under the player's feet nothing may be missing, whatever that costs.
    const here = this.#chunks[chunkIndex(focus.x, focus.z)];
    if (here?.state === 'shaping' || here?.state === 'adding') this.#add(here, Infinity);
    while (performance.now() < end) {
      let next: SolidChunk | undefined;
      let nearest = Infinity;
      for (const own of this.#chunks) {
        if (own.state !== 'adding' && own.state !== 'removing') continue;
        const urgency = own.state === 'adding' ? focus.urgency(own.area) : 1e6;
        if (urgency < nearest) [next, nearest] = [own, urgency];
      }
      if (!next) return;
      if (next.state === 'adding') this.#add(next, end);
      else this.#remove(next, end);
    }
  }

  /** Makes everything near solid at once. What sources are still loading is not waited for. */
  finish(focus: Focus): void {
    for (const own of this.#chunks) {
      this.#plan(own, focus);
      if (own.state === 'shaping' || own.state === 'adding') this.#add(own, Infinity);
    }
  }

  /**
   * One chunk in each step, because everything that listens does its work at once. The physics world has seen
   * the colliders by now, so whoever hears this can cast rays at them.
   */
  #announce(focus: Focus): void {
    let next: SolidChunk | undefined;
    let nearest = Infinity;
    for (const own of this.#chunks) {
      if (own.state !== 'stepped') continue;
      const urgency = focus.urgency(own.area);
      if (!next || urgency < nearest) [next, nearest] = [own, urgency];
    }
    if (!next) return;
    next.state = 'in';
    this.#world.events.emit('chunkLoaded', { chunk: next.chunk });
  }

  #shape(own: SolidChunk, focus: Focus): void {
    own.state = 'shaping';
    if (own.plots.length === 0) own.groups = [];
    if (own.groups || own.asked) return;
    own.asked = true;
    this.#queue.add({
      priority: FIRST + focus.urgency(own.area),
      run: async (builder) => {
        try {
          const groups = await builder.solids(own.plots);
          own.groups ??= groups;
        } finally {
          own.asked = false;
        }
      },
    });
  }

  #plan(own: SolidChunk, focus: Focus): void {
    const { state, area } = own;
    if (state === 'waiting' && own.pending === 0) own.state = 'stepped';
    else if (state === 'out') {
      if (focus.nearest(area) < SOLID_REACH) this.#shape(own, focus);
    } else if (state === 'shaping') {
      if (own.groups) own.state = 'adding';
    } else if (state === 'in' && distanceToArea(area, focus.x, focus.z) > SOLID_LEAVE && focus.nearest(area) > SOLID_LEAVE) {
      this.#world.events.emit('chunkUnloaded', { chunk: own.chunk });
      this.#letGo(own);
      own.state = 'removing';
    }
    if (own.state !== 'out' && own.state !== 'in') this.#active++;
  }

  #add(own: SolidChunk, end: number): void {
    own.groups ??= solidGroups(own.plots);
    own.state = 'adding';
    for (let group = own.groups[own.colliders.length]; group; group = own.groups[own.colliders.length]) {
      own.colliders.push(addGroup(this.#world.physics, group));
      if (performance.now() >= end) return;
    }
    own.state = 'waiting';
    for (const source of this.#sources) {
      own.pending++;
      Promise.resolve()
        .then(() => source.load(own.chunk))
        .then((unload) => {
          if (unload) own.unloads.push(unload);
        })
        .catch(this.#onError)
        .finally(() => {
          own.pending--;
        });
    }
  }

  #remove(own: SolidChunk, end: number): void {
    for (let collider = own.colliders.pop(); collider; collider = own.colliders.pop()) {
      this.#world.physics.removeCollider(collider, false);
      if (performance.now() >= end) return;
    }
    own.state = 'out';
  }

  #letGo(own: SolidChunk): void {
    for (const unload of own.unloads) unload();
    own.unloads.length = 0;
  }

  dispose(): void {
    for (const own of this.#chunks) {
      this.#letGo(own);
      this.#remove(own, Infinity);
    }
  }
}

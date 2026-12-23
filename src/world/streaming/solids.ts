import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { StreamedChunk, World } from '../../engine/contracts.ts';
import { addBuildings } from '../buildings/collision.ts';
import type { Plot } from '../buildings/plot.ts';
import type { Focus } from './focus.ts';
import { type Area, chunkIndex, distanceToArea } from './grid.ts';

/** Chunks this near are solid, and those this far away are let go, in metres. */
export const SOLID_REACH = 200;
export const SOLID_LEAVE = 290;
/** Milliseconds per step for making and removing colliders. */
const STEP_MS = 1.2;

/** Takes back what a source made for a chunk. */
export type Unload = () => void;

/** Anything else that comes and goes with a chunk, such as its navigation data or a district's own props. */
export interface ChunkSource {
  /** The chunk is not announced to the game until this has finished. Keep it short, or do it in a worker. */
  load(chunk: StreamedChunk): Unload | undefined | Promise<Unload | undefined>;
}

type State = 'out' | 'adding' | 'waiting' | 'stepped' | 'in' | 'removing';

class SolidChunk {
  state: State = 'out';
  readonly chunk: StreamedChunk;
  readonly area: Area;
  readonly plots: readonly Plot[];
  readonly bodies: RigidBody[] = [];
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
  readonly #chunks: readonly SolidChunk[];
  readonly #sources: readonly ChunkSource[];
  readonly #onError: (error: unknown) => void;
  /** Chunks that something has to be done for. */
  #active = 0;

  constructor(world: Pick<World, 'events' | 'physics'>, chunks: readonly StreamedChunk[], plots: readonly (readonly Plot[])[], sources: readonly ChunkSource[], onError: (error: unknown) => void) {
    this.#world = world;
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
    for (const own of this.#chunks) this.#plan(own, focus);
    if (this.#active === 0) return;
    // Under the player's feet nothing may be missing, whatever that costs.
    const here = this.#chunks[chunkIndex(focus.x, focus.z)];
    if (here?.state === 'adding') this.#add(here, Infinity);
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
      if (own.state === 'adding') this.#add(own, Infinity);
    }
  }

  #plan(own: SolidChunk, focus: Focus): void {
    const { state, area } = own;
    if (state === 'stepped') {
      // The physics world has seen the colliders by now, so whoever hears this can cast rays at them.
      own.state = 'in';
      this.#world.events.emit('chunkLoaded', { chunk: own.chunk });
    } else if (state === 'waiting' && own.pending === 0) own.state = 'stepped';
    else if (state === 'out') {
      if (focus.nearest(area) < SOLID_REACH) own.state = 'adding';
    } else if (state === 'in' && distanceToArea(area, focus.x, focus.z) > SOLID_LEAVE && focus.nearest(area) > SOLID_LEAVE) {
      this.#world.events.emit('chunkUnloaded', { chunk: own.chunk });
      this.#letGo(own);
      own.state = 'removing';
    }
    if (own.state !== 'out' && own.state !== 'in') this.#active++;
  }

  #add(own: SolidChunk, end: number): void {
    while (own.bodies.length < own.plots.length) {
      const plot = own.plots[own.bodies.length];
      if (plot) own.bodies.push(addBuildings(this.#world.physics, [plot]));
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
    for (let body = own.bodies.pop(); body; body = own.bodies.pop()) {
      this.#world.physics.removeRigidBody(body);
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

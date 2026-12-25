/**
 * For other code in `src/world/`, such as districts: hands over what stands on the map, and the game
 * loads it when the player comes near. Read `docs/streaming.md` first.
 */
import type { Plot } from '../buildings/plot.ts';
import type { ChunkSource } from './solids.ts';
import type { Streamer, StreamStats } from './streamer.ts';

export type { ChunkSource, Unload } from './solids.ts';
export type { StreamStats } from './streamer.ts';

/** Further than this from what is loaded, in metres, `arrive` loads the new place first. */
const JUMP = 60;

class Streaming {
  #plots: Plot[] = [];
  #sources: ChunkSource[] = [];
  #others: ((x: number, z: number) => Promise<unknown>)[] = [];
  #streamer: Streamer | undefined;
  #started = false;

  /** Adds ordinary buildings. Call it in a system's `init`, with an order below `STREAMING_ORDER`. */
  addBuildings(plots: readonly Plot[]): void {
    this.#open();
    for (const plot of plots) this.#plots.push(plot);
  }

  /** Adds something that comes and goes with every chunk. Call it as `addBuildings`. */
  addSource(source: ChunkSource): void {
    this.#open();
    this.#sources.push(source);
  }

  /** Adds something else that `arrive` waits for. Call it as `addBuildings`. */
  addArrival(load: (x: number, z: number) => Promise<unknown>): void {
    this.#open();
    this.#others.push(load);
  }

  #open(): void {
    if (this.#started) throw new Error('The world is loading already. Add things in the init of a system that runs before world/streaming.');
  }

  /** For the streaming system only. */
  start(): { plots: readonly Plot[]; sources: readonly ChunkSource[] } {
    this.#open();
    this.#started = true;
    return { plots: this.#plots, sources: this.#sources };
  }

  /** For the streaming system only. */
  run(streamer: Streamer | undefined): void {
    this.#streamer = streamer;
    if (streamer) return;
    this.#started = false;
    this.#plots = [];
    this.#sources = [];
    this.#others = [];
  }

  /** Resolves when everything around a place is there. Does nothing if the camera is near it already. */
  async arrive(x: number, z: number): Promise<void> {
    const streamer = this.#streamer;
    if (!streamer) return;
    const far = Math.hypot(x - streamer.eye.x, z - streamer.eye.z) > JUMP;
    await Promise.all([far ? streamer.arrive(x, z) : undefined, ...this.#others.map((load) => load(x, z))]);
  }

  /** Whether a place is solid, and its buildings are on screen in enough detail to drive past. */
  loaded(x: number, z: number): boolean {
    return this.#streamer !== undefined && this.#streamer.solids.has(x, z) && this.#streamer.shows(x, z);
  }

  /** What is loaded now, or undefined before the game starts. */
  get stats(): StreamStats | undefined {
    return this.#streamer?.stats;
  }
}

export const streaming = new Streaming();

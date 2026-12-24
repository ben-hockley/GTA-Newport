import type { Object3D } from 'three/webgpu';
import type { World } from '../../engine/contracts.ts';
import type { Plot } from '../buildings/plot.ts';
import { FarBlock } from './far-block.ts';
import { Focus } from './focus.ts';
import { allChunks, chunkIndex, COLUMNS, FAR_CHUNKS } from './grid.ts';
import { Looks } from './looks.ts';
import { Pieces } from './pieces.ts';
import { Samples } from './samples.ts';
import { type ChunkSource, Solids } from './solids.ts';
import { Uploads } from './uploads.ts';
import { ChunkView, FADE } from './view.ts';
import { type Builder, BuildQueue } from './workers.ts';

/** Memory for the meshes of buildings, in bytes, by graphics preset. What is on screen may take more. */
export const MESH_MEMORY = { low: 100e6, medium: 150e6, high: 220e6 } as const;

/** After `arrive`, the camera is there once it is this near, in metres. If it does not come within this many frames, it never will. */
const ARRIVED = 40;
const PATIENCE = 60;

export interface StreamStats {
  /** Megabytes of meshes on the graphics card. */
  meshMB: number;
  /** Meshes that are being built, or wait for it. */
  building: number;
  /** Meshes that wait for the graphics card. */
  uploading: number;
  solidChunks: number;
}

export interface StreamerParts {
  world: Pick<World, 'events' | 'physics' | 'settings'>;
  builders: readonly Builder[];
  materials: ConstructorParameters<typeof Looks>[0];
  plots: readonly Plot[];
  sources: readonly ChunkSource[];
  onError?: (error: unknown) => void;
}

/** Loads and shows the map around a camera, and makes it solid around the player. */
export class Streamer {
  readonly object: Object3D;
  /** The camera. */
  readonly eye = new Focus();
  /** The player, or the camera while there is none. */
  readonly body = new Focus();
  readonly solids: Solids;
  readonly #pieces: Pieces;
  readonly #looks: Looks;
  readonly #uploads = new Uploads();
  readonly #samples = new Samples();
  readonly #queue: BuildQueue;
  readonly #views = new Map<number, ChunkView>();
  readonly #far: FarBlock[] = [];
  readonly #settings: World['settings'];
  #frame = 0;
  /** Where `arrive` has loaded or is loading. Until the camera gets there, its old place does not count. */
  #target: { x: number; z: number; frames: number } | undefined;
  #arriving = 0;

  constructor({ world, builders, materials, plots, sources, onError = console.error }: StreamerParts) {
    this.#settings = world.settings;
    this.#looks = new Looks(materials);
    this.#queue = new BuildQueue(builders, onError);
    this.#pieces = new Pieces(this.#queue, this.#looks, this.#uploads);
    this.object = this.#pieces.group;
    const chunks = allChunks();
    const byChunk: Plot[][] = chunks.map(() => []);
    for (const plot of plots) byChunk[chunkIndex(plot.x, plot.z)]?.push(plot);
    const blocks = new Map<string, { view: ChunkView; plots: readonly Plot[] }[]>();
    chunks.forEach((chunk, i) => {
      const own = byChunk[i] ?? [];
      if (own.length === 0) return;
      const view = new ChunkView(this.#pieces, chunk, own);
      this.#views.set(i, view);
      const key = [i % COLUMNS, Math.floor(i / COLUMNS)].map((at) => Math.floor(at / FAR_CHUNKS)).join();
      const block = blocks.get(key);
      if (block) block.push({ view, plots: own });
      else blocks.set(key, [{ view, plots: own }]);
    });
    for (const block of blocks.values()) this.#far.push(new FarBlock(this.#pieces, block));
    this.solids = new Solids(world, this.#queue, chunks, byChunk, sources, onError);
  }

  get stats(): StreamStats {
    return { meshMB: this.#pieces.bytes / 1e6, building: this.#queue.size, uploading: this.#uploads.size, solidChunks: this.solids.count };
  }

  /** Whether the buildings at a place can be seen in enough detail to drive past, or there are none. */
  shows(x: number, z: number): boolean {
    return this.#views.get(chunkIndex(x, z))?.own ?? true;
  }

  /** Loads every material, so that none has to be made ready during play. */
  async prepare(): Promise<void> {
    await this.#samples.load(this.#looks);
    this.object.add(this.#samples.group);
  }

  /** Once per frame, before it is drawn. */
  update(x: number, z: number, dt: number): void {
    this.#samples.update();
    if (this.#arriving > 0 || this.#awaits(x, z)) return;
    this.eye.move(x, z, dt);
    this.#uploads.update();
    this.#show(dt);
    this.#queue.pump();
  }

  #awaits(x: number, z: number): boolean {
    const target = this.#target;
    if (!target) return false;
    if (Math.hypot(x - target.x, z - target.z) > ARRIVED && --target.frames > 0) return true;
    this.#target = undefined;
    return false;
  }

  /** Once per step. */
  step(x: number, z: number, dt: number): void {
    this.body.move(x, z, dt);
    this.solids.update(this.body);
  }

  #show(dt: number): void {
    const frame = ++this.#frame;
    for (const view of this.#views.values()) view.update(this.eye, dt, frame);
    for (const block of this.#far) block.update(frame);
    this.#pieces.trim(MESH_MEMORY[this.#settings.graphics.preset], frame);
  }

  /** Loads all that a place needs, for the start of the game or a jump. The next frame is a slow one. */
  async arrive(x: number, z: number): Promise<void> {
    this.eye.move(x, z, 0);
    this.eye.vx = this.eye.vz = 0;
    this.#target = { x, z, frames: PATIENCE };
    this.#arriving++;
    try {
      do {
        // Three times, because one change may have to end before the next can begin.
        for (let i = 0; i < 3; i++) this.#show(FADE);
        await this.#queue.idle();
        this.#uploads.rush();
        for (let i = 0; i < 3; i++) this.#show(FADE);
      } while (this.#queue.size > 0);
    } finally {
      this.#arriving--;
    }
  }

  dispose(): void {
    this.solids.dispose();
    this.#samples.dispose();
    this.#pieces.dispose();
    this.#looks.dispose();
    this.#queue.dispose();
  }
}

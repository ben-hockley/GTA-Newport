import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { streaming } from './index.ts';
import type { Streamer } from './streamer.ts';

/** Systems that add buildings or sources need a lower order than this. */
export const STREAMING_ORDER = SystemOrder.world + 90;

/** Loads the world around the camera, and makes it solid around the player. */
class Streaming implements System {
  #world: World | undefined;
  #streamer: Streamer | undefined;
  #dispose: (() => void) | undefined;

  async init(world: World): Promise<void> {
    this.#world = world;
    // Loaded here because it brings in part of three.js.
    const { startStreamer } = await import('./start.ts');
    const { streamer, dispose } = await startStreamer(world, streaming.start());
    this.#streamer = streamer;
    this.#dispose = dispose;
    world.scene.add(streamer.object);
    const { position } = world.camera.camera;
    await streamer.arrive(position.x, position.z);
    this.#follow(0);
    streamer.solids.finish(streamer.body);
    streaming.run(streamer);
  }

  fixedUpdate(dt: number): void {
    this.#follow(dt);
  }

  /** Follows the player, or the camera until there is one. */
  #follow(dt: number): void {
    const world = this.#world;
    if (!world) return;
    const at = world.get(world.player, 'transform')?.position ?? world.camera.camera.position;
    if (dt === 0) this.#streamer?.body.move(at.x, at.z, 0);
    else this.#streamer?.step(at.x, at.z, dt);
  }

  update(dt: number): void {
    const position = this.#world?.camera.camera.position;
    if (position) this.#streamer?.update(position.x, position.z, dt);
  }

  dispose(): void {
    this.#dispose?.();
    streaming.run(undefined);
  }
}

systems.register({ id: 'world/streaming', order: STREAMING_ORDER, create: () => new Streaming() });

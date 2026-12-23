import type { System, World } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { lamps } from '../../engine/lamps.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { clock } from '../sky/clock.ts';
import { currentSky } from '../sky/sky.system.ts';
import type { Picture } from './picture.ts';
import { readSwitches } from './quality.ts';

/** Lights the scene and turns it into the finished picture. See docs/lighting.md. */
class PictureSystem implements System {
  #picture: Picture | undefined;
  #stop: (() => void)[] = [];
  #elapsed = 0;

  async init(world: World): Promise<void> {
    const sky = currentSky();
    if (!sky) throw new Error('render/sky must start first');
    // Loaded here so that importing this file stays quick: it brings in most of three.js.
    const { Picture } = await import('./picture.ts');
    const hit = new CastHit();
    const groups = queryGroups('static');
    const picture = new Picture({
      renderer: graphics.renderer,
      scene: world.scene,
      sky,
      clock,
      cast: (origin, direction, reach, into) => {
        if (!castRay(world.physics, origin, direction, reach, groups, hit)) return false;
        into.distance = hit.distance;
        into.normal.x = hit.normal.x;
        into.normal.y = hit.normal.y;
        into.normal.z = hit.normal.z;
        return true;
      },
      lamps: lamps.all,
      settings: world.settings,
      adjust: readSwitches(new URLSearchParams(window.location.search)),
    });
    this.#picture = picture;
    this.#stop = [
      world.events.on('chunkLoaded', ({ chunk }) => {
        picture.lighting.addChunk(chunk);
        picture.prepare();
      }),
      world.events.on('chunkUnloaded', ({ chunk }) => {
        picture.lighting.removeChunk(chunk.id);
      }),
      graphics.setDraw(() => {
        picture.draw(world.camera.camera, this.#elapsed);
        this.#elapsed = 0;
      }),
    ];
  }

  update(dt: number): void {
    this.#elapsed += dt;
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#picture?.dispose();
    this.#picture = undefined;
  }
}

// After the sky, which it follows.
systems.register({ id: 'render/pipeline', order: SystemOrder.render + 20, create: () => new PictureSystem() });

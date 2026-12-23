import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { animators } from './crowd.ts';

/** Poses everyone in `animators` once a frame, after they have moved. */
class CharacterAnimation implements System {
  #world: World | undefined;

  init(world: World): void {
    this.#world = world;
  }

  update(dt: number): void {
    if (this.#world && animators.size > 0) animators.update(dt, this.#world.camera.camera);
  }

  dispose(): void {
    this.#world = undefined;
  }
}

systems.register({ id: 'characters/animation', order: SystemOrder.animation, create: () => new CharacterAnimation() });

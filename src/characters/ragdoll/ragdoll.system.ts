import type { System, World } from '../../engine/contracts.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import type { Falls } from './falls.ts';

let falls: Falls | undefined;

/** Moves everyone who is off their feet. */
class RagdollMotion implements System {
  #stop: (() => void) | undefined;

  async init(world: World): Promise<void> {
    // Loaded here so that importing this file stays quick: it brings in most of three.js.
    const { Falls } = await import('./falls.ts');
    const own = new Falls(world);
    falls = own;
    ragdolls.provide(own);
    this.#stop = world.events.on('chunkUnloaded', ({ chunk }) => {
      own.unload(chunk);
    });
  }

  fixedUpdate(dt: number): void {
    falls?.step(dt);
  }

  update(dt: number, alpha: number): void {
    falls?.update(dt, alpha);
  }

  dispose(): void {
    this.#stop?.();
    ragdolls.provide(undefined);
    falls?.dispose();
    falls = undefined;
  }
}

/** Notes where the physics step has taken them. */
class RagdollResults implements System {
  init(): void {
    // The other system has made them.
  }

  fixedUpdate(dt: number): void {
    falls?.settle(dt);
  }

  dispose(): void {
    // The other system owns them.
  }
}

// Before the player, whose camera follows where they are drawn.
systems.register({ id: 'characters/ragdoll', order: SystemOrder.characters - 5, create: () => new RagdollMotion() });
systems.register({ id: 'characters/ragdoll-results', order: SystemOrder.physics + 12, create: () => new RagdollResults() });

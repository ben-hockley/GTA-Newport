import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { addGround } from './collision.ts';
import { loadTerrain } from './load.ts';
import { createQuayWalls } from './quay-wall.ts';

/** The solid ground. Starts early, so that other systems can stand things on it. */
class Ground implements System {
  #world: World | undefined;
  #body: RigidBody | undefined;

  async init(world: World): Promise<void> {
    const { near, quays } = await loadTerrain();
    const walls = createQuayWalls(quays);
    this.#world = world;
    this.#body = addGround(world.physics, near, walls);
    walls.dispose();
  }

  dispose(): void {
    if (this.#body) this.#world?.physics.removeRigidBody(this.#body);
  }
}

systems.register({ id: 'world/ground', order: SystemOrder.world, create: () => new Ground() });

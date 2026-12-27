/** What moves by the river: boats on the tide. See docs/riverfront.md. */
import type { System, World } from '../../../engine/contracts.ts';
import { SystemOrder, systems } from '../../../engine/registry.ts';
import { waterState } from '../../water/state.ts';
import { loadTerrain } from '../../terrain/load.ts';
import { BridgeLooks } from '../transporter/looks.ts';
import { Moorings } from './moorings.ts';

class Riverfront implements System {
  #world: World | undefined;
  #looks: BridgeLooks | undefined;
  #moorings: Moorings | undefined;
  #seconds = 0;

  async init(world: World): Promise<void> {
    this.#world = world;
    this.#looks = new BridgeLooks();
    this.#moorings = await Moorings.make(world.physics, (await loadTerrain()).near, this.#looks);
    world.scene.add(this.#moorings.object);
  }

  fixedUpdate(): void {
    this.#moorings?.fixedUpdate(waterState.level.value);
  }

  update(dt: number): void {
    if (!this.#world) return;
    this.#seconds += dt;
    this.#moorings?.update(this.#world.camera.camera.position, waterState.level.value, this.#seconds);
  }

  dispose(): void {
    this.#moorings?.dispose();
    this.#looks?.dispose();
  }
}

systems.register({ id: 'world/landmarks/riverfront', order: SystemOrder.world + 55, create: () => new Riverfront() });

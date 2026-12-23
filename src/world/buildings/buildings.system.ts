import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';

/** Lights the windows by the game's clock. The buildings themselves come from the districts. */
class BuildingLights implements System {
  #stop: (() => void)[] = [];

  async init({ events }: World): Promise<void> {
    // Loaded here because it brings in part of three.js.
    const { setBuildingHour, windowLight } = await import('./night.ts');
    this.#stop = [
      events.on('timeChanged', ({ hours }) => {
        setBuildingHour(hours);
      }),
      events.on('weatherChanged', ({ wetness }) => {
        windowLight.wetness.value = wetness;
      }),
    ];
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
  }
}

systems.register({ id: 'world/buildings', order: SystemOrder.world + 20, create: () => new BuildingLights() });

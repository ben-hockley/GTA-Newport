import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { witnesses } from '../../engine/witnesses.ts';
import { perception } from './perception.ts';

class Senses implements System {
  #stop: (() => void) | undefined;

  init(world: World): void {
    this.#stop = perception.start(world);
    witnesses.provide(perception);
  }

  fixedUpdate(dt: number): void {
    perception.step(dt);
  }

  dispose(): void {
    witnesses.provide(undefined);
    this.#stop?.();
  }
}

systems.register({ id: 'ai/perception', order: SystemOrder.ai, create: () => new Senses() });

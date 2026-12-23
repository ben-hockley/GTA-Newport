import type { System } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { materials } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import type { MaterialLibrary } from './source.ts';

/** Supplies `materials`. Runs before everything that builds the world. Loads nothing until asked. */
class MaterialsSystem implements System {
  #library: MaterialLibrary | undefined;

  async init(): Promise<void> {
    // Loaded here so that importing this file stays quick: it brings in most of three.js.
    const { MaterialLibrary } = await import('./source.ts');
    this.#library = new MaterialLibrary(graphics.renderer);
    materials.provide(this.#library);
  }

  dispose(): void {
    materials.provide(undefined);
    this.#library?.dispose();
  }
}

systems.register({
  id: 'render/materials',
  order: SystemOrder.input + 10,
  create: () => new MaterialsSystem(),
});

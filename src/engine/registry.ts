/// <reference types="vite/client" />
/**
 * Where systems register themselves, so that adding one needs no edit to a shared file.
 *
 * Put the system in a file ending in `.system.ts`, anywhere under `src/`:
 *
 *     systems.register({
 *       id: 'vehicles/physics',
 *       order: SystemOrder.vehicles,
 *       create: () => new VehiclePhysics(),
 *     });
 *
 * The game finds every such file by itself. A `/dev/` page that needs only some systems imports
 * their files instead of calling `loadSystems`.
 *
 * Changing this file needs a pull request labelled `contract-change`. See AGENTS.md.
 */
import type { System } from './contracts.ts';

/**
 * Starting points for `SystemDefinition.order`. Lower runs first, in `init`, `fixedUpdate` and
 * `update` alike. Add a small number to run later within a group: `SystemOrder.ai + 10`.
 */
export const SystemOrder = {
  input: 0,
  /** Time, weather and streaming. */
  world: 100,
  /** Decides what characters and vehicles should do. */
  ai: 200,
  characters: 300,
  vehicles: 400,
  /** Steps the physics world, after everything above has applied its forces. */
  physics: 500,
  /** Reacts to the results of the step: hits, damage, crimes and money. */
  gameplay: 600,
  animation: 700,
  camera: 800,
  audio: 900,
  render: 1000,
  ui: 1100,
} as const;

export interface SystemDefinition {
  /** Unique. The folder and name, for example `vehicles/physics`. */
  readonly id: string;
  /** See `SystemOrder`. Systems with the same order run in order of id. */
  readonly order: number;
  readonly create: () => System;
}

export class SystemRegistry {
  readonly #definitions = new Map<string, SystemDefinition>();

  register(definition: SystemDefinition): void {
    const { id, order } = definition;
    if (this.#definitions.has(id)) throw new Error(`System "${id}" is already registered`);
    if (!Number.isFinite(order)) throw new Error(`System "${id}" needs a finite order`);
    this.#definitions.set(id, definition);
  }

  /** The registered systems in the order they run, whatever order they were registered in. */
  list(): SystemDefinition[] {
    return [...this.#definitions.values()].sort(
      (a, b) => a.order - b.order || (a.id < b.id ? -1 : 1),
    );
  }
}

/** The game's systems. */
export const systems = new SystemRegistry();

/** Imports every `*.system.ts` file under `src/`, which registers the systems in them. */
export async function loadSystems(): Promise<void> {
  const files = import.meta.glob('../**/*.system.ts');
  await Promise.all(Object.values(files).map((load) => load()));
}

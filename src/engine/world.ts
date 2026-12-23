import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import type { Scene } from 'three/webgpu';
import type {
  CameraRig,
  Components,
  EntityId,
  InputState,
  Settings,
  World,
} from './contracts.ts';
import { EventBus } from './events.ts';

type Stores = { readonly [K in keyof Components]: Map<EntityId, Components[K]> };

export interface WorldParts {
  readonly input: InputState;
  readonly camera: CameraRig;
  readonly settings: Settings;
  readonly scene: Scene;
  readonly physics: PhysicsWorld;
}

export class GameWorld implements World {
  readonly events = new EventBus();
  readonly input: InputState;
  readonly camera: CameraRig;
  readonly settings: Settings;
  readonly scene: Scene;
  readonly physics: PhysicsWorld;
  readonly player: EntityId;

  #lastId = 0;
  readonly #entities = new Set<EntityId>();
  readonly #stores: Stores = {
    transform: new Map(),
    damageable: new Map(),
    interactable: new Map(),
    drivable: new Map(),
    mapMarker: new Map(),
  };

  constructor(parts: WorldParts) {
    this.input = parts.input;
    this.camera = parts.camera;
    this.settings = parts.settings;
    this.scene = parts.scene;
    this.physics = parts.physics;
    this.player = this.createEntity();
  }

  get entityCount(): number {
    return this.#entities.size;
  }

  /** How many entities have the component. */
  count(kind: keyof Components): number {
    return this.#stores[kind].size;
  }

  /** Ids are never used twice, so an old one cannot point at something new. */
  createEntity(): EntityId {
    const entity = ++this.#lastId as EntityId;
    this.#entities.add(entity);
    return entity;
  }

  destroyEntity(entity: EntityId): void {
    if (entity === this.player) throw new Error('The player entity always exists');
    this.#stores.transform.delete(entity);
    this.#stores.damageable.delete(entity);
    this.#stores.interactable.delete(entity);
    this.#stores.drivable.delete(entity);
    this.#stores.mapMarker.delete(entity);
    this.#entities.delete(entity);
  }

  attach<K extends keyof Components>(entity: EntityId, kind: K, component: Components[K]): void {
    if (!this.#entities.has(entity)) {
      throw new Error(`Entity ${String(entity)} does not exist, so it cannot have a ${kind}`);
    }
    this.#stores[kind].set(entity, component);
  }

  detach(entity: EntityId, kind: keyof Components): void {
    this.#stores[kind].delete(entity);
  }

  get<K extends keyof Components>(entity: EntityId, kind: K): Components[K] | undefined {
    return this.#stores[kind].get(entity);
  }

  /** `visit` may destroy entities. */
  each<K extends keyof Components>(
    kind: K,
    visit: (component: Components[K], entity: EntityId) => void,
  ): void {
    this.#stores[kind].forEach(visit);
  }
}

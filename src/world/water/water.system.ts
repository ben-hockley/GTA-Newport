import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Mesh } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { materials } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { loadTerrain } from '../terrain/load.ts';
import { addAccess, buildLadders, buildSlipways, placeLadders, placeSlipways } from './access.ts';
import { dockAt, docks } from './basins.ts';
import { Buoyancy } from './buoyancy.ts';
import { Course } from './course.ts';
import { RIVER_AREA } from './maps.ts';
import type { RiverView } from './river-view.ts';
import { waterState } from './state.ts';
import { readTide, Tide } from './tide.ts';

/** The running river, which both systems below share. */
let tide = new Tide();
let buoyancy: Buoyancy | undefined;
/** The river's and one for each dock, in their order. */
let water: readonly Buoyancy[] = [];
let flowAt: ((x: number, z: number, out: { x: number; z: number }) => void) | undefined;

let view: RiverView | undefined;

/** The running game's river, for `/dev/water`. */
export function currentRiver(): { tide: Tide; buoyancy: Buoyancy | undefined; view: RiverView | undefined } {
  return { tide, buoyancy, view };
}

/** Moves the tide, and pushes on whatever is in the water. */
class RiverPhysics implements System {
  #world: World | undefined;
  #bodies: RigidBody[] = [];
  #unsubscribe: (() => void) | undefined;

  async init(world: World): Promise<void> {
    const { near, quays } = await loadTerrain();
    this.#world = world;
    const current = (tide = new Tide());
    const held = typeof window === 'undefined' ? undefined : readTide(new URLSearchParams(window.location.search).get('tide'));
    if (held !== undefined) current.hold(held);
    this.#unsubscribe = world.events.on('timeChanged', ({ day, hours }) => {
      current.set(day, hours);
    });
    const course = new Course(near);
    flowAt = (x, z, out) => {
      if (dockAt(x, z)) out.x = out.z = 0;
      else course.flowAt(x, z, current.stream, out);
    };
    const flow = flowAt;
    buoyancy = new Buoyancy(world.physics, RIVER_AREA, current.level, flow, (x, z) => dockAt(x, z) !== undefined);
    water = [buoyancy, ...docks.map(({ area, level }) => new Buoyancy(world.physics, area, level, flow))];
    const slipways = buildSlipways(placeSlipways(near));
    this.#bodies = addAccess(world.physics, placeLadders(quays, near), slipways);
    slipways.dispose();
  }

  fixedUpdate(dt: number): void {
    tide.advance(dt);
    buoyancy?.update(tide.level, dt);
    for (let i = 0; i < docks.length; i++) water[i + 1]?.update(docks[i]?.level ?? 0, dt);
  }

  dispose(): void {
    this.#unsubscribe?.();
    for (const each of water) each.dispose();
    water = [];
    buoyancy = undefined;
    for (const body of this.#bodies) this.#world?.physics.removeRigidBody(body);
  }
}

/** Draws the river, its ladders and its slipways. */
class RiverPicture implements System {
  #world: World | undefined;
  #unsubscribe: (() => void) | undefined;
  readonly #meshes: Mesh[] = [];

  async init(world: World): Promise<void> {
    // Loaded here so that importing this file stays quick: it brings in most of three.js.
    const [{ RiverView }, { near, quays }, concrete, steel] = await Promise.all([
      import('./river-view.ts'),
      loadTerrain(),
      materials.get('concrete-cast', { grimeAttribute: true }),
      materials.get('rusted-paint', { grimeAttribute: true }),
    ]);
    if (!flowAt) throw new Error('world/water must start first');
    this.#world = world;
    view = new RiverView(world.scene, near, flowAt);
    for (const each of water) each.effects = view;
    this.#unsubscribe = world.events.on('weatherChanged', ({ wetness }) => {
      waterState.wetness.value = wetness;
    });
    const slipways = new Mesh(buildSlipways(placeSlipways(near)), concrete);
    slipways.name = 'slipways';
    slipways.castShadow = true;
    const ladders = new Mesh(buildLadders(placeLadders(quays, near)), steel);
    ladders.name = 'quay-ladders';
    this.#meshes.push(slipways, ladders);
    for (const mesh of this.#meshes) mesh.receiveShadow = true;
    world.scene.add(...this.#meshes);
  }

  update(dt: number): void {
    const world = this.#world;
    if (world) view?.update(world.camera.camera, dt, tide, world.settings.graphics.preset !== 'low', water);
  }

  dispose(): void {
    this.#unsubscribe?.();
    for (const each of water) each.effects = undefined;
    view?.dispose();
    view = undefined;
    // The materials belong to the library.
    for (const mesh of this.#meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
}

// After everything that pushes on vehicles and characters, and before the step.
systems.register({ id: 'world/water', order: SystemOrder.physics - 10, create: () => new RiverPhysics() });
// After the sky, whose light it reflects.
systems.register({ id: 'world/water-view', order: SystemOrder.render + 3, create: () => new RiverPicture() });

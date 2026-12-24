import type { System, World } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { signals as lights, signalState } from '../../engine/signals.ts';
import { loadRoads } from '../roads/load.ts';
import { loadTerrain } from '../terrain/load.ts';
import { Breakables } from './breakables.ts';
import { PROP_LIST } from './catalogue.ts';
import { loadDistricts, override } from './districts.ts';
import { PropField, type PropGroup } from './field.ts';
import { props } from './index.ts';
import { buildMeshes } from './library.ts';
import { loadPropTextures, propState } from './material.ts';
import { PropRenderer } from './renderer.ts';
import { dressStreets, type SignalPlace } from './streets.ts';
import districts from '../../../data/map/districts.json';
import landmarks from '../../../data/map/landmarks.json';
import rail from '../../../data/map/rail.json';
import river from '../../../data/map/river.json';
import roads from '../../../data/map/roads.json';
import type { MapData } from '../../../tools/map/types.ts';

/** How much further away props are drawn. */
const QUALITY = { low: 0.65, medium: 1, high: 1.4 } as const;
/** Lamps are lit outside these hours. */
const DAY = { from: 7, to: 17.5 };

const shared: { field?: PropField; meshes?: ReturnType<typeof buildMeshes> } = {};

/** Puts the street furniture and planting in place, and makes it solid and breakable. */
class PropPhysics implements System {
  #world: World | undefined;
  #breakables: Breakables | undefined;
  #signals: { place: SignalPlace; slot: number }[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    const [{ near }, { default: profiles }, { layout, surface }, changes] = await Promise.all([loadTerrain(), import('../../../data/terrain/profiles.json'), loadRoads(), loadDistricts()]);
    const meshes = buildMeshes(PROP_LIST);
    const field = new PropField(meshes, (x, z) => {
      const ground = near.heightAt(x, z);
      // Pavements are a little above the ground that carries them. Bridges are far above.
      return surface.heightAt(x, z, ground + 1.5) ?? ground;
    });
    // The JSON's strings and pairs are wider than the types in `tools/map/types.ts`, which its tests check.
    const map = { districts, landmarks, rail, river, roads } as unknown as MapData;
    const dressing = dressStreets(map, profiles, layout);
    const signals = override(dressing.signals, changes).filter((place): place is SignalPlace => 'phase' in place);
    field.add(override(dressing.placements, changes));
    const group: PropGroup = field.add(signals);
    this.#signals = signals.map((place, i) => ({ place, slot: group[i] ?? 0 }));
    this.#breakables = new Breakables(world, field);
    shared.field = field;
    shared.meshes = meshes;
    props.start(field, this.#breakables);
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    if (!world) return;
    const around = world.get(world.player, 'transform')?.position ?? world.camera.camera.position;
    this.#breakables?.fixedUpdate(dt, around);
    const before = Math.floor(lights.seconds * 4);
    lights.seconds += dt;
    if (Math.floor(lights.seconds * 4) === before) return;
    for (const { place, slot } of this.#signals) shared.field?.setState(slot, signalState(place, lights.seconds));
  }

  dispose(): void {
    this.#breakables?.dispose();
  }
}

/** Draws them, once the camera has moved. */
class PropView implements System {
  #world: World | undefined;
  #renderer: PropRenderer | undefined;
  #unsubscribe: (() => void)[] = [];

  async init(world: World): Promise<void> {
    const { field, meshes } = shared;
    if (!field || !meshes) throw new Error('world/props must start first');
    this.#world = world;
    this.#renderer = new PropRenderer(graphics.renderer, field, meshes, await loadPropTextures(graphics.renderer));
    world.scene.add(this.#renderer.object);
    this.#unsubscribe = [
      world.events.on('weatherChanged', ({ weather, wetness }) => {
        propState.wetness.value = wetness;
        propState.wind.value = weather === 'storm' ? 1.6 : weather === 'heavyRain' ? 0.9 : weather === 'fog' ? 0.15 : 0.45;
      }),
      world.events.on('timeChanged', ({ hours }) => {
        propState.night.value = hours < DAY.from || hours > DAY.to ? 1 : 0;
      }),
    ];
  }

  update(): void {
    const world = this.#world;
    if (world) this.#renderer?.update(world.camera.camera, QUALITY[world.settings.graphics.preset]);
  }

  dispose(): void {
    for (const stop of this.#unsubscribe) stop();
    this.#renderer?.dispose();
  }
}

// After the ground. Before the physics step, so that things break before they are hit.
systems.register({ id: 'world/props', order: SystemOrder.world + 20, create: () => new PropPhysics() });
systems.register({ id: 'world/props-view', order: SystemOrder.render + 5, create: () => new PropView() });

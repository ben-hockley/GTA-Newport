/** Everything to see of the river. The game and `/dev/water` share it. */
import { type PerspectiveCamera, type Scene } from 'three/webgpu';
import type { HeightField } from '../terrain/heights.ts';
import type { Buoyancy, WaterEffects } from './buoyancy.ts';
import { type Place, placeOnRiver } from './course.ts';
import { river } from './index.ts';
import { createFlowMap, createRipples } from './maps.ts';
import { MarkKind, Marks, type Mark, PierFoam } from './marks.ts';
import type { WaterMaps } from './material.ts';
import { waterState } from './state.ts';
import { Spray } from './spray.ts';
import { WaterSurface } from './surface.ts';
import type { Tide } from './tide.ts';

/** After this many seconds the shader's clock starts again. A multiple of all its cycles. */
const CLOCK = 3600;

export class RiverView implements WaterEffects {
  readonly #maps: WaterMaps;
  readonly #surface: WaterSurface;
  readonly #marks: Marks;
  readonly #piers: PierFoam;
  readonly #spray = new Spray();
  readonly #scene: Scene;
  readonly #mark: Mark = { x: 0, z: 0, size: 1, growth: 0, life: 1, strength: 1, kind: MarkKind.froth, driftX: 0, driftZ: 0 };
  readonly #flow = { x: 0, z: 0 };
  readonly #flowAt: (x: number, z: number, out: { x: number; z: number }) => void;

  /** Call it once the scene has its environment. */
  constructor(scene: Scene, ground: HeightField, flowAt: (x: number, z: number, out: { x: number; z: number }) => void) {
    this.#scene = scene;
    this.#flowAt = flowAt;
    this.#maps = { flow: createFlowMap(ground), ripples: createRipples() };
    this.#surface = new WaterSurface(this.#maps, scene.environment);
    this.#marks = new Marks(this.#maps);
    const place: Place = { dx: 0, dz: 1, along: 0, across: 0 };
    this.#piers = new PierFoam(this.#maps, (x, z, out) => {
      placeOnRiver(x, z, place);
      out.x = place.dx;
      out.z = place.dz;
    });
    scene.add(this.#surface.object, this.#marks.mesh, this.#piers.mesh, this.#spray.mesh);
    river.show(this.#piers);
  }

  /** To measure what the river costs. */
  set visible(visible: boolean) {
    this.#surface.object.visible = visible;
  }
  /** Leaves out the reflections of the banks, for the same reason. */
  set bare(bare: boolean) {
    this.#surface.bare = bare;
  }

  update(camera: PerspectiveCamera, dt: number, tide: Tide, reflect: boolean, water: readonly Buoyancy[]): void {
    const { level, stream, time, hullCount, hulls, skyFill } = waterState;
    time.value = (time.value + dt) % CLOCK;
    level.value = tide.level;
    stream.value = tide.stream;
    skyFill.value = this.#scene.environmentIntensity;
    let floating = 0;
    for (const each of water) floating = each.dryHulls(camera.position, hulls, floating);
    hullCount.value = floating;
    this.#surface.update(camera, tide.level, reflect, hullCount.value);
    this.#marks.update(time.value);
    this.#spray.update(time.value);
  }

  splash(x: number, z: number, radius: number, speed: number, velocityX: number, velocityZ: number): void {
    const force = Math.min(9, speed);
    this.#spray.burst(x, z, radius * 0.8, force, Math.round(Math.min(110, 8 + radius * force * 9)), velocityX * 0.35, velocityZ * 0.35, waterState.time.value);
    this.#leave(x, z, radius * 1.3, 0.35, 7, Math.min(1, 0.35 + force * 0.1), MarkKind.froth);
    this.#leave(x, z, radius * 0.9, 1.6, 2.4, Math.min(0.6, force * 0.1), MarkKind.ring);
  }

  wake(x: number, z: number, radius: number, speed: number, velocityX: number, velocityZ: number): void {
    const strength = Math.min(0.9, 0.2 + speed * 0.12);
    this.#leave(x, z, radius * 0.9, 0.28, 4.5, strength, MarkKind.froth);
    if (speed > 3.5) {
      this.#spray.burst(x, z, radius, Math.min(6, speed * 0.4), Math.round(4 + radius * 5), velocityX * 0.5, velocityZ * 0.5, waterState.time.value);
    }
  }

  dispose(): void {
    river.show(undefined);
    this.#surface.dispose();
    this.#marks.dispose();
    this.#piers.dispose();
    this.#spray.dispose();
    this.#maps.flow.dispose();
    this.#maps.ripples.dispose();
  }

  #leave(x: number, z: number, size: number, growth: number, life: number, strength: number, kind: number): void {
    this.#flowAt(x, z, this.#flow);
    const mark = this.#mark;
    mark.x = x;
    mark.z = z;
    mark.size = size;
    mark.growth = growth;
    mark.life = life;
    mark.strength = strength;
    mark.kind = kind;
    mark.driftX = this.#flow.x;
    mark.driftZ = this.#flow.z;
    this.#marks.add(mark, waterState.time.value);
  }
}

/** Everything that lights the scene besides the sky itself: shadows, lamps and bounced light. */
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js';
import type { PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import type { StreamedChunk, Vec3 } from '../../engine/contracts.ts';
import type { Lamp } from '../../engine/lamps.ts';
import type { Quality } from '../pipeline/quality.ts';
import { sunDirection } from '../sky/astronomy.ts';
import { type Clock, SEASONS } from '../sky/clock.ts';
import type { Sky } from '../sky/sky.ts';
import { Bounce, BOUNCE_TINT } from './bounce.ts';
import { Cascades } from './cascades.ts';
import { LampLights } from './lamp-lights.ts';
import { bakeChunk, type Cast, type ProbeChunk, SUNS } from './probe-bake.ts';
import { ProbeField } from './probe-field.ts';

/** Most lamps lit at once, with some to spare for other lights in the scene. */
const MOST_LIGHTS = 384;
/** Milliseconds per frame for baking, while there is something to bake. */
const BAKE_BUDGET = 1;

interface Bake {
  readonly chunk: StreamedChunk;
  work: Generator<undefined, ProbeChunk> | undefined;
}

/** Makes three sort lamps into clusters. Call it before the renderer draws anything. */
export function installClusters(renderer: WebGPURenderer): void {
  renderer.lighting = new ClusteredLighting(MOST_LIGHTS, 32, 24, 48);
  renderer.shadowMap.enabled = true;
}

/** Hours between sunrise and sunset, evenly spaced. */
export function bakedHours(season: Clock['season']): number[] {
  const at: Vec3 = { x: 0, y: 0, z: 0 };
  const date = SEASONS[season];
  let [rise, set] = [24, 0];
  for (let hours = 0; hours < 24; hours += 0.1) {
    sunDirection(hours, date, at);
    if (at.y < 0.05) continue;
    rise = Math.min(rise, hours);
    set = Math.max(set, hours);
  }
  return Array.from({ length: SUNS }, (_, i) => rise + ((set - rise) * (i + 0.5)) / SUNS);
}

export class Lighting {
  readonly #scene: Scene;
  readonly #sky: Sky;
  readonly #clock: Clock;
  readonly #cast: Cast;
  readonly #field = new ProbeField();
  readonly #waiting: Bake[] = [];
  readonly #loaded = new Map<string, StreamedChunk>();
  #cascades: Cascades | undefined;
  #lamps: LampLights | undefined;
  #bounce: Bounce | undefined;
  #season: Clock['season'] | undefined;
  #hours: number[] = [];
  #suns: Vec3[] = [];
  #strength = 0;
  #bounceOn = true;

  constructor(scene: Scene, sky: Sky, clock: Clock, cast: Cast) {
    this.#scene = scene;
    this.#sky = sky;
    this.#clock = clock;
    this.#cast = cast;
  }

  /** Replaces everything that depends on the preset. The next frame builds new shaders, so it is slow. */
  setQuality(quality: Quality): void {
    this.#cascades?.dispose();
    this.#lamps?.dispose();
    this.#bounce?.removeFromParent();
    this.#cascades = quality.cascades > 0 ? new Cascades(this.#sky.light, quality) : undefined;
    this.#lamps = new LampLights(quality);
    this.#scene.add(this.#lamps.object);
    // Last, because it reads what the lights before it have done.
    this.#bounce?.dispose();
    this.#bounce = new Bounce();
    this.#bounceOn = quality.bouncedLight;
    this.#scene.add(this.#bounce);
    if (!Number.isNaN(this.#field.corner.x)) this.#bounce.load(this.#field);
  }

  /** The chunk's colliders are there. */
  addChunk(chunk: StreamedChunk): void {
    this.removeChunk(chunk.id);
    const copy = { ...chunk };
    this.#loaded.set(copy.id, copy);
    this.#waiting.push({ chunk: copy, work: undefined });
  }

  removeChunk(id: string): void {
    this.#loaded.delete(id);
    this.#field.remove(id);
    const at = this.#waiting.findIndex(({ chunk }) => chunk.id === id);
    if (at >= 0) this.#waiting.splice(at, 1);
  }

  /** Call once per frame, after the camera and the sky. */
  update(camera: PerspectiveCamera, all: readonly Lamp[], dt: number): void {
    this.#cascades?.update(camera);
    this.#lamps?.update(all, camera, this.#sky.darkness, dt);
    this.#updateBounce(camera, dt);
  }

  dispose(): void {
    this.#cascades?.dispose();
    this.#lamps?.dispose();
    this.#bounce?.removeFromParent();
    this.#bounce?.dispose();
  }

  #updateBounce({ position }: PerspectiveCamera, dt: number): void {
    const bounce = this.#bounce;
    if (!bounce) return;
    const { season, hours } = this.#clock;
    if (season !== this.#season) {
      this.#season = season;
      this.#hours = bakedHours(season);
      this.#suns = this.#hours.map((hour) => {
        const sun = { x: 0, y: 0, z: 0 };
        sunDirection(hour, SEASONS[season], sun);
        return sun;
      });
      this.#field.clear();
      this.#waiting.length = 0;
      for (const chunk of this.#loaded.values()) this.#waiting.push({ chunk, work: undefined });
    }
    if (this.#bounceOn) this.#bake(position);
    if (this.#field.update(position, hours, this.#hours)) bounce.load(this.#field);
    // Fades in, so that nobody sees the street change when the first chunk is ready.
    const goal = this.#bounceOn && !this.#field.empty ? 1 : 0;
    this.#strength += Math.max(-1, Math.min(1, goal - this.#strength)) * Math.min(1, dt * 4);
    if (Math.abs(goal - this.#strength) < 0.01) this.#strength = goal;
    bounce.strength.value = this.#strength;
    // Moonlight comes from elsewhere than the baked suns, and is too weak to miss.
    const { color, intensity } = this.#sky.light;
    bounce.sun.value.copy(color).multiplyScalar(intensity * (1 - this.#sky.darkness)).multiply(BOUNCE_TINT);
  }

  #bake(eye: Readonly<Vec3>): void {
    if (this.#waiting.length === 0) return;
    const began = performance.now();
    while (performance.now() - began < BAKE_BUDGET) {
      let next = this.#waiting.find(({ work }) => work);
      if (!next) {
        const away = ({ chunk }: Bake): number => Math.hypot(chunk.minX + chunk.size / 2 - eye.x, chunk.minZ + chunk.size / 2 - eye.z);
        this.#waiting.sort((a, b) => away(a) - away(b));
        next = this.#waiting[0];
      }
      if (!next) return;
      next.work ??= bakeChunk(next.chunk, this.#suns, this.#cast);
      const step = next.work.next();
      if (!step.done) continue;
      this.#field.add(step.value);
      this.#waiting.splice(this.#waiting.indexOf(next), 1);
    }
  }
}

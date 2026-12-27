/** Everything that is drawn for the weather, apart from the sky. The game and the test pages share it. */
import { type PerspectiveCamera, type Scene, Vector2, type WebGPURenderer } from 'three/webgpu';
import type { Weather } from '../../engine/events.ts';
import type { Lamp } from '../../engine/lamps.ts';
import { rainState } from '../../engine/rain.ts';
import { surfaceState } from '../materials/surface.ts';
import { air } from '../pipeline/air.ts';
import { Drops } from './drops.ts';
import { Lightning } from './lightning.ts';
import { Shelter } from './shelter.ts';

/** Less rain than this is not worth drawing. */
const TRACE = 0.02;
/** By this frame the first people and cars have been drawn. */
const PEOPLED = 10;
/** Wind that carries the rain, in metres per second, east and south. The clouds go the same way. */
const WINDS: Readonly<Record<Weather, readonly [number, number]>> = {
  clear: [0.8, -0.3], brokenCloud: [1.2, -0.5], overcast: [1.2, -0.5], drizzle: [1.1, -0.45],
  heavyRain: [2.2, -0.9], fog: [0.2, -0.1], storm: [5, -2.1],
};

export interface Conditions {
  readonly weather: Weather;
  readonly rain: number;
  readonly wetness: number;
}

export class Precipitation {
  readonly #renderer: WebGPURenderer;
  readonly #scene: Scene;
  readonly #shelter = new Shelter();
  readonly #drops = new Drops();
  readonly #lightning: Lightning;
  readonly #wind = new Vector2(1.2, -0.5);
  readonly #remove: () => void;
  #seconds = 0;
  #frames = 0;
  #storm = 0;

  /** Make it before the picture, which asks for the rain when it is built. */
  constructor(renderer: WebGPURenderer, scene: Scene) {
    this.#renderer = renderer;
    this.#scene = scene;
    this.#lightning = new Lightning(scene);
    this.#remove = air.add({
      active: () => rainState.rain.value > TRACE,
      create: (input) => {
        this.#drops.forget();
        return this.#drops.create(input);
      },
    });
  }

  /** Something has been built or taken away nearby. */
  refresh(): void {
    this.#shelter.refresh();
  }

  /** Call it once per frame, after the camera and the sky and before the picture. `dt` is 0 while the game is paused. */
  update(camera: PerspectiveCamera, { weather, rain, wetness }: Conditions, lamps: readonly Lamp[], darkness: number, dt: number): void {
    this.#seconds += dt;
    rainState.time.value = this.#seconds;
    rainState.rain.value = rain;
    rainState.wetness.value = wetness;
    surfaceState.wetness.value = wetness;

    const [x, z] = WINDS[weather];
    const share = 1 - Math.exp(-dt / 6);
    // Gusts, which never quite repeat.
    const gust = 1 + 0.25 * Math.sin(this.#seconds * 0.7) * Math.sin(this.#seconds * 0.23 + 1);
    this.#wind.x += (x * gust - this.#wind.x) * share;
    this.#wind.y += (z * gust - this.#wind.y) * share;
    this.#storm += ((weather === 'storm' ? 1 : 0) - this.#storm) * share;

    camera.updateMatrixWorld();
    this.#drops.update(camera, lamps, darkness, this.#wind, dt);
    // In dry weather too at the start, and again when people and cars are there, as its many shaders would stop the
    // game when the rain starts.
    this.#frames++;
    if (this.#frames === PEOPLED) this.#shelter.refresh();
    if (rain > TRACE || this.#frames === 1 || this.#frames === PEOPLED) this.#shelter.update(this.#renderer, this.#scene, this.#drops.focus, dt);
    this.#lightning.update(camera.position, this.#storm, dt);
  }

  dispose(): void {
    this.#remove();
    this.#lightning.dispose();
    this.#shelter.dispose();
  }
}

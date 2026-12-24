/** Lighting and picture for one scene, kept in step with the player's settings. The game and the test page share it. */
import { type PerspectiveCamera, type Scene, Vector2, type WebGPURenderer } from 'three/webgpu';
import type { Settings } from '../../engine/contracts.ts';
import type { Lamp } from '../../engine/lamps.ts';
import { glare } from '../lighting/bounce.ts';
import { installClusters, Lighting } from '../lighting/lighting.ts';
import type { Cast } from '../lighting/probe-bake.ts';
import { surfaceState } from '../materials/surface.ts';
import type { Clock } from '../sky/clock.ts';
import type { Sky } from '../sky/sky.ts';
import { mist } from './height-fog.ts';
import { Pipeline } from './pipeline.ts';
import { internalScale, type Preset, PRESETS, type Quality } from './quality.ts';

export interface PictureParts {
  readonly renderer: WebGPURenderer;
  readonly scene: Scene;
  readonly sky: Sky;
  readonly clock: Clock;
  /** Finds what blocks a ray through the scene, for bounced light. */
  readonly cast: Cast;
  readonly lamps: readonly Lamp[];
  readonly settings: Settings;
  /** Changes a preset before it is used. */
  readonly adjust?: (preset: Quality) => Quality;
}

const size = new Vector2();

export class Picture {
  readonly lighting: Lighting;
  readonly #parts: PictureParts;
  #pipeline: Pipeline | undefined;
  #camera: PerspectiveCamera | undefined;
  #preset: Preset | undefined;
  #quality: Quality = PRESETS.medium;
  #scale = 0;
  #unprepared = true;
  #preparing = false;

  constructor(parts: PictureParts) {
    this.#parts = parts;
    installClusters(parts.renderer);
    this.lighting = new Lighting(parts.scene, parts.sky, parts.clock, parts.cast);
  }

  /** Call it after adding things to the scene, so that seeing them for the first time does not stop the game. */
  prepare(): void {
    this.#unprepared = true;
  }

  /** Draws a frame, after everything has moved. `dt` is in seconds since the last one. */
  draw(camera: PerspectiveCamera, dt: number): void {
    const { sky, lamps } = this.#parts;
    this.#follow(camera);
    this.#limitOutput();
    this.lighting.update(camera, lamps, dt);
    // Damp nights and early mornings have it; the middle of the day has almost none.
    mist.density.value = 0.001 + 0.0012 * sky.darkness + 0.002 * surfaceState.wetness.value;
    glare.day.value = 1 - sky.darkness;
    glare.wetDay.value = glare.day.value * surfaceState.wetness.value * sky.clearness;
    glare.white.value = 1 / Math.max(this.#parts.renderer.toneMappingExposure, 0.001);
    this.#pipeline?.render(dt, sky.darkness);
    if (this.#unprepared && !this.#preparing) void this.#prepare();
  }

  dispose(): void {
    this.#pipeline?.dispose();
    this.lighting.dispose();
  }

  async #prepare(): Promise<void> {
    const pipeline = this.#pipeline;
    this.#unprepared = false;
    this.#preparing = true;
    try {
      await pipeline?.prepare();
    } catch (error) {
      // Replacing the pipeline stops its unfinished work.
      if (pipeline === this.#pipeline) console.error(error);
    } finally {
      this.#preparing = false;
    }
  }

  /** Builds a new pipeline for another preset or camera. */
  #follow(camera: PerspectiveCamera): void {
    const { renderer, scene, sky, settings, adjust } = this.#parts;
    const { preset, resolutionScale } = settings.graphics;
    const changed = preset !== this.#preset;
    if (changed) {
      this.#preset = preset;
      this.#quality = adjust ? adjust(PRESETS[preset]) : PRESETS[preset];
      this.lighting.setQuality(this.#quality);
    }
    const scale = internalScale(this.#quality, resolutionScale);
    if (changed || camera !== this.#camera) {
      this.#camera = camera;
      this.#pipeline?.dispose();
      this.#pipeline = new Pipeline({ renderer, scene, camera, light: sky.light, wetness: surfaceState.wetness }, this.#quality, scale);
      this.#unprepared = true;
    } else if (scale !== this.#scale && this.#pipeline) this.#pipeline.scale = scale;
    this.#scale = scale;
  }

  /** Very sharp screens would cost several times as much to fill. */
  #limitOutput(): void {
    const { renderer } = this.#parts;
    const wanted = Math.min(window.devicePixelRatio, this.#quality.maxRows / renderer.getSize(size).y);
    if (Math.abs(renderer.getPixelRatio() - wanted) > 0.001) renderer.setPixelRatio(wanted);
  }
}

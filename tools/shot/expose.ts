/**
 * Puts `window.__game` on a page, so that `npm run shot` and `npm run bench` can control it. The
 * game, the test scene and `/dev/` pages all use this. Runs in the browser.
 */
import { GPUTimer, type WebGPURenderer } from 'three/webgpu';
import type { Weather } from '../../src/engine/events.ts';
import './frames.ts';
import type { CameraPose } from './pose.ts';

export interface FrameStats {
  /** Of the latest frame, with shadows and post-processing. */
  drawCalls: number;
  triangles: number;
  textureBytes: number;
  /** Textures, meshes and buffers together. */
  gpuBytes: number;
}

export interface GameHandle {
  /** Resolves when loading is finished and the page can be drawn. */
  readonly ready: Promise<void>;
  readonly canvas: HTMLCanvasElement;
  /** Measures GPU time. `end` gives null where the browser cannot measure it. */
  readonly gpuTimer: GPUTimer;
  /** 0 up to but not including 24. Resolves to false if the page has no time of day. */
  setTime(hours: number): Promise<boolean>;
  /** Resolves to false if the page has no weather. */
  setWeather(weather: Weather): Promise<boolean>;
  /** Holds the camera at the pose until the next call. Resolves to false if the camera is fixed. */
  teleport(pose: CameraPose): Promise<boolean>;
  /**
   * Moves the camera a little, for a flight of one call per frame. Unlike `teleport`, nothing loads or starts afresh
   * around it. Pages without it teleport instead.
   */
  look(pose: CameraPose): void;
  /** Draws `count` frames. In a shot each is exactly 1/60 s; otherwise they take real time. */
  step(count: number): Promise<void>;
  stats(): FrameStats;
}

export interface GameHooks {
  /** Must already be initialised. */
  renderer: WebGPURenderer;
  /** Leave out if everything has loaded. */
  ready?: Promise<unknown>;
  /** The hooks may return a promise, for example to wait until the surroundings have loaded. */
  setTime?: (hours: number) => unknown;
  setWeather?: (weather: Weather) => unknown;
  teleport?: (pose: CameraPose) => unknown;
  look?: (pose: CameraPose) => void;
}

declare global {
  interface Window {
    __game?: GameHandle;
  }
}

async function call<T>(hook: ((value: T) => unknown) | undefined, value: T): Promise<boolean> {
  if (!hook) return false;
  await hook(value);
  return true;
}

export function exposeGame(hooks: GameHooks): void {
  const { renderer } = hooks;
  window.__game = {
    ready: Promise.resolve(hooks.ready).then(() => undefined),
    canvas: renderer.domElement,
    gpuTimer: new GPUTimer(renderer),
    setTime: (hours) => call(hooks.setTime, hours),
    setWeather: (weather) => call(hooks.setWeather, weather),
    teleport: (pose) => call(hooks.teleport, pose),
    look: (pose) => void (hooks.look ?? hooks.teleport)?.(pose),
    async step(count) {
      if (window.__frames?.held) return window.__frames.step(count);
      for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
    },
    stats() {
      const { render, memory } = renderer.info;
      return {
        drawCalls: render.drawCalls,
        triangles: render.triangles,
        textureBytes: memory.texturesSize,
        gpuBytes: memory.total,
      };
    },
  };
}

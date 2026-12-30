import { Scene } from 'three/webgpu';
import { ViewStackRig } from './camera-rig.ts';
import type { System } from './contracts.ts';
import { graphics, type Graphics } from './graphics.ts';
import { DEFAULT_BINDINGS } from './input/bindings.ts';
import { Input } from './input/input.ts';
import { clampFrame, FIXED_STEP, FixedLoop } from './loop.ts';
import { menus } from './menus.ts';
import { pace } from './pace.ts';
import { createPhysicsWorld } from './physics.ts';
import { SystemOrder, type SystemDefinition } from './registry.ts';
import { scratch } from './scratch.ts';
import { settings } from './settings.ts';
import { gameState, type GameStateMachine } from './state.ts';
import { GameWorld } from './world.ts';

export interface GameOptions {
  /** Normally `systems.list()`. */
  readonly systems: readonly SystemDefinition[];
  /** For tests; the shared ones by default. */
  readonly state?: GameStateMachine;
  readonly graphics?: Graphics;
}

/** Main-thread time spent in one frame, in milliseconds. */
export interface FrameTimings {
  /** Everything below. */
  total: number;
  /** Preparing the draw calls. */
  draw: number;
  /** One per system, in running order. */
  readonly systems: readonly { readonly id: string; ms: number }[];
}

interface Running {
  readonly system: System;
  readonly timing: { readonly id: string; ms: number };
}

/**
 * Runs the systems: fixed steps for the simulation, then one update and one drawing per frame. It
 * knows nothing about the page; `runInBrowser` connects the two.
 */
export class Game {
  readonly state: GameStateMachine;
  readonly input = new Input(DEFAULT_BINDINGS, settings);
  readonly scene = new Scene();
  readonly camera = new ViewStackRig(settings);

  readonly #definitions: readonly SystemDefinition[];
  readonly #graphics: Graphics;
  readonly #loop = new FixedLoop();
  #running: readonly Running[] = [];
  #timings: FrameTimings = { total: 0, draw: 0, systems: [] };
  #world: GameWorld | undefined;
  #lastTime: number | undefined;
  #unblock: (() => void) | undefined;
  #unsubscribe: (() => void) | undefined;

  constructor(options: GameOptions) {
    this.state = options.state ?? gameState;
    this.#graphics = options.graphics ?? graphics;
    this.#definitions = [...options.systems, ...this.#ownSystems()].sort(
      (a, b) => a.order - b.order,
    );
  }

  /** Exists once `start` has resolved. */
  get world(): GameWorld {
    if (!this.#world) throw new Error('The game has not started');
    return this.#world;
  }

  /** The latest frame. The same object every time. */
  get timings(): Readonly<FrameTimings> {
    return this.#timings;
  }

  /** Loads everything, then starts to play. If a system fails, the ones before it are undone. */
  async start(): Promise<void> {
    if (!this.state.set('loading')) throw new Error('The game has already started');
    const world = new GameWorld({
      input: this.input.gameplay,
      camera: this.camera,
      settings,
      scene: this.scene,
      physics: await createPhysicsWorld(),
    });
    this.#world = world;
    menus.provide({ input: this.input, block: () => this.input.block() });
    this.#unsubscribe = this.state.onChange(() => {
      this.#updateBlock();
    });

    const running: Running[] = [];
    this.#running = running;
    try {
      for (const { id, create } of this.#definitions) {
        const system = create();
        await system.init(world);
        running.push({ system, timing: { id, ms: 0 } });
      }
    } catch (error) {
      this.dispose();
      throw error;
    }
    this.#timings = { total: 0, draw: 0, systems: running.map(({ timing }) => timing) };
    this.state.set('playing');
  }

  /** Runs one frame. `time` is the clock in milliseconds; the first call only sets it. */
  frame(time: number): void {
    const began = performance.now();
    const real = clampFrame((time - (this.#lastTime ?? time)) / 1000);
    const dt = real * pace.scale;
    this.#lastTime = time;
    for (const { timing } of this.#running) timing.ms = 0;

    this.input.beginFrame(real);
    if (this.state.simulating) this.#loop.advance(dt, this.#step);
    // Also after a step that paused the game.
    if (!this.state.simulating) this.input.skipSteps();

    scratch.reset();
    this.#update(this.state.simulating ? dt : 0);

    const drawBegan = performance.now();
    this.#graphics.draw(this.scene, this.camera.camera);
    const ended = performance.now();
    this.#timings.draw = ended - drawBegan;
    this.#timings.total = ended - began;
  }

  /** Stops the systems, last one first, and frees the physics world. */
  dispose(): void {
    for (const { system } of this.#running.toReversed()) system.dispose();
    this.#running = [];
    this.#unsubscribe?.();
    this.#unblock?.();
    this.#unblock = undefined;
    menus.provide(undefined);
    this.#world?.physics.free();
    this.#world = undefined;
  }

  readonly #step = (): boolean => {
    scratch.reset();
    this.input.beginStep();
    let time = performance.now();
    for (const { system, timing } of this.#running) {
      system.fixedUpdate?.(FIXED_STEP);
      const now = performance.now();
      timing.ms += now - time;
      time = now;
    }
    this.input.endStep();
    return this.state.simulating;
  };

  #update(dt: number): void {
    const { alpha } = this.#loop;
    let time = performance.now();
    for (const { system, timing } of this.#running) {
      system.update?.(dt, alpha);
      const now = performance.now();
      timing.ms += now - time;
      time = now;
    }
  }

  #updateBlock(): void {
    if (this.state.controlsLocked) {
      this.#unblock ??= this.input.block();
    } else {
      this.#unblock?.();
      this.#unblock = undefined;
    }
  }

  #ownSystems(): SystemDefinition[] {
    return [
      {
        id: 'engine/physics',
        order: SystemOrder.physics,
        create: () => ({
          init: () => undefined,
          fixedUpdate: () => {
            this.world.physics.step();
          },
          dispose: () => undefined,
        }),
      },
      {
        id: 'engine/camera',
        order: SystemOrder.camera,
        create: () => ({
          init: () => undefined,
          update: (dt, alpha) => {
            this.camera.update(dt, alpha);
          },
          dispose: () => undefined,
        }),
      },
    ];
  }
}

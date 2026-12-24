import type { System, World } from '../engine/contracts.ts';
import type { GameEvents } from '../engine/events.ts';
import { SystemOrder, systems } from '../engine/registry.ts';
import { sounds } from '../engine/sounds.ts';
import { gameState } from '../engine/state.ts';
import { AudioEngine } from './audio-engine.ts';
import { loadBank } from './bank.ts';

/** Seconds after the game is paused until the sound card gets a rest. */
const REST = 0.5;

/** Starts the sound with the first click or key, because browsers allow none before. */
class GameAudio implements System {
  #world: World | undefined;
  #context: AudioContext | undefined;
  #engine: AudioEngine | undefined;
  #stop: (() => void)[] = [];
  #hours = 12;
  #weather: Pick<GameEvents['weatherChanged'], 'weather' | 'wetness'> = { weather: 'brokenCloud', wetness: 0 };
  #resting: ReturnType<typeof setTimeout> | undefined;

  init(world: World): void {
    // Tests run systems without a browser.
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return;
    this.#world = world;
    const gestures = new AbortController();
    const begin = (): void => {
      // Esc and a few other keys do not count for the browser.
      if (!navigator.userActivation.isActive) return;
      gestures.abort();
      this.#begin().catch((error: unknown) => { console.error('The game has no sound.', error); });
    };
    for (const type of ['pointerup', 'mousedown', 'keydown', 'click']) window.addEventListener(type, begin, { signal: gestures.signal, capture: true });
    this.#stop = [
      () => { gestures.abort(); },
      // Until the engine is there to listen for itself.
      world.events.on('timeChanged', ({ hours }) => { this.#hours = hours; }),
      world.events.on('weatherChanged', ({ weather, wetness }) => { this.#weather = { weather, wetness }; }),
      gameState.onChange(() => { this.#rest(); }),
    ];
  }

  async #begin(): Promise<void> {
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.#context = context;
    const bank = await loadBank(context);
    // The game may have ended while the files were loading.
    if (!this.#world) return;
    const engine = new AudioEngine(context, this.#world, bank, Date.now());
    engine.setConditions(this.#hours, this.#weather.weather, this.#weather.wetness);
    this.#engine = engine;
    sounds.provide(engine);
    this.#rest();
  }

  /** Stops the sound card while the game is paused, once everything has faded out. */
  #rest(): void {
    clearTimeout(this.#resting);
    const context = this.#context;
    if (!context) return;
    if (gameState.simulating) void context.resume();
    else this.#resting = setTimeout(() => void context.suspend(), REST * 1000);
  }

  fixedUpdate(): void {
    this.#engine?.fixedUpdate();
  }

  update(dt: number): void {
    // While the sound card rests its clock stands still, and orders to it would pile up.
    if (this.#context?.state === 'running') this.#engine?.update(dt, !gameState.simulating);
  }

  dispose(): void {
    clearTimeout(this.#resting);
    for (const stop of this.#stop) stop();
    this.#world = undefined;
    sounds.provide(undefined);
    this.#engine?.dispose();
    this.#engine = undefined;
    void this.#context?.close();
    this.#context = undefined;
  }
}

systems.register({ id: 'audio', order: SystemOrder.audio, create: () => new GameAudio() });

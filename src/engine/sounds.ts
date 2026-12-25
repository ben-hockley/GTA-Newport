import type { Vec3 } from './contracts.ts';

/**
 * How any folder makes a sound:
 *
 *     sounds.play('glass-break', { at: window.position });
 *     const siren = sounds.play('siren', { at: car.position });
 *     siren.move(car.position);   // as it drives
 *     siren.stop();
 *     sounds.step(foot, 3.5, 'paving');
 *
 * `src/audio/` supplies them. The names live here because feature folders may import only from `src/engine/`.
 * Engines, tyres, crashes, explosions, weather and the city sound by themselves. docs/audio.md explains the rest.
 */
export const SOUND_NAMES = [
  'car-door-open',
  'car-door-close',
  'engine-start',
  'gear-change',
  'crash-light',
  'crash-heavy',
  'glass-break',
  'explosion',
  'rumble',
  'gun-pistol',
  'gun-smg',
  'gun-shotgun',
  'gun-rifle',
  'gun-cock',
  'gun-load',
  'shell-case',
  'hit-metal',
  'swing',
  'punch',
  'fire-catch',
  'train-pass',
  'train-horn',
  'church-bells',
  // These go on until they are stopped.
  'car-horn',
  'siren',
  'fire',
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

/** Groups with their own volume. The settings turn them up and down. */
export type SoundBus = 'world' | 'vehicles' | 'weapons' | 'voices' | 'radio' | 'interface';

/** What someone walks on. As `userData.surface` on the rigid body below them, or nothing for open ground. */
export type StepSurface = 'asphalt' | 'paving' | 'concrete' | 'grass' | 'metal' | 'ground';

export interface SoundOptions {
  /** Where it is, in the world. It is copied. Left out, it has no place and is as loud as it gets. */
  readonly at?: Readonly<Vec3>;
  /** Multiplies its volume. */
  readonly volume?: number;
  /** Speed and pitch. 1 is as recorded. */
  readonly rate?: number;
}

export interface SpeechOptions extends SoundOptions {
  /** Shouted: heard from further away. */
  readonly loud?: boolean;
}

export interface SoundHandle {
  /** False once it has ended or has been stopped. A long sound that is too far away to hear is still playing. */
  readonly playing: boolean;
  /** Its speed is worked out from the calls, so call it in every frame while it moves. */
  move(at: Readonly<Vec3>): void;
  setVolume(volume: number): void;
  setRate(rate: number): void;
  /** Fades out in this many seconds. */
  stop(seconds?: number): void;
}

export interface SoundSource {
  /** Costs nothing if nobody can hear it. */
  play(name: SoundName, options?: Readonly<SoundOptions>): SoundHandle;
  /** A foot lands. `speed` is that of the walker, in m/s. */
  step(at: Readonly<Vec3>, speed: number, surface: StepSurface): void;
  /** Plays a clip of someone's voice that is still compressed. Uses up `data`. Starts a few milliseconds later. */
  speak(data: ArrayBuffer, options?: Readonly<SpeechOptions>): Promise<SoundHandle>;
}

const SILENT: SoundHandle = {
  playing: false,
  move: () => undefined,
  setVolume: () => undefined,
  setRate: () => undefined,
  stop: () => undefined,
};

class Sounds implements SoundSource {
  #source: SoundSource | undefined;

  /** Called by `src/audio/`. */
  provide(source: SoundSource | undefined): void {
    this.#source = source;
  }

  /** Browsers allow no sound before the first click or key. Until then this returns a handle that does nothing. */
  play(name: SoundName, options?: Readonly<SoundOptions>): SoundHandle {
    return this.#source?.play(name, options) ?? SILENT;
  }

  step(at: Readonly<Vec3>, speed: number, surface: StepSurface): void {
    this.#source?.step(at, speed, surface);
  }

  /** For `src/ai/barks/`. Others let people talk through `barks` in `barks.ts`. */
  speak(data: ArrayBuffer, options?: Readonly<SpeechOptions>): Promise<SoundHandle> {
    return this.#source?.speak(data, options) ?? Promise.resolve(SILENT);
  }
}

export const sounds = new Sounds();

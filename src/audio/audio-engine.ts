/** All sound of the game, on any audio context: the speakers, or a recording made faster than real time. */
import type { Vec3, World } from '../engine/contracts.ts';
import { rainState } from '../engine/rain.ts';
import type { SoundHandle, SoundName, SoundOptions, SoundSource, SpeechOptions, StepSurface } from '../engine/sounds.ts';
import { Ambience } from './ambience.ts';
import type { Bank } from './bank.ts';
import { LOOKS, SHOUT_LOOK, SPEECH_LOOK, STEP_LOOK } from './catalogue.ts';
import { clamp } from './hearing.ts';
import { Listener } from './listener.ts';
import { Mixer } from './mixer.ts';
import { randomFrom } from './random.ts';
import { Surroundings } from './surroundings.ts';
import { TrafficSound } from './traffic.ts';
import { Voices } from './voices.ts';

/** Each surface: which recording, how loud, and how fast it is played. */
const STEPS: Readonly<Record<StepSurface, readonly [sound: 'step-hard' | 'step-loose', volume: number, rate: number]>> = {
  asphalt: ['step-hard', 0.85, 0.94],
  paving: ['step-hard', 1, 1],
  concrete: ['step-hard', 1, 1.05],
  metal: ['step-hard', 1.3, 1.5],
  grass: ['step-loose', 0.45, 0.7],
  ground: ['step-loose', 0.8, 0.9],
};

export class AudioEngine implements SoundSource {
  readonly mixer: Mixer;
  readonly voices: Voices;
  readonly surroundings: Surroundings;
  readonly #world: World;
  readonly #bank: Bank;
  readonly #listener = new Listener();
  readonly #traffic: TrafficSound;
  readonly #ambience: Ambience;
  readonly #stop: readonly (() => void)[];
  #wetness = 0;
  #muted = false;

  constructor(context: BaseAudioContext, world: World, bank: Bank, seed = 1) {
    const random = randomFrom(seed);
    this.#world = world;
    this.#bank = bank;
    this.mixer = new Mixer(context);
    this.voices = new Voices(this.mixer, this.#listener, random);
    this.surroundings = new Surroundings(world);
    this.#traffic = new TrafficSound(world, this.mixer, bank, this.play, random);
    this.#ambience = new Ambience(this.mixer, bank, this.voices, this.play, random);
    this.#listener.update(world.camera.camera, 0);
    const { events } = world;
    this.#stop = [
      events.on('weatherChanged', ({ weather, wetness }) => {
        this.#ambience.setWeather(weather);
        this.#wetness = wetness;
      }),
      events.on('timeChanged', ({ hours }) => { this.#ambience.setHours(hours); }),
      events.on('explosion', ({ position, radius }) => {
        const volume = clamp(radius / 8, 0.5, 1.4);
        this.play('explosion', { at: position, volume });
        // The body of the blast, and its echo from the houses.
        this.play('rumble', { at: position, volume, rate: 1.7 });
      }),
    ];
  }

  readonly play = (name: SoundName, options?: Readonly<SoundOptions>): SoundHandle => this.voices.play(this.#bank[name], LOOKS[name], options);

  step(at: Readonly<Vec3>, speed: number, surface: StepSurface): void {
    const [sound, volume, rate] = STEPS[surface];
    this.voices.play(this.#bank[sound], STEP_LOOK, { at, rate, volume: volume * clamp(0.35 + speed * 0.13, 0.35, 1.3) });
  }

  async speak(data: ArrayBuffer, options?: Readonly<SpeechOptions>): Promise<SoundHandle> {
    const buffer = await this.mixer.context.decodeAudioData(data);
    const clip = { buffer, loop: false, start: 0, seconds: buffer.duration, takes: 1 };
    return this.voices.play(clip, options?.loud === true ? SHOUT_LOOK : SPEECH_LOOK, options);
  }

  /** For the ambience, which only hears of changes. */
  setConditions(hours: number, weather: Parameters<Ambience['setWeather']>[0], wetness: number): void {
    this.#ambience.setHours(hours);
    this.#ambience.setWeather(weather);
    this.#wetness = wetness;
  }

  fixedUpdate(): void {
    this.#traffic.fixedUpdate();
  }

  /** After the camera has moved. While the game is paused everything fades out and stays as it is. */
  update(dt: number, paused = false): void {
    const now = this.mixer.context.currentTime;
    const { surroundings } = this;
    this.mixer.update(this.#world.settings.audio, surroundings.tunnel, surroundings.room, now);
    if (this.#muted !== paused) {
      this.#muted = paused;
      this.mixer.mute(paused, now);
    }
    if (paused) return;
    this.#listener.update(this.#world.camera.camera, dt);
    surroundings.update(this.#listener.position, dt, this.#eachPlaced);
    this.#traffic.update(this.#listener, this.#wetness, now, dt);
    this.voices.update(dt);
    this.#ambience.update(this.#listener, surroundings, rainState.rain.value, this.#traffic.own !== undefined, now, dt);
  }

  readonly #eachPlaced: Parameters<Surroundings['update']>[2] = (visit) => {
    this.#traffic.eachPlaced(visit);
    this.voices.eachPlaced(visit);
  };

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#ambience.dispose();
    this.#traffic.dispose();
    this.voices.dispose();
    this.mixer.dispose();
  }
}

/** Everything that sounds goes through here: a bus for each group, echo, a limiter, and the speakers. */
import type { Settings } from '../engine/contracts.ts';
import type { SoundBus } from '../engine/sounds.ts';
import { Glide } from './glide.ts';
import { randomFrom } from './random.ts';

const BUSES: readonly SoundBus[] = ['world', 'vehicles', 'weapons', 'voices', 'radio', 'interface'];
/** Of the settings. Volumes there go by feeling: half is half as loud, which is about a third of the amplitude. */
const FADERS: Readonly<Record<SoundBus, 'effects' | 'voices' | 'radio'>> = {
  world: 'effects', vehicles: 'effects', weapons: 'effects', interface: 'effects', voices: 'voices', radio: 'radio',
};
const amplitude = (setting: number): number => setting ** 1.7;

/** Above this the limiter holds back, in decibels. */
const THRESHOLD = -12;
const RATIO = 12;
/** Browsers make compressed sound louder by themselves, by this much. It is taken off again. */
const MADE_UP = 10 ** ((0.6 * -THRESHOLD * (1 - 1 / RATIO)) / 20);
/** Nothing ever gets louder than this. */
export const CEILING = 0.97;

/** The sound of a space: many echoes that get darker and quieter. `seconds` is how long until they are gone. */
function createEcho(context: BaseAudioContext, seconds: number, delay: number, bright: number, seed: number): ConvolverNode {
  const { sampleRate } = context;
  const buffer = context.createBuffer(2, Math.ceil(seconds * sampleRate), sampleRate);
  for (let c = 0; c < 2; c++) {
    const random = randomFrom(seed + c);
    const data = buffer.getChannelData(c);
    let low = 0;
    for (let i = Math.floor(delay * sampleRate); i < data.length; i++) {
      const t = i / sampleRate - delay;
      // 60 dB down at the end.
      const loud = Math.exp((-6.9 * t) / (seconds - delay)) * Math.min(1, t / 0.004);
      low += (random() * 2 - 1 - low) * (0.04 + bright * Math.exp((-3 * t) / seconds));
      data[i] = low * loud;
    }
  }
  const echo = context.createConvolver();
  echo.buffer = buffer;
  return echo;
}

/** Leaves quiet sound alone and bends loud sound, so that it stays below the ceiling. */
function createCeiling(context: BaseAudioContext): WaveShaperNode {
  const bend = 0.7;
  const curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = (i / 4096) * 2 - 1;
    const size = Math.abs(x);
    const y = size <= bend ? size : bend + (CEILING - bend) * Math.tanh((size - bend) / (CEILING - bend));
    return Math.sign(x) * y;
  });
  const shaper = context.createWaveShaper();
  shaper.curve = curve;
  return shaper;
}

export class Mixer {
  readonly context: BaseAudioContext;
  readonly #buses: Readonly<Record<SoundBus, GainNode>>;
  readonly #faders: readonly { readonly bus: SoundBus; readonly glide: Glide }[];
  readonly #game: Glide;
  readonly #tunnel: Glide;
  readonly #room: Glide;
  readonly #volume: Glide;
  readonly #end: GainNode;

  constructor(context: BaseAudioContext, destination: AudioNode = context.destination) {
    this.context = context;
    const gain = (target: AudioNode, value = 1): GainNode => {
      const node = context.createGain();
      node.gain.value = value;
      node.connect(target);
      return node;
    };

    // From the speakers backwards.
    this.#end = gain(destination);
    this.#volume = new Glide(this.#end.gain, 0.05);
    const ceiling = createCeiling(context);
    ceiling.connect(this.#end);
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = THRESHOLD;
    limiter.knee.value = 0;
    limiter.ratio.value = RATIO;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    limiter.connect(gain(ceiling, 1 / MADE_UP));

    // The interface can still be heard while the game is paused.
    const game = gain(limiter);
    this.#game = new Glide(game.gain, 0.06);
    const tunnel = createEcho(context, 2.8, 0.018, 0.5, 11);
    const room = createEcho(context, 0.9, 0.006, 0.7, 23);
    tunnel.connect(game);
    room.connect(game);
    const [toTunnel, toRoom] = [gain(tunnel, 0), gain(room, 0)];
    this.#tunnel = new Glide(toTunnel.gain, 0.25);
    this.#room = new Glide(toRoom.gain, 0.25);

    const buses = {} as Record<SoundBus, GainNode>;
    this.#faders = BUSES.map((bus) => {
      const node = gain(bus === 'interface' ? limiter : game);
      if (bus !== 'interface' && bus !== 'radio') {
        node.connect(toTunnel);
        node.connect(toRoom);
      }
      buses[bus] = node;
      return { bus, glide: new Glide(node.gain, 0.05) };
    });
    this.#buses = buses;
  }

  /** Connect a sound to this. */
  input(bus: SoundBus): AudioNode {
    return this.#buses[bus];
  }

  /** Once per frame. `tunnel` and `room` are how much of the echo of each there is. */
  update({ master, effects, voices, radio }: Settings['audio'], tunnel: number, room: number, now: number): void {
    this.#volume.to(amplitude(master), now);
    for (const { bus, glide } of this.#faders) {
      const fader = FADERS[bus];
      glide.to(amplitude(fader === 'effects' ? effects : fader === 'voices' ? voices : radio), now);
    }
    this.#tunnel.to(tunnel, now);
    this.#room.to(room, now);
  }

  /** Fades the game out or back in. */
  mute(muted: boolean, now: number): void {
    this.#game.to(muted ? 0 : 1, now);
  }

  dispose(): void {
    this.#end.disconnect();
  }
}

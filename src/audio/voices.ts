/** Sounds with a place in the world, on a limited number of voices. The ones that matter least go without. */
import type { Vec3 } from '../engine/contracts.ts';
import type { SoundHandle, SoundOptions } from '../engine/sounds.ts';
import type { Clip } from './bank.ts';
import type { SoundLook } from './catalogue.ts';
import { Glide } from './glide.ts';
import { clamp, SOUND_SPEED } from './hearing.ts';
import type { Heard, Listener } from './listener.ts';
import type { Mixer } from './mixer.ts';
import type { Muffler } from './surroundings.ts';

/** Sounds heard at the same time. */
export const VOICES = 32;
/** More channels than voices, because a sound that is pushed out needs a moment to fade. */
const CHANNELS = VOICES + 12;
/** Quieter than this is as good as silent. */
const FAINT = 0.004;
/** A newcomer has to matter this much more than the sound that it pushes out. */
const CLEARLY = 1.25;
const FADE = 0.03;

/** Volume, a filter and left-right, always connected in this order and used again for each new sound. */
class Channel {
  readonly input: GainNode;
  readonly volume: Glide;
  readonly cutoff: Glide;
  readonly pan: Glide;
  readonly #output: StereoPannerNode;
  #bus: AudioNode | undefined;
  /** When it is silent again after a fade. */
  freeAt = 0;
  user: Voice | undefined;

  constructor(context: BaseAudioContext) {
    this.input = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.5;
    this.#output = context.createStereoPanner();
    this.input.connect(filter).connect(this.#output);
    this.volume = new Glide(this.input.gain, 0.025);
    this.cutoff = new Glide(filter.frequency, 0.04, 0.02);
    this.pan = new Glide(this.#output.pan, 0.03, 0.02);
  }

  route(bus: AudioNode): void {
    if (this.#bus === bus) return;
    this.#output.disconnect();
    this.#output.connect(bus);
    this.#bus = bus;
  }
}

class Voice implements SoundHandle {
  readonly clip: Clip;
  readonly look: SoundLook;
  readonly take: number;
  readonly position: { x: number; y: number; z: number } | undefined;
  readonly velocity = { x: 0, y: 0, z: 0 };
  /** Where it was in the last frame. */
  readonly last = { x: 0, y: 0, z: 0 };
  /** How much is in the way, from 0 to 1. */
  readonly muffler: Muffler = { hidden: 0, wanted: 0 };
  playing = true;
  volume: number;
  rate: number;
  /** Of the pitch, chosen once. */
  readonly vary: number;
  source: AudioBufferSourceNode | undefined;
  speed: Glide | undefined;
  channel: Channel | undefined;
  /** How much it matters at the moment. */
  score = 0;
  /** Fades out in this many seconds. */
  ending: number | undefined;

  constructor(clip: Clip, look: SoundLook, options: Readonly<SoundOptions> | undefined, random: () => number) {
    this.clip = clip;
    this.look = look;
    this.take = Math.floor(random() * clip.takes);
    this.vary = 1 + (random() * 2 - 1) * (look.vary ?? 0);
    this.volume = options?.volume ?? 1;
    this.rate = options?.rate ?? 1;
    if (options?.at) {
      const { x, y, z } = options.at;
      this.position = { x, y, z };
      Object.assign(this.last, this.position);
    }
  }

  move({ x, y, z }: Readonly<Vec3>): void {
    if (this.position) Object.assign(this.position, { x, y, z });
  }

  setVolume(volume: number): void {
    this.volume = volume;
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  stop(seconds = 0.05): void {
    this.ending ??= seconds;
  }
}

export class Voices {
  readonly #mixer: Mixer;
  readonly #listener: Listener;
  readonly #random: () => number;
  readonly #channels: Channel[];
  #all: Voice[] = [];
  readonly #heard: Heard = { distance: 0, volume: 0, cutoff: 0, pan: 0, rate: 1 };

  constructor(mixer: Mixer, listener: Listener, random: () => number) {
    this.#mixer = mixer;
    this.#listener = listener;
    this.#random = random;
    this.#channels = Array.from({ length: CHANNELS }, () => new Channel(mixer.context));
  }

  /** How many are heard at the moment. */
  get active(): number {
    let count = 0;
    for (const { user } of this.#channels) if (user) count++;
    return count;
  }

  /** Calls `visit` for every sound that could be behind a wall. */
  eachPlaced(visit: (position: Readonly<Vec3>, muffler: Muffler) => void): void {
    for (const { position, muffler, channel } of this.#all) if (position && channel) visit(position, muffler);
  }

  play(clip: Clip, look: SoundLook, options?: Readonly<SoundOptions>): SoundHandle {
    const voice = new Voice(clip, look, options, this.#random);
    this.#listen(voice);
    // A single sound that nobody hears now is never heard.
    if (!clip.loop && !this.#claim(voice)) {
      voice.playing = false;
      return voice;
    }
    this.#all.push(voice);
    return voice;
  }

  update(dt: number): void {
    const now = this.#mixer.context.currentTime;
    let ended = false;
    for (const voice of this.#all) {
      const { position, last, velocity } = voice;
      if (position && dt > 0) {
        const share = 1 - Math.exp(-dt / 0.08);
        for (const axis of ['x', 'y', 'z'] as const) {
          const speed = (position[axis] - last[axis]) / dt;
          // Faster than anything here is a jump to another place.
          velocity[axis] += ((Math.abs(speed) > 150 ? 0 : speed) - velocity[axis]) * share;
          last[axis] = position[axis];
        }
      }
      if (voice.ending !== undefined) {
        this.#release(voice, voice.ending);
        voice.playing = false;
      }
      if (!voice.playing) {
        ended = true;
        continue;
      }
      this.#listen(voice);
      if (voice.channel) {
        if (voice.clip.loop && voice.score < FAINT / 2) this.#release(voice, FADE);
        else this.#apply(voice, now);
      } else if (voice.clip.loop) {
        this.#claim(voice);
      }
    }
    if (ended) this.#all = this.#all.filter(({ playing }) => playing);
  }

  /** Works out how loud it is for the listener. The rest stays in `#heard`. */
  #listen(voice: Voice): void {
    const heard = this.#heard;
    const { position, look } = voice;
    if (position) {
      this.#listener.hear(position, voice.velocity, look.near, look.reach, voice.muffler.hidden, heard);
    } else {
      heard.distance = heard.pan = 0;
      heard.volume = heard.rate = 1;
      heard.cutoff = 20_000;
    }
    heard.volume *= look.volume * voice.volume;
    voice.score = heard.volume;
  }

  /** Gives it a channel, if there is one or if a less important sound can go. */
  #claim(voice: Voice): boolean {
    if (voice.score < FAINT) return false;
    const now = this.#mixer.context.currentTime;
    let free: Channel | undefined;
    let least: Voice | undefined;
    let used = 0;
    for (const channel of this.#channels) {
      const { user } = channel;
      if (!user) {
        if (channel.freeAt <= now) free ??= channel;
        continue;
      }
      used++;
      if (!least || user.score * user.look.priority < least.score * least.look.priority) least = user;
    }
    if (!free) return false;
    if (used >= VOICES) {
      if (!least || voice.score * voice.look.priority < least.score * least.look.priority * CLEARLY) return false;
      this.#release(least, FADE);
      if (!least.clip.loop) least.playing = false;
    }
    this.#start(voice, free, now);
    return true;
  }

  #start(voice: Voice, channel: Channel, now: number): void {
    const { clip, look } = voice;
    const { context } = this.#mixer;
    const heard = this.#heard;
    channel.route(this.#mixer.input(look.bus));
    channel.user = voice;
    voice.channel = channel;
    channel.cutoff.jump(heard.cutoff, now);
    channel.pan.jump(heard.pan, now);

    const source = context.createBufferSource();
    source.buffer = clip.buffer;
    source.connect(channel.input);
    voice.source = source;
    voice.speed = new Glide(source.playbackRate, 0.03, 0.001);
    voice.speed.jump(this.#rateOf(voice), now);
    if (clip.loop) {
      source.loop = true;
      source.loopStart = clip.start;
      source.loopEnd = clip.start + clip.seconds;
      channel.volume.jump(0, now);
      channel.volume.to(heard.volume, now);
      source.start(now, clip.start + this.#random() * clip.seconds);
      return;
    }
    channel.volume.jump(heard.volume, now);
    const wait = look.late === true ? Math.min(4, heard.distance / SOUND_SPEED) : 0;
    source.start(now + wait, clip.start + voice.take * clip.seconds, clip.seconds);
    source.onended = () => {
      if (voice.source !== source) return;
      voice.playing = false;
      this.#release(voice, 0);
    };
  }

  #rateOf(voice: Voice): number {
    return clamp(voice.rate * voice.vary * this.#heard.rate, 0.1, 8);
  }

  #apply(voice: Voice, now: number): void {
    const { channel, speed } = voice;
    const heard = this.#heard;
    channel?.volume.to(heard.volume, now);
    channel?.cutoff.to(heard.cutoff, now);
    channel?.pan.to(heard.pan, now);
    speed?.to(this.#rateOf(voice), now);
  }

  /** Fades it out and takes its channel away. A loop may get another one later. */
  #release(voice: Voice, seconds: number): void {
    const { channel, source } = voice;
    if (!channel) return;
    const now = this.#mixer.context.currentTime;
    // The fade is 99% done after five of these.
    channel.volume.to(0, now, Math.max(0.002, seconds / 5));
    channel.freeAt = now + seconds + 0.02;
    channel.user = undefined;
    voice.channel = undefined;
    voice.source = undefined;
    source?.stop(channel.freeAt);
  }

  dispose(): void {
    for (const voice of this.#all) {
      this.#release(voice, 0);
      voice.playing = false;
    }
    this.#all = [];
  }
}

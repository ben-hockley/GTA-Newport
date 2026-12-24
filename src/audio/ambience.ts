/** The sound of the city behind everything else: by district, time of day and weather. */
import type { Vec3 } from '../engine/contracts.ts';
import type { Weather } from '../engine/events.ts';
import { lightning } from '../engine/rain.ts';
import type { SoundHandle, SoundName, SoundOptions } from '../engine/sounds.ts';
import { type Bank, startLoop } from './bank.ts';
import type { SoundLook } from './catalogue.ts';
import { type Character, City, createNearest } from './city.ts';
import { Glide } from './glide.ts';
import { clamp, smoothstep } from './hearing.ts';
import type { Listener } from './listener.ts';
import type { Mixer } from './mixer.ts';
import type { Surroundings } from './surroundings.ts';
import type { Voices } from './voices.ts';

/** Sounds that come from all around. */
const BEDS = ['gulls', 'crowd', 'traffic', 'wind', 'rain', 'rain-roof'] as const;
type Bed = (typeof BEDS)[number];
export type Levels = Record<Bed, number>;

/** Seconds between two looks at the map. */
const LOOK = 0.4;
/** Hours at which the cathedral's bells ring. */
const BELLS: readonly number[] = [9, 12, 15, 18];
const BELL_HEIGHT = 80;
/** Seconds between two trains. */
const TRAINS = { least: 100, most: 260 };
/** Nearer than this, in metres, the player would see that there is no train. */
const TRAIN_GAP = 140;
const RIVER: SoundLook = { bus: 'world', volume: 0.2, near: 12, reach: 170, priority: 0.8 };

const WINDS: Readonly<Record<Weather, number>> = { clear: 0.15, brokenCloud: 0.25, overcast: 0.35, drizzle: 0.35, heavyRain: 0.6, fog: 0.05, storm: 1 };

interface BedSound {
  readonly gain: Glide;
  readonly cutoff: Glide;
  readonly source: AudioBufferSourceNode;
  readonly output: GainNode;
}

export interface Conditions {
  hours: number;
  weather: Weather;
  /** How hard it rains, 0 to 1. */
  rain: number;
}

export interface Place {
  readonly character: Character;
  /** From 0 to 1. */
  readonly roads: number;
  /** Metres to the water. */
  readonly river: number;
}

/** How busy the streets are, from 0 to 1: quiet at night, with a rush in the morning and in the afternoon. */
export function trafficAt(hours: number): number {
  const rush = (at: number): number => Math.exp(-(((hours - at) / 1.2) ** 2));
  return clamp(0.18 + 0.52 * smoothstep(5, 8, hours) * (1 - smoothstep(19, 23.5, hours)) + 0.3 * (rush(8.3) + rush(17.2)), 0, 1);
}

const daylight = (hours: number): number => smoothstep(5, 7.5, hours) * (1 - smoothstep(18, 21, hours));

/** How loud each sound is. `inside` is 1 for someone in a car, and `roof` how much of the sky is covered. */
export function levelsOf({ hours, weather, rain }: Conditions, { character, roads, river }: Place, inside: number, roof: number, out: Levels): Levels {
  const dry = 1 - 0.85 * rain;
  const calm = 1 - 0.5 * smoothstep(0.5, 1, WINDS[weather]);
  const cabin = 1 - 0.45 * inside;
  const people = smoothstep(7, 11, hours) * (1 - smoothstep(18, 23, hours));
  const shore = 1 - smoothstep(40, 350, river);
  out.gulls = 0.34 * Math.max(character.gulls, shore * 0.7) * (0.04 + 0.96 * daylight(hours)) * dry * calm * cabin * (1 - 0.7 * roof);
  out.crowd = 0.22 * character.crowd * people * dry * cabin * (1 - 0.5 * roof);
  out.traffic = 0.5 * Math.max(roads, character.traffic * 0.45) * trafficAt(hours) * cabin * (1 - 0.6 * roof);
  out.wind = 0.42 * WINDS[weather] * (0.35 + 0.65 * character.wind) * cabin * (1 - 0.7 * roof);
  const falling = Math.sqrt(rain);
  out.rain = 0.42 * falling * (1 - 0.6 * roof) * (1 - 0.5 * inside);
  // On the roof of the car, which stands in the rain only outside a tunnel.
  out['rain-roof'] = 0.4 * falling * inside * (1 - roof);
  return out;
}

export class Ambience {
  readonly #city = new City();
  readonly #random: () => number;
  readonly #play: (name: SoundName, options: SoundOptions) => SoundHandle;
  readonly #beds: Readonly<Record<Bed, BedSound>>;
  readonly #levels: Levels = { 'gulls': 0, 'crowd': 0, 'traffic': 0, 'wind': 0, 'rain': 0, 'rain-roof': 0 };
  readonly #river: SoundHandle;
  readonly #shore = createNearest();
  readonly #track = createNearest();
  readonly #point: Vec3 = { x: 0, y: 0, z: 0 };
  readonly #conditions: Conditions = { hours: 12, weather: 'brokenCloud', rain: 0 };
  #place: { character: Character; roads: number; river: number };
  #hour = -1;
  #look = 0;
  #train: number;
  #flashes = lightning.count;
  #time = 0;

  constructor(mixer: Mixer, bank: Bank, voices: Voices, play: (name: SoundName, options: SoundOptions) => SoundHandle, random: () => number) {
    const { context } = mixer;
    this.#random = random;
    this.#play = play;
    this.#place = { character: this.#city.characterAt(0, 0), roads: 0, river: Infinity };
    this.#train = 25 + random() * 40;
    const beds = {} as Record<Bed, BedSound>;
    for (const name of BEDS) {
      const output = context.createGain();
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.5;
      filter.connect(output).connect(mixer.input('world'));
      const gain = new Glide(output.gain, 0.4, 0.01);
      gain.jump(0, context.currentTime);
      beds[name] = { gain, cutoff: new Glide(filter.frequency, 0.3, 0.02), source: startLoop(context, bank[name], filter, random()), output };
    }
    this.#beds = beds;
    this.#river = voices.play(bank.river, RIVER, { at: this.#point });
  }

  setWeather(weather: Weather): void {
    this.#conditions.weather = weather;
  }

  setHours(hours: number): void {
    this.#conditions.hours = hours;
    const hour = Math.floor(hours);
    // Not when the game starts, and not when the time jumps.
    if (this.#hour >= 0 && hour === this.#hour + 1 && BELLS.includes(hour)) {
      this.#play('church-bells', { at: { ...this.#city.cathedral, y: BELL_HEIGHT } });
    }
    this.#hour = hour;
  }

  /** `inside` is whether the player sits in a vehicle. */
  update(listener: Listener, surroundings: Surroundings, rain: number, inside: boolean, now: number, dt: number): void {
    const ear = listener.position;
    this.#time += dt;
    this.#look -= dt;
    if (this.#look <= 0) {
      this.#look = LOOK;
      this.#city.riverFrom(ear.x, ear.z, this.#shore);
      this.#place = { character: this.#city.characterAt(ear.x, ear.z), roads: this.#city.roadNoiseAt(ear.x, ear.z), river: this.#shore.distance };
    }
    this.#point.x = this.#shore.x;
    this.#point.y = 1;
    this.#point.z = this.#shore.z;
    this.#river.move(this.#point);

    this.#conditions.rain = rain;
    const { roof } = surroundings;
    const levels = levelsOf(this.#conditions, this.#place, Number(inside), roof, this.#levels);
    // Gusts, a few seconds long and never the same.
    const t = this.#time;
    const gust = 1 + 0.35 * Math.sin(t * 0.53) * Math.sin(t * 0.19 + 1) + 0.2 * Math.sin(t * 1.3 + 2);
    for (const name of BEDS) {
      const { gain, cutoff } = this.#beds[name];
      gain.to(levels[name] * (name === 'wind' ? gust : 1), now);
      cutoff.to((name === 'crowd' ? 2200 : 16_000) * (1 - 0.85 * roof) * (inside && name !== 'rain-roof' ? 0.35 : 1), now);
    }
    this.#runTrains(ear, dt);
    this.#thunder(ear);
  }

  /** Trains in the distance, until there are real ones (#51). */
  #runTrains(ear: Readonly<Vec3>, dt: number): void {
    this.#train -= dt;
    if (this.#train > 0) return;
    this.#train = TRAINS.least + this.#random() * (TRAINS.most - TRAINS.least);
    const { x, z, distance } = this.#city.railFrom(ear.x, ear.z, this.#track);
    if (distance < TRAIN_GAP) return;
    const at = { x, y: ear.y, z };
    this.#play('train-pass', { at });
    if (this.#random() < 0.35) this.#play('train-horn', { at });
  }

  #thunder(ear: Readonly<Vec3>): void {
    if (lightning.count === this.#flashes) return;
    this.#flashes = lightning.count;
    const away = 250 + this.#random() * 700;
    this.#play('rumble', { at: { x: ear.x + lightning.x * away, y: ear.y + 150, z: ear.z + lightning.z * away }, volume: 2.2 });
  }

  dispose(): void {
    this.#river.stop(0);
    for (const { source, output } of Object.values(this.#beds)) {
      source.stop();
      output.disconnect();
    }
  }
}

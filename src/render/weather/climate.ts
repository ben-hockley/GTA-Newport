/** Which weather it is, what comes next, and what it does to the streets. Runs without a graphics card. */
import type { GameEvents, Weather } from '../../engine/events.ts';
import { numberIn, record } from '../../engine/saves.ts';
import { WEATHER_LOOKS } from '../sky/look.ts';

interface Kind {
  /** Shortest and longest spell, in game hours. One takes two real minutes. */
  readonly hours: readonly [least: number, most: number];
  /** What may follow, and how likely each is compared with the others. */
  readonly next: Readonly<Partial<Record<Weather, number>>>;
  /** How hard it rains, 0 to 1. */
  readonly rain: number;
  /** How wet the streets get if it lasts. */
  readonly soak: number;
  /** How fast they dry, compared with a cloudy day. */
  readonly drying: number;
}

/** Cloud comes between everything else, so the sky never goes from clear to storm at once. */
export const KINDS: Readonly<Record<Weather, Kind>> = {
  clear: { hours: [1.5, 4], next: { brokenCloud: 1 }, rain: 0, soak: 0, drying: 1.6 },
  brokenCloud: { hours: [2.5, 6], next: { overcast: 6, clear: 3, drizzle: 1 }, rain: 0, soak: 0, drying: 1.2 },
  overcast: { hours: [2.5, 6], next: { drizzle: 4, brokenCloud: 4, heavyRain: 2, fog: 1 }, rain: 0, soak: 0, drying: 0.8 },
  drizzle: { hours: [1.5, 4], next: { overcast: 5, heavyRain: 3, brokenCloud: 1 }, rain: 0.3, soak: 0.6, drying: 0.5 },
  heavyRain: { hours: [1, 3], next: { drizzle: 5, overcast: 3, storm: 2 }, rain: 0.8, soak: 1, drying: 0.5 },
  fog: { hours: [1.5, 3], next: { overcast: 3, brokenCloud: 1 }, rain: 0, soak: 0.25, drying: 0.4 },
  storm: { hours: [0.7, 1.8], next: { heavyRain: 3, drizzle: 1 }, rain: 1, soak: 1, drying: 0.5 },
};

/** Real seconds in a game hour, while a day takes 48 minutes. */
const HOUR = 120;
/** Seconds in which rain, visibility and the sky turn from one weather to another. As in `sky.ts`. */
const BLEND = 25;
/** Seconds in which steady rain at full strength soaks a dry street. */
const SOAKING = 55;
/** Seconds in which a soaked street dries on a cloudy day. */
const DRYING = 420;
/** Visibility in metres is one divided by this and by the haze of the weather. */
const CLEAR_AIR = 0.00034;
/** Changes smaller than these are not worth telling anyone. */
const NOTICE = { wetness: 0.01, roadGrip: 0.004, visibility: 0.02 };

/** mulberry32: the same seed always gives the same weather. */
class Dice {
  /** Saved, so that a loaded game goes on with the weather that it would have had. */
  state: number;

  constructor(seed: number) {
    this.state = seed | 0;
  }

  roll(): number {
    const state = (this.state = (this.state + 0x6d2b79f5) | 0);
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

const seen = (weather: Weather): number => 1 / (CLEAR_AIR * WEATHER_LOOKS[weather].haze);

type Report = { -readonly [K in keyof GameEvents['weatherChanged']]: GameEvents['weatherChanged'][K] };

export class Climate {
  /** The current weather, or the one being blended to. */
  weather: Weather;
  /** 0 to 1, how hard it rains at the moment. */
  rain: number;
  /** 0 dry to 1 soaked. */
  wetness: number;
  /** Metres. */
  visibility: number;
  /** Keeps the weather as it is until something calls `set`. */
  held = false;
  readonly #dice: Dice;
  readonly #told: Report = { weather: 'clear', wetness: NaN, roadGrip: NaN, visibility: NaN };
  /** Game hours until it turns. */
  #left: number;

  constructor(weather: Weather = 'brokenCloud', seed = 1) {
    this.#dice = new Dice(seed);
    this.weather = weather;
    this.rain = KINDS[weather].rain;
    this.wetness = KINDS[weather].soak;
    this.visibility = seen(weather);
    this.#left = this.#spell(weather);
  }

  /** 1 on a dry road. Standing water takes a little more than a film does. */
  get roadGrip(): number {
    return 1 - 0.24 * this.wetness - 0.08 * this.rain * this.wetness;
  }

  /** Turns to a weather, slowly or with everything as if it had lasted a while. */
  set(weather: Weather, atOnce = false): void {
    this.weather = weather;
    this.#left = this.#spell(weather);
    if (!atOnce) return;
    const { rain, soak } = KINDS[weather];
    this.rain = rain;
    this.wetness = soak;
    this.visibility = seen(weather);
  }

  get saved(): { weather: Weather; rain: number; wetness: number; left: number; dice: number } {
    return { weather: this.weather, rain: this.rain, wetness: this.wetness, left: this.#left, dice: this.#dice.state };
  }

  /** From a saved game. Weather that is held stays. */
  restore(data: unknown): void {
    if (this.held) return;
    const { weather, rain, wetness, left, dice } = record(data);
    if (typeof weather !== 'string' || !Object.hasOwn(KINDS, weather)) return;
    this.set(weather as Weather, true);
    this.rain = numberIn(rain, 0, 1, this.rain);
    this.wetness = numberIn(wetness, 0, 1, this.wetness);
    this.#left = numberIn(left, 0, 24, this.#left);
    this.#dice.state = numberIn(dice, -(2 ** 31), 2 ** 31 - 1, this.#dice.state) | 0;
  }

  /** `hours` of the game have passed: a tiny share of one in each step, or several after a sleep. */
  advance(hours: number): void {
    if (!(hours > 0)) return;
    if (!this.held) {
      this.#left -= hours;
      // Only once, even after a long jump, so that the sky has one change to make and not five.
      if (this.#left <= 0) this.set(this.#pick());
    }
    const seconds = hours * HOUR;
    const { rain, soak, drying } = KINDS[this.weather];
    const share = 1 - Math.exp((-seconds * 3) / BLEND);
    this.rain += (rain - this.rain) * share;
    this.visibility *= (seen(this.weather) / this.visibility) ** share;
    if (this.wetness < soak) {
      // Fog and drizzle wet the ground too, only slower.
      this.wetness = Math.min(soak, this.wetness + (seconds / SOAKING) * Math.max(this.rain, 0.08));
    } else {
      this.wetness = Math.max(soak, this.wetness - (seconds / DRYING) * drying);
    }
  }

  /** What to tell everyone, or undefined if they know it already. The same object every time. */
  news(): Readonly<Report> | undefined {
    const told = this.#told;
    const { weather, wetness, roadGrip, visibility } = this;
    // Puddles must end up quite dry, and quite full, however small the last step is.
    const settled = (wetness === 0 || wetness === 1) && told.wetness !== wetness;
    const same = weather === told.weather
      && Math.abs(wetness - told.wetness) < NOTICE.wetness
      && Math.abs(roadGrip - told.roadGrip) < NOTICE.roadGrip
      && Math.abs(visibility / told.visibility - 1) < NOTICE.visibility;
    if (same && !settled) return undefined;
    Object.assign(told, { weather, wetness, roadGrip, visibility });
    return told;
  }

  #spell(weather: Weather): number {
    const [least, most] = KINDS[weather].hours;
    return least + (most - least) * this.#dice.roll();
  }

  #pick(): Weather {
    const options = Object.entries(KINDS[this.weather].next) as [Weather, number][];
    let ticket = this.#dice.roll() * options.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [weather, weight] of options) {
      ticket -= weight;
      if (ticket <= 0) return weather;
    }
    return this.weather;
  }
}

/** The tide of the Usk: how high the water stands and which way it runs, from the time in the game. */
import { HIGH_WATER, LOW_WATER } from '../terrain/format.ts';

/** Hours from one high water to the next. */
export const TIDE_HOURS = 12.42;
/** High water on the first day. The game starts at 09:30, on a falling tide. */
const FIRST_HIGH = 7.5;

const MIDDLE = (HIGH_WATER + LOW_WATER) / 2;
const REACH = (HIGH_WATER - LOW_WATER) / 2;

/** Metres per second in mid-channel: what the river always brings down, and what the tide adds at its fastest. */
const RIVER = 0.2;
const TIDAL = 0.75;

/** Further than this between two moments is a jump in time, not a rising tide, in metres. */
const JUMP = 0.25;

const phase = (day: number, hours: number): number => ((day * 24 + hours - FIRST_HIGH) / TIDE_HOURS) * 2 * Math.PI;

/** Height of the water in world metres. */
export function tideLevel(day: number, hours: number): number {
  return MIDDLE + REACH * Math.cos(phase(day, hours));
}

/** Speed of the water in mid-channel, in m/s: positive towards the sea, negative while the tide comes in. */
export function tideStream(day: number, hours: number): number {
  return RIVER + TIDAL * Math.sin(phase(day, hours));
}

/** The tide right now. The time comes once per game minute, so this glides from each one to the next. */
export class Tide {
  level = tideLevel(0, 9.5);
  stream = tideStream(0, 9.5);
  #level = this.level;
  #stream = this.stream;
  #held = false;

  /** For `timeChanged`. */
  set(day: number, hours: number): void {
    if (this.#held) return;
    this.#level = tideLevel(day, hours);
    this.#stream = tideStream(day, hours);
    if (Math.abs(this.#level - this.level) > JUMP) this.#arrive();
  }

  /** Stops the tide at a share of its height, 0 for low water and 1 for high, to look at it. */
  hold(share: number): void {
    this.#held = true;
    this.#level = LOW_WATER + (HIGH_WATER - LOW_WATER) * Math.min(1, Math.max(0, share));
    this.#stream = RIVER * 2;
    this.#arrive();
  }

  /** Lets it move with the clock again, from the next game minute on. */
  release(): void {
    this.#held = false;
  }

  advance(dt: number): void {
    const share = 1 - Math.exp(-dt / 1.5);
    this.level += (this.#level - this.level) * share;
    this.stream += (this.#stream - this.stream) * share;
  }

  #arrive(): void {
    this.level = this.#level;
    this.stream = this.#stream;
  }
}

/** `/?tide=high`, `low`, or a number from 0 to 1. Undefined if there is none. */
export function readTide(value: string | null): number | undefined {
  if (value === null || value === '') return undefined;
  const share = value === 'high' ? 1 : value === 'low' ? 0 : Number(value);
  return Number.isFinite(share) ? share : undefined;
}

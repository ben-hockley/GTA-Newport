/** The rules of a race, whoever drives and whatever is drawn. */
import type { Vec3 } from '../../engine/contracts.ts';
import { LINE_STRIDE, type Racer } from '../../engine/racing.ts';
import type { Course, Gate } from './courses.ts';

/** Metres from the middle of a gate that count as through it, and up or down. */
export const [WIDE, TALL] = [14, 7];
/** Seconds from the grid to the start. */
export const COUNTDOWN = 3;

export class Race {
  readonly course: Course;
  readonly #racers: readonly Racer[];
  /** Below 0 it has not begun. */
  time = -COUNTDOWN;
  /** Gates that are behind the player. */
  passed = 0;
  /** Where the player is, in metres along the line. */
  metres: number;
  /** Those who have crossed the finish, in that order. */
  readonly #home: Racer[] = [];
  /** Of the player, once it is over. */
  finished: { readonly seconds: number; readonly place: number } | undefined;

  /** `from` is the player's place on the grid, in metres along the line. */
  constructor(course: Course, racers: readonly Racer[], from = course.start) {
    this.course = course;
    this.#racers = racers;
    this.metres = from;
  }

  get field(): number {
    return this.#racers.length + 1;
  }

  get gate(): Gate | undefined {
    return this.course.gates[this.passed];
  }

  get after(): Gate | undefined {
    return this.course.gates[this.passed + 1];
  }

  /** From 1. */
  get lap(): number {
    return Math.min(Math.max(1, this.course.file.laps), Math.floor(this.passed / this.course.inLap) + 1);
  }

  /** From 1. Those who are out are behind the player for good. */
  get place(): number {
    if (this.finished) return this.finished.place;
    let place = 1;
    for (const racer of this.#racers) if (this.#home.includes(racer) || (!racer.out && racer.metres > this.metres)) place++;
    return place;
  }

  /** Returns whether a gate was passed. */
  step(dt: number, at: Readonly<Vec3>): boolean {
    if (this.finished) return false;
    this.time += dt;
    if (this.time < 0) return false;
    for (const racer of this.#racers) if (racer.metres >= this.course.finish && !this.#home.includes(racer)) this.#home.push(racer);
    const { gate } = this;
    if (!gate) return false;
    this.#follow(at, gate);
    if (Math.hypot(at.x - gate.x, at.z - gate.z) > WIDE || Math.abs(at.y - gate.y) > TALL) return false;
    this.passed++;
    this.metres = Math.max(this.metres, gate.metres);
    if (!this.gate) this.finished = { seconds: this.time, place: this.#home.length + 1 };
    return true;
  }

  /** The closest place on the line, between the last gate and the next one. */
  #follow({ x, z }: Readonly<Vec3>, gate: Gate): void {
    const { line, gates, start } = this.course;
    let least = Infinity;
    const from = Math.floor((gates[this.passed - 1]?.metres ?? start - 45) / LINE_STRIDE);
    for (let i = Math.max(0, from); i * LINE_STRIDE <= gate.metres; i++) {
      const point = line[i];
      if (!point) return;
      const away = (point.x - x) ** 2 + (point.z - z) ** 2;
      if (away >= least) continue;
      least = away;
      this.metres = i * LINE_STRIDE;
    }
  }
}

/** The medal for this many seconds: 0 is gold, 2 bronze, and 3 none. */
export function medalFor(seconds: number, medals: readonly number[]): number {
  const medal = medals.findIndex((most) => seconds <= most);
  return medal < 0 ? medals.length : medal;
}

/** Such as 1:23.4. */
export function clock(seconds: number): string {
  const tenths = Math.max(0, Math.floor(seconds * 10 + 1e-6));
  return `${String(Math.floor(tenths / 600))}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${String(tenths % 10)}`;
}

export const ordinal = (place: number): string => `${String(place)}${['th', 'st', 'nd', 'rd'][place < 4 ? place : 0] ?? 'th'}`;

/**
 * One train and its driver: how fast it goes, where it stops, and when its doors are open. Plain numbers, so that tests can
 * run a whole journey in no time.
 */
import { CARS, type CarKind } from './cars.ts';
import type { Path } from './line.ts';

export type ServiceKind = 'passenger' | 'freight';

export const SETS: Readonly<Record<ServiceKind, readonly CarKind[]>> = {
  passenger: ['cab', 'coach', 'coach', 'cab'],
  freight: ['loco', 'hopper', 'hopper', 'hopper', 'box1', 'box2', 'box3', 'box1', 'hopper', 'hopper', 'box2'],
};

interface Manner {
  /** Metres a second, and a second squared. */
  readonly top: number;
  readonly pull: number;
  readonly brake: number;
  readonly panic: number;
  /** Sideways in curves. */
  readonly lean: number;
}

const MANNERS: Readonly<Record<ServiceKind, Manner>> = {
  passenger: { top: 30, pull: 0.95, brake: 0.95, panic: 1.6, lean: 1.6 },
  freight: { top: 20, pull: 0.25, brake: 0.45, panic: 0.8, lean: 1 },
};

/** Seconds that the doors stay open, and that they take to move. */
const DWELL = 15;
export const DOOR_TIME = 1.6;
/** Metres between two places at which the speed is known. */
const GRID = 5;
/** Metres a second at which it pushes something off the track that does not move by itself. */
const NUDGE = 2.2;

export interface Stop {
  readonly name: string;
  /** Where the front of the train stops: metres along its way. */
  readonly at: number;
  /** The side of the platform, for someone who looks ahead. */
  readonly side: 1 | -1;
}

export interface Journey {
  readonly kind: ServiceKind;
  readonly track: number;
  /** 1 goes east, the way the paths go, and -1 back. */
  readonly way: 1 | -1;
  readonly stops: readonly Stop[];
  /** Metres along its way between which a train with the player on it stays. */
  readonly keep: { readonly from: number; readonly to: number };
}

/** What the driver sees. */
export interface Outlook {
  /** The player is in or on the train. */
  aboard: boolean;
  /** Metres from whatever end goes ahead to the nearest thing in the way, or Infinity. */
  blocked: number;
  /** It is a person, whom the driver will not push. */
  person: boolean;
  /** Someone stands in a doorway. */
  doorway: boolean;
}

export const CLEAR: Readonly<Outlook> = { aboard: false, blocked: Infinity, person: false, doorway: false };

const LIMITS = new Map<string, Float32Array>();

export class Train {
  readonly journey: Journey;
  readonly cars: readonly CarKind[];
  readonly length: number;
  readonly path: Path;
  /** Metres along its way that its front has come. */
  at: number;
  speed = 0;
  /** 1 goes ahead and -1 back, when the player was not to be taken off the map. */
  run: 1 | -1 = 1;
  /** 0 shut, 1 open, and the side: 1 is the right one. */
  doors = 0;
  side: 1 | -1 = 1;
  /** Seconds left of a halt. */
  wait = 0;
  braking = false;
  /** Seconds since something was in the way of a train that stands. */
  #held = 0;
  /** The next stop, counted in the direction in which it goes now. */
  #served = -1;
  /** Turns back after this halt. */
  #turns = false;
  readonly #manner: Manner;
  readonly #limits: Float32Array;
  onHorn: () => void = () => undefined;
  onDoors: (open: boolean, stop: Stop | undefined) => void = () => undefined;
  /** It will not go on, because the player would leave the map. */
  onEnd: () => void = () => undefined;

  constructor(journey: Journey, path: Path) {
    this.journey = journey;
    this.path = path;
    this.cars = SETS[journey.kind];
    this.length = this.cars.reduce((sum, car) => sum + CARS[car].pitch, 0);
    this.at = this.length + 1;
    this.#manner = MANNERS[journey.kind];
    this.speed = this.#manner.top * 0.8;
    const key = `${String(journey.track)} ${journey.kind}`;
    let limits = LIMITS.get(key);
    if (limits?.length !== Math.ceil(path.length / GRID) + 1) {
      limits = Float32Array.from({ length: Math.ceil(path.length / GRID) + 1 }, (_, i) => {
        const bend = Math.max(...[-6, -3, 0, 3, 6].map((d) => Math.abs(path.bend(i * GRID + d))));
        return Math.min(this.#manner.top, Math.sqrt(this.#manner.lean / Math.max(1e-5, bend)));
      });
      LIMITS.set(key, limits);
    }
    this.#limits = limits;
  }

  /** Past the far end of the line, or back at the one it came from. */
  get gone(): boolean {
    return this.run > 0 ? this.at > this.path.length - 1 : this.at < this.length + 1;
  }

  /** Metres along the path of a place that is `behind` metres behind the front. */
  along(behind: number): number {
    const s = this.at - behind;
    return this.journey.way > 0 ? s : this.path.length - s;
  }

  /** The most that a place on its way allows. */
  #limit(at: number): number {
    const s = this.journey.way > 0 ? at : this.path.length - at;
    return this.#limits[Math.min(this.#limits.length - 1, Math.max(0, Math.round(s / GRID)))] ?? this.#manner.top;
  }

  /** The place where it stops next, for the end that goes ahead, or Infinity. Backwards, its front stops where it did before. */
  #target(aboard: boolean): { left: number; turns: boolean; stop: number } {
    const { stops, keep } = this.journey;
    let [left, turns, found] = [Infinity, false, -1];
    stops.forEach(({ at }, i) => {
      const away = (at - this.at) * this.run;
      if (i !== this.#served && away > -0.5 && away < left) [left, found] = [away, i];
    });
    if (aboard) {
      const end = this.run > 0 ? keep.to - this.at : this.at - this.length - keep.from;
      if (end < left) [left, turns, found] = [Math.max(0, end), true, -1];
    }
    return { left, turns, stop: found };
  }

  step(dt: number, { aboard, blocked, person, doorway }: Readonly<Outlook>): void {
    const { pull, brake, panic } = this.#manner;
    if (this.wait > 0) {
      this.#halt(dt, aboard, doorway);
      return;
    }
    if (this.doors > 0) {
      if (doorway) this.wait = 2;
      else this.doors = Math.max(0, this.doors - dt / DOOR_TIME);
      return;
    }
    const target = this.#target(aboard);
    // How fast it may go now, so that it can keep to every limit ahead.
    let most = Infinity;
    const reach = (this.speed * this.speed) / (2 * brake) + 30;
    const lead = this.run > 0 ? this.at : this.at - this.length;
    for (let d = 0; d <= this.length; d += 10) most = Math.min(most, this.#limit(lead - this.run * d));
    for (let d = GRID; d < reach; d += GRID) most = Math.min(most, Math.sqrt(this.#limit(lead + this.run * d) ** 2 + 2 * brake * Math.max(0, d - GRID)));
    if (target.left < reach) most = Math.min(most, Math.sqrt(2 * brake * Math.max(0, target.left - 0.02)));

    let hard = false;
    if (blocked < Infinity) {
      // The brakes will not be enough if it is close. That is the point of a train.
      const gap = blocked - 6;
      hard = gap < (this.speed * this.speed) / (2 * brake) + this.speed * 1.5;
      if (hard || gap <= 0) most = Math.min(most, Math.sqrt(2 * panic * 0.9 * Math.max(0, gap)));
      if (this.speed < 0.3 && gap <= 1) {
        this.#held += dt;
        if (!person && this.#held > 9) [most, hard] = [NUDGE, false];
        if (Math.floor(this.#held / 7) !== Math.floor((this.#held - dt) / 7)) this.onHorn();
      } else if (!person && this.#held > 9 && this.speed <= NUDGE + 0.1) most = Math.max(most, NUDGE);
    } else this.#held = 0;
    if (hard && !this.braking && this.speed > 4) this.onHorn();
    this.braking = hard && this.speed > most;

    if (this.speed > most) this.speed = Math.max(most, this.speed - (hard ? panic : brake * 1.25) * dt);
    else this.speed = Math.min(most, this.speed + pull * dt);
    // A last crawl, so that it arrives.
    if (target.left < Infinity && target.left > 0.02 && blocked === Infinity) this.speed = Math.max(this.speed, Math.min(0.25, target.left / dt));
    const move = Math.min(this.speed * dt, Math.max(0, target.left));
    this.at += move * this.run;
    if (target.left - move > 0.03) return;
    this.speed = 0;
    this.#served = target.stop;
    this.#turns = target.turns;
    if (target.turns) {
      this.wait = 9;
      this.onEnd();
      return;
    }
    this.side = this.journey.stops[target.stop]?.side ?? 1;
    this.wait = DWELL;
    this.onDoors(true, this.journey.stops[target.stop]);
  }

  #halt(dt: number, aboard: boolean, doorway: boolean): void {
    this.wait -= dt;
    if (!this.#turns) this.doors = Math.min(1, this.doors + dt / DOOR_TIME);
    if (this.wait > 0) return;
    if (doorway && this.doors > 0) {
      this.wait = 2;
      return;
    }
    this.wait = 0;
    if (this.#turns) {
      this.#turns = false;
      if (aboard) this.run = this.run > 0 ? -1 : 1;
    } else this.onDoors(false, this.journey.stops[this.#served]);
  }
}

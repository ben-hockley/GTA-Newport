/** What drivers do about horns, crashes, guns and explosions. */
import type { Vec3 } from '../../engine/contracts.ts';
import type { Car } from './car.ts';
import type { Drivers } from './drivers.ts';
import type { Simulation } from './simulation.ts';

/** Shouted through the window. Voices come with #38. */
const LINES = {
  crash: ['Oi! Look what you\'ve done to my car!', 'Are you blind or what, butt?', 'That\'s coming out of your pocket, that is!', 'Where did you learn to drive? The dodgems?'],
  horn: ['Alright, alright, keep your hair on!', 'Go round, then!', 'What\'s your hurry, mun?', 'I\'m going, I\'m going!'],
  blocked: ['Shift it, will you?', 'Get out of the road, mun!', 'Some of us have got work to go to!', 'Come on, butt, move!'],
  guns: ['They\'ve got a gun!', 'Get down! Get down!', 'Go, go, go!', 'I\'m not dying in Newport!'],
} as const;
export type Shout = keyof typeof LINES;

/** m/s: a crash that nobody drives on from. */
const WRECKED = 11;
/** Metres from a shot within which people at the wheel are afraid, and from an explosion as a multiple of its radius. */
const [AFRAID, BLAST] = [95, 7];

export interface Voices {
  /** Whether the player is close enough to hear and see it. */
  hears(car: Car): boolean;
  say(text: string): void;
}

export class Reactions {
  readonly #simulation: Simulation;
  readonly #drivers: Pick<Drivers, 'getOut'>;
  readonly #voices: Voices;
  readonly #random: () => number;
  /** Seconds until someone may shout again, and until the player's horn counts again. */
  #quiet = 0;
  #horn = 0;
  readonly #fleeing: Car[] = [];

  constructor(simulation: Simulation, drivers: Pick<Drivers, 'getOut'>, voices: Voices, random: () => number) {
    this.#simulation = simulation;
    this.#drivers = drivers;
    this.#voices = voices;
    this.#random = random;
  }

  step(dt: number): void {
    this.#quiet -= dt;
    this.#horn -= dt;
    // Those who cannot drive away run.
    for (let i = this.#fleeing.length - 1; i >= 0; i--) {
      const car = this.#fleeing[i];
      if (!car) continue;
      if (car.panic > 0 && car.mood === 'drives') {
        if (car.stuck < 1.5 + car.temper.nerve * 3 || !this.#drivers.getOut(car)) continue;
        this.#simulation.giveUp(car);
      }
      this.#fleeing.splice(i, 1);
    }
  }

  shout(car: Car, about: Shout): void {
    if (this.#quiet > 0 || !this.#voices.hears(car)) return;
    this.#quiet = 5;
    const lines = LINES[about];
    this.#voices.say(lines[Math.floor(this.#random() * lines.length)] ?? lines[0]);
  }

  /** The player sounds the horn from a car at this place that faces this way. */
  horn({ x, z }: Readonly<Vec3>, fx: number, fz: number): void {
    if (this.#horn > 0) return;
    this.#horn = 1.2;
    let nearest: Car | undefined;
    let least = 26;
    for (const car of this.#simulation.cars) {
      if (car.mood !== 'drives' && car.mood !== 'stopped') continue;
      const [dx, dz] = [car.vehicle.position.x - x, car.vehicle.position.z - z];
      const along = dx * fx + dz * fz;
      if (along < 1 || along > least || Math.abs(dx * -fz + dz * fx) > 2.6) continue;
      least = along;
      nearest = car;
    }
    if (!nearest) return;
    if (nearest.mood === 'stopped') nearest.shaken = Math.min(nearest.shaken, 1);
    if (nearest.reason === 'signal') {
      // There is nothing to be done at a red light, except to say so.
      if (nearest.temper.nerve > 0.5) this.#simulation.honk(nearest, 0.5);
      if (nearest.temper.nerve > 0.7) this.shout(nearest, 'horn');
      return;
    }
    if (nearest.temper.nerve < 0.75) nearest.nudged = 6;
    else this.#simulation.honk(nearest, 0.9);
    if (this.#random() < 0.4) this.shout(nearest, 'horn');
  }

  /** `player` is whether the player had a part in it. */
  crash(car: Car, strength: number, player: boolean): void {
    const { nerve } = car.temper;
    const simulation = this.#simulation;
    if (player) this.shout(car, 'crash');
    if (strength > WRECKED) {
      simulation.stop(car, 4);
      if (!this.#drivers.getOut(car)) simulation.giveUp(car);
      return;
    }
    if (car.panic > 0) return;
    if (player && nerve < 0.3 && strength > 3) {
      // Rather gets away from this.
      this.#scare(car, 9);
      return;
    }
    simulation.stop(car, 1.5 + Math.min(strength, 8) * (0.5 + this.#random() * 0.5));
    if (player && nerve > 0.6) simulation.honk(car, 1.2);
  }

  /** The car burns: out, as soon as it stands. Called again and again while it does. */
  fire(car: Car): void {
    this.#simulation.stop(car, 4);
    if (this.#drivers.getOut(car)) this.#simulation.giveUp(car);
  }

  /** Something frightening happens at a place. `reach` is how far away people mind. */
  danger(at: Readonly<Vec3>, reach: number): void {
    let first: Car | undefined;
    for (const car of this.#simulation.cars) {
      const { position, rotation: { x, y, z, w } } = car.vehicle;
      if (car.mood !== 'drives' && car.mood !== 'stopped') continue;
      const [dx, dz] = [at.x - position.x, at.z - position.z];
      const away = Math.hypot(dx, dz);
      if (away > reach) continue;
      first ??= car;
      car.mood = 'drives';
      this.#scare(car, 9 + this.#random() * 8);
      const ahead = (-2 * (x * z + w * y) * dx - (1 - 2 * (x * x + y * y)) * dz) / Math.max(away, 0.1);
      // Towards it: brakes hard, backs away and then goes another way.
      if (ahead > 0.6 && away > 6 && away < 42 && !car.vehicle.kinematic && car.v < 9 && car.backing <= 0) {
        car.backing = 1.5 + (1 - car.temper.nerve) * 1.5;
        if (car.temper.nerve < 0.35) car.stuck = 3;
      }
    }
    if (first) this.shout(first, 'guns');
  }

  shot(origin: Readonly<Vec3>, audible: number): void {
    this.danger(origin, Math.min(audible, AFRAID));
  }

  explosion(position: Readonly<Vec3>, radius: number): void {
    this.danger(position, Math.max(40, radius * BLAST));
  }

  #scare(car: Car, seconds: number): void {
    car.panic = Math.max(car.panic, seconds);
    if (!this.#fleeing.includes(car)) this.#fleeing.push(car);
  }
}

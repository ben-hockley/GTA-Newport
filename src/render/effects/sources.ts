/** What is let into the air, and when: plumes, sparks, bits and explosions. No drawing here. */
import { Vector3 } from 'three/webgpu';
import type { Vec3 } from '../../engine/contracts.ts';
import type { Debris, EffectSource, Plume } from '../../engine/effects.ts';
import { Kind, type Speck } from './particles.ts';

/** `Particles`, or something that counts for it in a test. */
export interface Sink {
  /** Fill it in and give it to `add`. */
  take(): Speck;
  add(speck: Readonly<Speck>): void;
}

/** Metres from the camera at which fires begin to use fewer particles, and beyond which nothing is seen of them. */
const [NEAR, FAR] = [35, 420];

/** Linear colours. */
const BITS: Readonly<Record<Debris, { readonly colours: readonly (readonly [number, number, number])[]; readonly size: number }>> = {
  glass: { colours: [[0.55, 0.62, 0.6], [0.36, 0.42, 0.41], [0.75, 0.8, 0.78]], size: 0.011 },
  metal: { colours: [[0.05, 0.05, 0.052], [0.02, 0.02, 0.02], [0.13, 0.13, 0.135]], size: 0.02 },
  stone: { colours: [[0.1, 0.095, 0.085], [0.05, 0.048, 0.045]], size: 0.022 },
};

class Burning implements Plume {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly spots: readonly Vector3[];
  flames = 0;
  smoke = 0;
  shade = 0.5;
  size = 0.5;
  ground = -Infinity;
  stopped = false;
  /** Parts of a particle that are still due. */
  flameDue = 0;
  smokeDue = 0;
  sparkDue = 0;

  constructor(at: Readonly<Vec3>, spots: readonly Readonly<Vec3>[]) {
    this.position.copy(at);
    this.spots = spots.map((spot) => new Vector3().copy(spot));
  }

  stop(): void {
    this.stopped = true;
  }
}

const from = new Vector3();

export class Sources implements EffectSource {
  /** Multiplies how much smoke and fire there is, for slower machines. */
  quality = 1;
  readonly #sink: Sink;
  readonly #random: () => number;
  readonly #eye: Vector3;
  readonly #plumes: Burning[] = [];

  /** `eye` is where the camera is, and is read again each time. */
  constructor(sink: Sink, random: () => number, eye: Vector3) {
    this.#sink = sink;
    this.#random = random;
    this.#eye = eye;
  }

  /** From -1 to 1. */
  #any(): number {
    return this.#random() * 2 - 1;
  }

  plume(at: Readonly<Vec3>, spots: readonly Readonly<Vec3>[] = []): Plume {
    const plume = new Burning(at, spots);
    this.#plumes.push(plume);
    return plume;
  }

  get burning(): number {
    return this.#plumes.length;
  }

  update(dt: number): void {
    for (let i = this.#plumes.length - 1; i >= 0; i--) {
      const plume = this.#plumes[i];
      if (!plume) continue;
      if (plume.stopped) this.#plumes.splice(i, 1);
      else this.#feed(plume, dt);
    }
  }

  #feed(plume: Burning, dt: number): void {
    const away = this.#eye.distanceTo(plume.position);
    if (away > FAR) return;
    // Far away fewer and larger ones look the same.
    const thinned = Math.min(1, Math.max(0.25, NEAR / Math.max(away, 1))) * this.quality;
    const { flames, smoke, size } = plume;
    const area = Math.min(9, 1 + size * size * 2);
    plume.flameDue += dt * flames * (22 + 12 * area) * thinned;
    plume.smokeDue += dt * smoke * (7 + 3 * Math.min(4, size * 1.6)) * thinned;
    plume.sparkDue += dt * flames * 3 * thinned;
    for (; plume.flameDue >= 1; plume.flameDue--) this.#flame(plume, thinned);
    for (; plume.smokeDue >= 1; plume.smokeDue--) this.#smoke(plume, thinned);
    for (; plume.sparkDue >= 1; plume.sparkDue--) this.#ember(plume);
  }

  /** Somewhere on what burns, more often near its middle. */
  #somewhere({ position, spots, size }: Burning, share: number): Vector3 {
    const spot = spots[Math.floor(this.#random() * spots.length)];
    if (spot) return from.set(spot.x + this.#any() * 0.35, spot.y, spot.z + this.#any() * 0.35);
    const [angle, out] = [this.#random() * Math.PI * 2, Math.sqrt(this.#random()) * size * share];
    return from.set(position.x + Math.cos(angle) * out, position.y, position.z + Math.sin(angle) * out);
  }

  #flame(plume: Burning, thinned: number): void {
    const at = this.#somewhere(plume, 0.8);
    const strong = 0.55 + 0.45 * plume.flames;
    const across = (0.22 + this.#random() * 0.24) * (0.65 + Math.min(1.6, plume.size) * 0.42) * strong / Math.sqrt(Math.max(thinned, 0.4));
    const speck = this.#sink.take();
    speck.x = at.x;
    speck.y = at.y - 0.05;
    speck.z = at.z;
    speck.vx = plume.velocity.x * 0.55 + this.#any() * 0.15;
    speck.vy = plume.velocity.y * 0.5 + 0.35 + this.#random() * 0.5;
    speck.vz = plume.velocity.z * 0.55 + this.#any() * 0.15;
    speck.drag = 0.8;
    speck.seconds = 0.65 + this.#random() * 0.55;
    speck.size = across;
    speck.grown = across * 0.8;
    speck.kind = Kind.flame;
    speck.stretch = 1.5 + this.#random() * this.#random() * 1.5;
    speck.opacity = 0.3;
    speck.heat = 1;
    this.#sink.add(speck);
  }

  #smoke(plume: Burning, thinned: number): void {
    const at = this.#somewhere(plume, 0.55);
    const { flames, smoke, shade, size } = plume;
    const speck = this.#sink.take();
    // Black smoke is soot. It rises off the tips of the flames.
    const dark = shade ** 0.6;
    const wide = (0.16 + size * 0.22) * (1 + flames * 0.7);
    speck.x = at.x;
    speck.y = at.y + flames * (0.5 + size * 0.7);
    speck.z = at.z;
    speck.vx = plume.velocity.x * 0.3 + 0.35 + this.#any() * 0.25;
    speck.vy = plume.velocity.y * 0.3 + 1 + this.#random() * 0.6 + flames * 1.5;
    speck.vz = plume.velocity.z * 0.3 + this.#any() * 0.25;
    speck.gravity = -0.12;
    speck.drag = 0.42;
    speck.seconds = (1.6 + this.#random() * 1.3) * (0.7 + smoke * 0.5 + flames * 0.7);
    speck.size = wide;
    speck.grown = (wide * 3.6 + 0.5 * smoke) * (0.8 + this.#random() * 0.5) / Math.sqrt(Math.max(thinned, 0.5));
    speck.opacity = Math.min(0.92, (0.3 + 0.48 * smoke) * (0.75 + dark * 0.45));
    speck.heat = flames > 0.3 ? 0.34 * flames : 0;
    speck.red = 0.62 * (1 - dark) + 0.022;
    speck.green = 0.62 * (1 - dark) + 0.02;
    speck.blue = 0.64 * (1 - dark) + 0.019;
    speck.ground = plume.ground;
    this.#sink.add(speck);
  }

  #ember(plume: Burning): void {
    const at = this.#somewhere(plume, 0.8);
    const speck = this.#sink.take();
    Object.assign(speck, {
      x: at.x, y: at.y + 0.4, z: at.z, vx: plume.velocity.x * 0.4 + this.#any() * 0.9 + 0.3, vy: 1.6 + this.#random() * 2.4, vz: plume.velocity.z * 0.4 + this.#any() * 0.9,
      gravity: -0.4, drag: 0.7, seconds: 0.7 + this.#random() * 1.1, size: 0.009, grown: 0.005, kind: Kind.spark, stretch: 0.014, heat: 5, red: 1, green: 0.42, blue: 0.1,
    });
    this.#sink.add(speck);
  }

  sparks(at: Readonly<Vec3>, way: Readonly<Vec3>, count: number): void {
    if (this.#eye.distanceToSquared(from.copy(at)) > 150 * 150) return;
    const spread = Math.hypot(way.x, way.y, way.z) * 0.55 + 0.6;
    for (let i = 0; i < count; i++) {
      const part = 0.4 + this.#random() * 0.9;
      const speck = this.#sink.take();
      Object.assign(speck, {
        x: at.x, y: at.y, z: at.z, vx: way.x * part + this.#any() * spread, vy: way.y * part + this.#any() * spread, vz: way.z * part + this.#any() * spread,
        gravity: 9.8, drag: 0.9, seconds: 0.18 + this.#random() * 0.5, size: 0.007 + this.#random() * 0.004, grown: 0.003, kind: Kind.spark, stretch: 0.024, heat: 7, red: 1, green: 0.5, blue: 0.17,
      });
      this.#sink.add(speck);
    }
  }

  debris(kind: Debris, at: Readonly<Vec3>, way: Readonly<Vec3>, count: number, spread: number): void {
    this.#throw(kind, at, way, count, spread, 0, at.y - 0.6);
  }

  /** The same, for bits that may glow, with the height of the ground if it is known. */
  #throw(kind: Debris, at: Readonly<Vec3>, way: Readonly<Vec3>, count: number, spread: number, heat: number, ground: number): void {
    if (this.#eye.distanceToSquared(from.copy(at)) > 120 * 120) return;
    const { colours, size } = BITS[kind];
    const wild = Math.hypot(way.x, way.y, way.z) * 0.5 + 0.7;
    for (let i = 0; i < count; i++) {
      const [red, green, blue] = colours[Math.floor(this.#random() * colours.length)] ?? [0.1, 0.1, 0.1];
      const part = 0.35 + this.#random() * 0.95;
      const wide = size * (0.5 + this.#random() * this.#random() * 2.2);
      const speck = this.#sink.take();
      Object.assign(speck, {
        x: at.x + this.#any() * spread, y: at.y + this.#any() * spread * 0.6, z: at.z + this.#any() * spread,
        vx: way.x * part + this.#any() * wild, vy: way.y * part + this.#any() * wild * 0.7 + 0.5, vz: way.z * part + this.#any() * wild,
        gravity: 9.8, drag: kind === 'glass' ? 0.9 : 0.5, seconds: 4 + this.#random() * 5, size: wide, grown: wide, kind: Kind.chip, red, green, blue, ground, heat: heat * (0.4 + this.#random() * 0.6),
      });
      this.#sink.add(speck);
    }
  }

  puff(at: Readonly<Vec3>, way: Readonly<Vec3>, size: number, shade: number, seconds: number): void {
    if (this.#eye.distanceToSquared(from.copy(at)) > 200 * 200) return;
    const count = Math.max(2, Math.round(3 + size * 2.5));
    const grey = 0.55 * (1 - shade) + 0.03;
    for (let i = 0; i < count; i++) {
      const part = 0.4 + this.#random() * 0.9;
      const speck = this.#sink.take();
      Object.assign(speck, {
        x: at.x + this.#any() * size * 0.12, y: at.y + this.#any() * size * 0.1, z: at.z + this.#any() * size * 0.12,
        vx: way.x * part + this.#any() * size * 0.6, vy: way.y * part + this.#random() * size * 0.5, vz: way.z * part + this.#any() * size * 0.6,
        gravity: 0.1, drag: 2.2, seconds: seconds * (0.6 + this.#random() * 0.7), size: size * 0.12, grown: size * (0.5 + this.#random() * 0.35), opacity: 0.42, red: grey, green: grey * 0.97, blue: grey * 0.92,
      });
      this.#sink.add(speck);
    }
  }

  /** A car or something like it goes up. `size` is 1 for one with a blast of 8 metres. */
  explode(at: Readonly<Vec3>, size: number, ground: number): void {
    const { x, y, z } = at;
    const away = this.#eye.distanceTo(from.copy(at));
    if (away > 900) return;
    const many = (count: number): number => Math.round(count * this.quality * (away > 160 ? 0.5 : 1));
    const add = (values: Partial<Speck>): void => {
      const speck = this.#sink.take();
      this.#sink.add(Object.assign(speck, values));
    };
    const low = Math.max(ground, y - 1.5 * size);
    // Dust that the blast drives along the ground.
    for (let i = 0; i < many(16); i++) {
      const [angle, out] = [(i + this.#random()) * 0.3927, (7 + this.#random() * 7) * size];
      add({ x, y: low + 0.35 * size, z, vx: Math.cos(angle) * out, vy: 0.3 + this.#random() * 0.7, vz: Math.sin(angle) * out, drag: 2.6, seconds: 1.5 + this.#random() * 1.3, size: 0.4 * size, grown: (1.5 + this.#random() * 0.8) * size, opacity: 0.4, red: 0.2, green: 0.18, blue: 0.155, ground: low });
    }
    // The black cloud that is left, and stays.
    for (let i = 0; i < many(20); i++) {
      const angle = this.#random() * Math.PI * 2;
      const out = Math.sqrt(this.#random()) * size;
      add({
        x: x + Math.cos(angle) * out, y: y + this.#random() * 1.2 * size, z: z + Math.sin(angle) * out, wait: 0.12 + this.#random() * 0.3,
        vx: Math.cos(angle) * out * 1.4 + 0.5, vy: (1.5 + this.#random() * 5) * Math.sqrt(size), vz: Math.sin(angle) * out * 1.4, gravity: -0.1, drag: 0.75, seconds: 3 + this.#random() * 3.2,
        size: 0.7 * size, grown: (1.9 + this.#random() * 1.3) * size, opacity: 0.72, heat: 0.3, red: 0.021, green: 0.019, blue: 0.018, ground: low,
      });
    }
    // Balls of burning petrol, which roll upwards as they cool.
    for (let i = 0; i < many(26); i++) {
      const [angle, up] = [i * 2.4 + this.#random() * 0.7, this.#random()];
      const out = (2.2 + this.#random() * 5) * size * Math.sqrt(1 - up * 0.75);
      add({
        x: x + Math.cos(angle) * 0.4 * size, y: y + up * 0.7 * size, z: z + Math.sin(angle) * 0.4 * size, wait: this.#random() * 0.06,
        vx: Math.cos(angle) * out, vy: (1.2 + up * 7) * size, vz: Math.sin(angle) * out, gravity: -1.6, drag: 2.3, seconds: 0.75 + this.#random() * 0.95,
        size: 0.45 * size, grown: (1.15 + this.#random() * 0.85) * size, opacity: 0.95, heat: 0.95 + this.#random() * 0.25, red: 0.025, green: 0.021, blue: 0.018, ground: low,
      });
    }
    // Streaks that trail smoke behind them.
    for (let i = 0; i < many(7); i++) {
      const [angle, rise, fast] = [i * 0.9 + this.#random(), 0.35 + this.#random() * 0.6, (9 + this.#random() * 7) * size];
      const [vx, vy, vz] = [Math.cos(angle) * fast * Math.cos(rise), Math.sin(rise) * fast, Math.sin(angle) * fast * Math.cos(rise)];
      for (let step = 0; step < 7; step++) {
        const time = 0.05 + step * 0.075;
        add({ x: x + vx * time, y: y + vy * time - 4.9 * time * time, z: z + vz * time, wait: time, vx: vx * 0.1, vy: vy * 0.1, vz: vz * 0.1, drag: 1.4, gravity: -0.2, seconds: 0.8 + this.#random() * 0.7, size: 0.12 * size, grown: (0.55 - step * 0.045) * size, opacity: 0.7, heat: 0.75 - step * 0.06, red: 0.03, green: 0.028, blue: 0.026, ground: low });
      }
    }
    for (let i = 0; i < many(70); i++) {
      const [angle, rise, fast] = [this.#random() * Math.PI * 2, this.#random() * 1.35, (5 + this.#random() * 17) * Math.sqrt(size)];
      add({ x, y, z, vx: Math.cos(angle) * Math.cos(rise) * fast, vy: Math.sin(rise) * fast, vz: Math.sin(angle) * Math.cos(rise) * fast, gravity: 9.8, drag: 0.8, seconds: 0.5 + this.#random() * 1.1, size: 0.015, grown: 0.006, kind: Kind.spark, stretch: 0.03, heat: 9, red: 1, green: 0.5, blue: 0.16 });
    }
    this.#throw('metal', at, { x: 0, y: 7.5 * Math.sqrt(size), z: 0 }, many(36), 0.7 * size, 0.7, low);
    this.#throw('glass', at, { x: 0, y: 4 * Math.sqrt(size), z: 0 }, many(30), 0.8 * size, 0, low);
    add({ x, y: y + 0.4 * size, z, seconds: 0.13, size: 2.4 * size, grown: 5.2 * size, kind: Kind.flash, heat: 5, red: 1, green: 0.8, blue: 0.5 });
  }
}

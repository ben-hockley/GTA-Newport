/** Everything that is seen of a shot, a blow and a fire. */
import { Vector3 } from 'three/webgpu';
import type { Vec3, World } from '../../../engine/contracts.ts';
import { type Lamp, lamps } from '../../../engine/lamps.ts';
import type { HitSurface, Impact } from '../ballistics.ts';
import { Cases } from './cases.ts';
import { type MarkKind, Marks } from './marks.ts';
import { grain, Particles, Shape } from './particles.ts';

interface Puff {
  readonly colour: readonly [number, number, number];
  readonly dust: number;
  readonly sparks: number;
  readonly mark?: { readonly kind: MarkKind; readonly across: number };
}

/** Colours are linear. */
const PUFFS: Readonly<Record<HitSurface, Puff>> = {
  masonry: { colour: [0.42, 0.36, 0.3], dust: 6, sparks: 2, mark: { kind: 'chip', across: 0.11 } },
  road: { colour: [0.22, 0.21, 0.2], dust: 5, sparks: 5, mark: { kind: 'chip', across: 0.085 } },
  earth: { colour: [0.13, 0.095, 0.06], dust: 8, sparks: 0, mark: { kind: 'crater', across: 0.17 } },
  metal: { colour: [0.3, 0.3, 0.31], dust: 1, sparks: 13, mark: { kind: 'dent', across: 0.045 } },
  glass: { colour: [0.6, 0.66, 0.66], dust: 5, sparks: 0 },
  // A little, and gone at once.
  flesh: { colour: [0.13, 0.012, 0.01], dust: 3, sparks: 0 },
  water: { colour: [0.42, 0.42, 0.38], dust: 9, sparks: 0 },
};

const FLASH_SECONDS = 0.045;
/** Candela of a muzzle flash, which only shows in the dark. */
const FLASH_LIGHT = 20;

export class Effects {
  readonly marks = new Marks();
  readonly cases: Cases;
  readonly #glow = new Particles('weapon-glow', 1024, true);
  readonly #dust = new Particles('weapon-dust', 420, false);
  readonly #random: () => number;
  readonly #lamp: Lamp;
  #lit = 0;
  readonly #out = new Vector3();

  constructor(world: World, random: () => number) {
    this.#random = random;
    this.cases = new Cases(world);
    this.#glow.addTo(world.scene);
    this.#dust.addTo(world.scene);
    world.scene.add(this.marks.mesh, this.cases.mesh);
    this.#lamp = lamps.add({ position: [0, -100, 0], colour: '#ffc98a', candela: 0, range: 11, angle: 1.45, shadows: false, always: true });
  }

  /** From -1 to 1. */
  #any(): number {
    return this.#random() * 2 - 1;
  }

  /** Fire at the muzzle and a little smoke. `strength` is about 1. */
  flash(at: Readonly<Vec3>, way: Readonly<Vec3>, strength: number): void {
    Object.assign(grain, { at, seconds: FLASH_SECONDS, vx: way.x, vy: way.y, vz: way.z, red: 9, green: 5, blue: 1.9, alpha: 1, gravity: 0, drag: 0, stretch: 0, size: 0.08 * strength, grown: 0.13 * strength, shape: Shape.flash });
    this.#glow.add(grain);
    // Tongues of fire ahead of it, never twice the same.
    for (let i = 0; i < 3; i++) {
      const out = (4 + this.#random() * 6) * strength;
      Object.assign(grain, { vx: way.x * out + this.#any() * 1.2, vy: way.y * out + this.#any() * 1.2, vz: way.z * out + this.#any() * 1.2, stretch: 0.03, size: 0.03 * strength, grown: 0.022 * strength, shape: Shape.spot });
      this.#glow.add(grain);
    }
    Object.assign(grain, { red: 0.4, green: 0.4, blue: 0.41, drag: 5, gravity: -0.35, stretch: 0, shape: 0 });
    for (let i = 0; i < 2 + strength; i++) {
      const out = 1.5 + this.#random() * 2.5;
      Object.assign(grain, { vx: way.x * out + this.#any() * 0.2, vy: way.y * out + this.#any() * 0.2, vz: way.z * out + this.#any() * 0.2, seconds: 0.5 + this.#random() * 0.5, size: 0.02, grown: 0.16 * strength, alpha: 0.2 });
      this.#dust.add(grain);
    }
    this.#lamp.position.copy(at).addScaledVector(this.#out.copy(way), 0.25);
    this.#lamp.position.y += 0.35;
    this.#lit = FLASH_SECONDS;
    this.#lamp.candela = FLASH_LIGHT * strength;
  }

  /** A bright line for a moment along the first part of the way. */
  tracer(from: Readonly<Vec3>, way: Readonly<Vec3>, distance: number): void {
    if (distance < 6) return;
    const speed = 260;
    Object.assign(grain, {
      at: this.#out.copy(from).addScaledVector(way, 2.5), vx: way.x * speed, vy: way.y * speed, vz: way.z * speed, seconds: Math.max(0.012, (distance - 5) / speed),
      size: 0.011, grown: 0.011, red: 7, green: 4.4, blue: 2, alpha: 1, gravity: 0, drag: 0, stretch: 0.02, shape: Shape.spot,
    });
    this.#glow.add(grain);
  }

  impact({ surface, point, normal, collider, killed }: Impact, way: Readonly<Vec3>, strength = 1): void {
    const { colour, dust, sparks, mark } = PUFFS[surface];
    const [red, green, blue] = colour;
    const at = this.#out.copy(point).addScaledVector(normal, 0.03);
    const tall = surface === 'water' || surface === 'earth' ? 2.6 : 1;
    Object.assign(grain, { at, red, green, blue, shape: 0, stretch: 0 });
    for (let i = 0; i < dust * strength; i++) {
      const out = (0.4 + this.#random() * 1.5) * tall;
      Object.assign(grain, {
        vx: normal.x * out + this.#any() * 0.55, vy: normal.y * out + this.#any() * 0.55 + 0.15, vz: normal.z * out + this.#any() * 0.55,
        seconds: surface === 'flesh' ? 0.28 : 0.35 + this.#random() * 0.5, size: 0.025, grown: surface === 'flesh' ? 0.09 : 0.09 + this.#random() * 0.13,
        alpha: surface === 'flesh' ? 0.7 : 0.5, gravity: surface === 'water' || surface === 'earth' ? 6 : 0.5, drag: 3.4,
      });
      this.#dust.add(grain);
    }
    // Off the surface, as a ball would bounce.
    const into = 2 * (way.x * normal.x + way.y * normal.y + way.z * normal.z);
    for (let i = 0; i < sparks * strength; i++) {
      const out = 2 + this.#random() * 6;
      Object.assign(grain, {
        at, vx: (way.x - normal.x * into + this.#any() * 0.7) * out, vy: (way.y - normal.y * into + this.#any() * 0.7) * out, vz: (way.z - normal.z * into + this.#any() * 0.7) * out,
        seconds: 0.12 + this.#random() * 0.3, size: 0.007, grown: 0.004, red: 14, green: 7, blue: 2.4, alpha: 1, gravity: 9.8, drag: 1.5, stretch: 0.022, shape: Shape.spot,
      });
      this.#glow.add(grain);
    }
    // Something that has just been knocked over tumbles, and its mark with it.
    if (mark && !killed) this.marks.add(mark.kind, point, normal, mark.across * (0.85 + this.#random() * 0.35), this.#random() * 6.28, collider?.parent());
  }

  /** One flame of a fire. `size` is 1 for one on the ground. */
  flame(at: Readonly<Vec3>, height: number, size = 1): void {
    const bright = (0.9 + this.#random() * 1.1) * Math.sqrt(size);
    // Tall ones are rare, and all of them end in a point.
    const rise = 0.5 + this.#random() * this.#random() * 1.9 * height;
    // Low, wide and dim: it joins the flames up into one fire.
    if (size > 1) {
      Object.assign(grain, { at, vx: 0, vy: 0.35, vz: 0, seconds: 0.5 + this.#random() * 0.3, size: 0.55, grown: 0.75, red: 0.75 * bright, green: 0.2 * bright, blue: 0.03 * bright, alpha: 0.5, gravity: 0, drag: 0.4, stretch: 0, shape: Shape.flame });
      this.#glow.add(grain);
    }
    Object.assign(grain, {
      at, vx: this.#any() * 0.2, vy: rise, vz: this.#any() * 0.2, seconds: (0.4 + this.#random() * 0.4) * Math.sqrt(size),
      size: (0.32 + this.#random() * 0.2) * size, grown: 0.05 * size, red: 2.6 * bright, green: 0.85 * bright, blue: 0.16 * bright, alpha: 0.75, gravity: -1.2, drag: 0.4, stretch: 0.3, shape: Shape.flame,
    });
    this.#glow.add(grain);
  }

  smoke(at: Readonly<Vec3>): void {
    Object.assign(grain, {
      at, vx: this.#any() * 0.4 + 0.3, vy: 1.6 + this.#random(), vz: this.#any() * 0.4, seconds: 1.8 + this.#random() * 1.4,
      size: 0.22, grown: 1.1 + this.#random() * 0.5, red: 0.035, green: 0.033, blue: 0.032, alpha: 0.42, gravity: -0.2, drag: 0.5, stretch: 0, shape: 0,
    });
    this.#dust.add(grain);
  }

  update(dt: number): void {
    if (dt > 0) this.#lit -= dt;
    if (this.#lit <= 0) this.#lamp.candela = 0;
    this.#glow.update(dt);
    this.#dust.update(dt);
    this.cases.update(dt);
    this.marks.update();
  }

  dispose(): void {
    lamps.remove(this.#lamp);
    this.#glow.dispose();
    this.#dust.dispose();
    this.marks.dispose();
    this.cases.dispose();
  }
}

/** What happens when a trigger is pulled, whoever pulls it. */
import { MathUtils, Vector3 } from 'three/webgpu';
import type { World } from '../../engine/contracts.ts';
import { sounds } from '../../engine/sounds.ts';
import type { Shot } from '../../engine/weapons.ts';
import { type Ballistics, type Bullet, type Impact, stray } from './ballistics.ts';
import { damageAt, type Gun, weaponOf } from './catalogue.ts';
import type { Effects } from './effects/effects.ts';

/** Seconds after a `shooting` crime in which the same person's shots count as part of it. */
const SAME_CRIME = 1.5;

export class Guns {
  /** A bullet of the player hit something that can be hurt. */
  onHurt: ((killed: boolean, head: boolean) => void) | undefined;
  readonly #world: World;
  readonly #ballistics: Ballistics;
  readonly #effects: Effects;
  readonly #random: () => number;
  readonly #way = new Vector3();
  readonly #time = new Map<number, number>();
  #now = 0;
  #byPlayer = false;
  #marks = 1;
  /** One shot makes one sound where it hits, however many pellets it has. */
  #rang = false;
  readonly #struck = (impact: Impact): void => {
    this.#effects.impact(impact, this.#way, this.#marks);
    if (!this.#rang && (impact.surface === 'metal' || impact.surface === 'flesh')) {
      this.#rang = true;
      if (impact.surface === 'metal') sounds.play('hit-metal', { at: impact.point });
      else sounds.play('punch', { at: impact.point, volume: 0.4, rate: 1.3 });
    }
    if (this.#byPlayer && impact.hurt && impact.surface === 'flesh') this.onHurt?.(impact.killed, impact.part === 'head');
  };

  constructor(world: World, ballistics: Ballistics, effects: Effects, random: () => number) {
    this.#world = world;
    this.#ballistics = ballistics;
    this.#effects = effects;
    this.#random = random;
  }

  fixedUpdate(dt: number): void {
    this.#now += dt;
  }

  shoot({ shooter, weapon, origin, direction, muzzle = origin, spread, body }: Readonly<Shot>): void {
    const { gun } = weaponOf(weapon);
    if (!gun) throw new Error(`"${weapon}" does not shoot`);
    const { events, player } = this.#world;
    this.#byPlayer = shooter === player;
    const strays = spread ?? MathUtils.degToRad(gun.spread.aimed);
    const cone = MathUtils.degToRad(gun.spread.pellets ?? 0);
    const middle = stray(aimed.copy(direction), strays, this.#random);
    // Nine clouds of dust hide the wall.
    this.#marks = gun.pellets > 1 ? 0.45 : 1;
    this.#rang = false;
    bullet.shooter = shooter;
    bullet.origin = origin;
    bullet.body = body;
    bullet.push = gun.push;
    bullet.gun = gun;
    for (let i = 0; i < gun.pellets; i++) {
      stray(this.#way.copy(middle), cone, this.#random);
      const distance = this.#ballistics.fire(bullet, this.#struck, this.#way);
      if (gun.pellets === 1 || i % 3 === 0) this.#effects.tracer(muzzle, this.#way, distance);
    }
    this.#effects.flash(muzzle, middle, gun.hold === 'rifle' ? 1.35 : 0.9);
    sounds.play(gun.sound, { at: muzzle });
    shotFired.shooter = shooter;
    shotFired.weapon = weapon;
    shotFired.origin = origin;
    shotFired.direction = middle;
    shotFired.audibleRadius = gun.heard;
    events.emit('shotFired', shotFired);
    if (this.#now - (this.#time.get(shooter) ?? -Infinity) > SAME_CRIME) {
      this.#time.set(shooter, this.#now);
      events.emit('crime', { type: 'shooting', offender: shooter, victim: null, position: origin });
    }
  }
}

const aimed = new Vector3();
/** The same one for every shot. */
const bullet: { -readonly [K in keyof Bullet]: Bullet[K] } & { gun: Gun | undefined } = {
  shooter: 0 as Bullet['shooter'],
  origin: aimed,
  push: 0,
  gun: undefined,
  damage(distance) {
    return this.gun ? this.gun.damage * damageAt(this.gun, distance) : 0;
  },
};
const shotFired = { shooter: 0 as Bullet['shooter'], weapon: '', origin: aimed as Shot['origin'], direction: aimed as Shot['direction'], audibleRadius: 0 };

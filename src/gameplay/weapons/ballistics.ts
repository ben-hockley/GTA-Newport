/** Bullets: straight lines that stop at what they hit. */
import type { Collider, RigidBody } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { BodyPart, Damageable, DamageHit, DamageType, EntityId, Vec3, World } from '../../engine/contracts.ts';
import { Layer, queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';

/** Metres. */
export const RANGE = 300;
/** Things that one bullet can go through, such as panes of glass, or beside someone's ear. */
const MOST = 4;

/** What a bullet hit, as far as marks, dust and sound go. */
export type HitSurface = 'masonry' | 'road' | 'earth' | 'metal' | 'glass' | 'flesh' | 'water';

const TARGETS = queryGroups('static', 'vehicles', 'characters', 'ragdolls', 'projectiles', 'water');
const DRY = queryGroups('static', 'vehicles', 'characters', 'ragdolls', 'projectiles');

interface Tag {
  readonly entity?: EntityId;
  readonly surface?: string;
}
export const tagOf = (collider: Collider | null): Tag => (collider?.parent()?.userData as Tag | undefined) ?? {};

/** In or on which layer a collider is. */
export const inLayer = (collider: Collider, layer: keyof typeof Layer): boolean => ((collider.collisionGroups() >>> 16) & Layer[layer]) !== 0 && (collider.collisionGroups() >>> 16) !== 0xffff;

export function surfaceOf(collider: Collider, normal: Readonly<Vec3>): HitSurface {
  if (inLayer(collider, 'characters') || inLayer(collider, 'ragdolls')) return 'flesh';
  if (inLayer(collider, 'water')) return 'water';
  const { surface, entity } = tagOf(collider);
  // Vehicles, lamp posts, bins and signs.
  if (surface === 'metal' || inLayer(collider, 'vehicles') || entity !== undefined) return 'metal';
  if (surface === 'grass' || surface === 'ground') return 'earth';
  if (surface !== undefined) return 'road';
  // The hills have no name.
  return normal.y > 0.6 ? 'earth' : 'masonry';
}

/** Sizes of a person, in metres below the top of their capsule and to the side of its middle. */
const HEAD = { below: 0.3, wide: 0.13 } as const;
const CHEST = { below: 0.98, wide: 0.28, arm: 0.19 } as const;
const LEGS = { wide: 0.22 } as const;

/**
 * Which part of someone a line goes through. Their capsule is wider than they are, so it may also go past them: then
 * this is undefined.
 */
export function partHit(top: number, x: number, z: number, from: Readonly<Vec3>, way: Readonly<Vec3>, point: Readonly<Vec3>): BodyPart | undefined {
  const level = Math.hypot(way.x, way.z);
  // From straight above.
  if (level < 0.35) return Math.hypot(point.x - x, point.z - z) < HEAD.wide ? 'head' : 'torso';
  const [dx, dz] = [x - from.x, z - from.z];
  const aside = Math.abs(way.x * dz - way.z * dx) / level;
  const along = (dx * way.x + dz * way.z) / (level * level);
  const below = top - (from.y + way.y * along);
  if (below < HEAD.below) return aside < HEAD.wide ? 'head' : undefined;
  if (below < CHEST.below) return aside > CHEST.wide ? undefined : aside > CHEST.arm ? 'arm' : 'torso';
  return aside < LEGS.wide ? 'leg' : undefined;
}

export interface Impact {
  readonly point: Vector3;
  readonly normal: Vector3;
  surface: HitSurface;
  collider: Collider | null;
  distance: number;
  /** Someone or something lost health. */
  hurt: boolean;
  /** And has none left. */
  killed: boolean;
  part: BodyPart | undefined;
}

export interface Bullet {
  readonly shooter: EntityId;
  readonly origin: Readonly<Vec3>;
  readonly body?: RigidBody | undefined;
  /** Health points and kg m/s after so many metres. */
  damage(distance: number): number;
  readonly push: number;
}

type Writable<T> = { -readonly [K in keyof T]: T[K] };

/** Hurts things, and says whether that was a crime. */
export class Harm {
  readonly #world: World;
  readonly #impulse = new Vector3();
  readonly #hit: Writable<DamageHit> = { amount: 0, type: 'bullet', source: null, point: this.#impulse, impulse: this.#impulse };
  /** What the last call did. */
  killed = false;
  #time = 0;
  /** Whom the last assault was on, and when. */
  #victim: EntityId | undefined;
  #since = 0;

  constructor(world: World) {
    this.#world = world;
  }

  fixedUpdate(dt: number): void {
    this.#time += dt;
  }

  /**
   * Hurts whatever the collider belongs to, and pushes it. Returns whether it could be hurt. `way` is a unit vector
   * and `push` in kg m/s.
   */
  apply(collider: Collider, amount: number, type: DamageType, source: EntityId, point: Readonly<Vec3>, way: Readonly<Vec3>, push: number, part?: BodyPart): boolean {
    const { entity } = tagOf(collider);
    const target = entity === undefined ? undefined : this.#world.get(entity, 'damageable');
    this.#impulse.copy(way).multiplyScalar(push);
    this.killed = false;
    if (!target || entity === undefined) {
      const body = collider.parent();
      if (body?.isDynamic()) body.applyImpulseAtPoint(this.#impulse, point, true);
      return false;
    }
    return this.#hurt(entity, target, amount, type, source, point, part, inLayer(collider, 'characters'));
  }

  #hurt(entity: EntityId, target: Damageable, amount: number, type: DamageType, source: EntityId, point: Readonly<Vec3>, part: BodyPart | undefined, person: boolean): boolean {
    if (target.health <= 0) return false;
    const hit = this.#hit;
    hit.amount = amount;
    hit.type = type;
    hit.source = source;
    hit.point = point;
    if (part) hit.bodyPart = part;
    else delete hit.bodyPart;
    target.applyDamage(hit);
    this.killed = target.health <= 0;
    if (!person || entity === source) return true;
    // Ten bullets in a second are one assault.
    if (!this.killed && entity === this.#victim && this.#time - this.#since < 1) return true;
    this.#victim = entity;
    this.#since = this.#time;
    this.#world.events.emit('crime', { type: this.killed ? 'murder' : 'assault', offender: source, victim: entity, position: point });
    return true;
  }
}

export class Ballistics {
  readonly #world: World;
  readonly harm: Harm;
  readonly #cast = new CastHit();
  readonly #from = new Vector3();
  readonly #impact: Impact = { point: new Vector3(), normal: new Vector3(), surface: 'masonry', collider: null, distance: 0, hurt: false, killed: false, part: undefined };

  constructor(world: World) {
    this.#world = world;
    this.harm = new Harm(world);
  }

  /**
   * Follows a line to the first thing that is really in the way. Returns the distance, or `most`. The impact is the
   * same object every time.
   */
  look(origin: Readonly<Vec3>, way: Readonly<Vec3>, most: number, body?: RigidBody): Impact | undefined {
    const [cast, impact] = [this.#cast, this.#impact];
    const from = this.#from.copy(origin);
    let gone = 0;
    let groups = TARGETS;
    let own = body;
    for (let i = 0; i <= MOST; i++) {
      if (!castRay(this.#world.physics, from, way, most - gone, groups, cast, own) || !cast.collider) return undefined;
      const { collider } = cast;
      if (inLayer(collider, 'water') && cast.distance < 0.01) {
        // Under water already.
        groups = DRY;
        continue;
      }
      let part: BodyPart | undefined;
      if (inLayer(collider, 'characters')) {
        const at = collider.translation();
        part = partHit(at.y + collider.halfHeight() + collider.radius(), at.x, at.z, from, way, cast.point);
        if (!part) {
          // Past their ear.
          own = collider.parent() ?? undefined;
          gone += cast.distance;
          from.copy(cast.point);
          continue;
        }
      }
      impact.point.copy(cast.point);
      impact.normal.copy(cast.normal);
      impact.collider = collider;
      impact.distance = gone + cast.distance;
      impact.surface = surfaceOf(collider, cast.normal);
      impact.part = part;
      impact.hurt = impact.killed = false;
      return impact;
    }
    return undefined;
  }

  /** Fires along `direction`, a unit vector. `struck` is called for everything on the way, glass included. Returns how far the bullet went. */
  fire(bullet: Bullet, struck: (impact: Impact) => void, direction: Readonly<Vec3>): number {
    const { shooter, origin, body, push } = bullet;
    const from = start.copy(origin);
    let gone = 0;
    for (let i = 0; i < MOST; i++) {
      const impact = this.look(from, direction, RANGE - gone, body);
      if (!impact?.collider) return RANGE;
      const { collider, point } = impact;
      impact.distance = gone += impact.distance;
      impact.hurt = this.harm.apply(collider, bullet.damage(gone), 'bullet', shooter, point, direction, push, impact.part);
      impact.killed = impact.hurt && this.harm.killed;
      // Panes fly apart, and their colliders go at once. The bullet flies on.
      const gonePane = !collider.isValid();
      if (gonePane) impact.surface = 'glass';
      struck(impact);
      if (!gonePane) return gone;
      from.copy(point).addScaledVector(direction, 0.05);
      gone += 0.05;
    }
    return gone;
  }
}
const start = new Vector3();

const [right, up] = [new Vector3(), new Vector3()];
/** Turns a unit vector by up to `spread` radians, evenly over the circle. `random` gives numbers from 0 to 1. */
export function stray(way: Vector3, spread: number, random: () => number): Vector3 {
  if (spread <= 0) return way;
  right.set(-way.z, 0, way.x);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  up.crossVectors(right, way);
  const angle = random() * 2 * Math.PI;
  const out = Math.tan(spread) * Math.sqrt(random());
  return way.addScaledVector(right, Math.cos(angle) * out).addScaledVector(up, Math.sin(angle) * out).normalize();
}

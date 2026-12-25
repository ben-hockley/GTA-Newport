/** What an explosion does to everything around it, whoever caused it. */
import RAPIER, { type Collider, type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import { Layer, queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { blastShare } from './rules.ts';

const FELT = queryGroups('vehicles', 'characters', 'ragdolls', 'projectiles');
const WALLS = queryGroups('static');
/** Behind a wall this much of it is left. */
const SHELTER = 0.12;
/** For a person close by, in kg m/s: away from it, and up. */
const [ALONG, UP] = [380, 330];
/** The same as a speed, in m/s: for a vehicle, for a body on the ground and for loose things. */
const THROWS = { vehicle: 4.6, limp: 5, loose: 9 } as const;
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

type Explosion = Readonly<{ position: Readonly<Vec3>; radius: number; damage: number; source: EntityId | null }>;

export class Blast {
  readonly #world: World;
  readonly #ball = new RAPIER.Ball(1);
  readonly #hit = new CastHit();
  readonly #found: Collider[] = [];
  readonly #bodies = new Map<number, RigidBody>();
  readonly #way = new Vector3();
  readonly #middle = new Vector3();
  readonly #impulse = new Vector3();

  constructor(world: World) {
    this.#world = world;
  }

  /** Answers the `explosion` event. */
  readonly go = ({ position, radius, damage, source }: Explosion): void => {
    const { physics, events, player } = this.#world;
    // The emitter may use the object again before this is over.
    const at = { x: position.x, y: position.y, z: position.z };
    this.#ball.radius = radius;
    this.#found.length = 0;
    physics.intersectionsWithShape(at, UPRIGHT, this.#ball, this.#take, undefined, FELT);
    this.#bodies.clear();
    for (const collider of this.#found) {
      const body = collider.parent();
      if (body) this.#bodies.set(body.handle, body);
    }
    if (source !== null) events.emit('crime', { type: 'explosion', offender: source, victim: null, position: at });
    for (const body of [...this.#bodies.values()]) if (body.isValid()) this.#strike(physics, body, at, radius, damage, source, player);
  };

  readonly #take = (collider: Collider): boolean => {
    this.#found.push(collider);
    return true;
  };

  #strike(physics: PhysicsWorld, body: RigidBody, at: Readonly<Vec3>, radius: number, damage: number, source: EntityId | null, player: EntityId): void {
    const { entity } = (body.userData as { entity?: EntityId } | null | undefined) ?? {};
    const vehicle = entity === undefined ? undefined : vehicles.of(entity);
    const middle = this.#middle.copy(body.translation());
    const layer = body.numColliders() > 0 ? body.collider(0).collisionGroups() >>> 16 : 0;
    if (vehicle) middle.y += 0.7;
    // From its closest point, or a van would feel less than a hatchback.
    let away = Infinity;
    const near = this.#impulse;
    for (let i = 0; i < body.numColliders(); i++) {
      const found = body.collider(i).projectPoint(at, true);
      if (!found) continue;
      const far = found.isInside ? 0 : Math.hypot(found.point.x - at.x, found.point.y - at.y, found.point.z - at.z);
      if (far >= away) continue;
      away = far;
      near.copy(found.point);
    }
    if (away >= radius) return;
    const point = { x: near.x, y: near.y, z: near.z };
    let share = blastShare(away, radius);
    if (this.#isBehind(physics, at, middle)) share *= SHELTER;
    const way = this.#way.copy(middle).sub(at);
    way.y = 0;
    if (way.lengthSq() < 0.01) way.set(1, 0, 0);
    way.normalize();
    const strength = Math.min(1, share * 1.25);

    if (vehicle) {
      const target = this.#world.get(vehicle.entity, 'damageable');
      if (target && target.health <= 0) {
        // A wreck rocks, but the one that has just gone up is on its way already.
        if (away > 0.5) body.applyImpulseAtPoint(this.#impulse.copy(way).multiplyScalar(strength * 1.6 * body.mass()), point, true);
        return;
      }
      if (vehicle.kinematic) vehicle.setKinematic(false);
      const push = this.#impulse.copy(way).multiplyScalar(THROWS.vehicle * strength * body.mass());
      push.y = 0.45 * THROWS.vehicle * strength * body.mass();
      if (target) target.applyDamage({ amount: damage * share, type: 'explosion', source, point, impulse: { x: push.x, y: push.y, z: push.z } });
      else body.applyImpulseAtPoint(push, point, true);
      return;
    }
    const target = entity === undefined ? undefined : this.#world.get(entity, 'damageable');
    if (target && (layer & Layer.characters) !== 0) {
      const alive = target.health > 0;
      const impulse = { x: way.x * ALONG * strength, y: UP * strength, z: way.z * ALONG * strength };
      target.applyDamage({ amount: damage * share, type: 'explosion', source, point: { x: middle.x, y: middle.y, z: middle.z }, impulse });
      if (alive && source === player && entity !== undefined && entity !== player) {
        this.#world.events.emit('crime', { type: target.health <= 0 ? 'murder' : 'assault', offender: player, victim: entity, position: point });
      }
      return;
    }
    if (!body.isDynamic()) return;
    const fast = (layer & Layer.ragdolls) !== 0 ? THROWS.limp : THROWS.loose;
    way.y = 0.7;
    body.applyImpulseAtPoint(this.#impulse.copy(way).multiplyScalar(fast * strength * body.mass()), point, true);
  }

  #isBehind(physics: PhysicsWorld, at: Readonly<Vec3>, middle: Readonly<Vec3>): boolean {
    const way = this.#way.copy(middle).sub(at);
    const far = way.length();
    return far > 0.4 && castRay(physics, at, way.divideScalar(far), far - 0.2, WALLS, this.#hit);
  }
}

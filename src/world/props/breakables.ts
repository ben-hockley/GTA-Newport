/**
 * Makes props solid, and lets vehicles, bullets and explosions break them.
 *
 * Props near the player have a fixed body in the physics world. A vehicle that is fast enough turns
 * the body loose just before they touch, so that it is thrown aside instead of stopping the vehicle.
 * Slower ones hit something solid. Everything is back in its place once the player is far away.
 *
 * Each breakable prop's body has `userData.entity`: its entity, which has a `Damageable`.
 */
import RAPIER, { type Collider, type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import type { Damageable, DamageHit, Drivable, EntityId, Quat, Transform, Vec3, World } from '../../engine/contracts.ts';
import { collisionGroups, Layer, queryGroups } from '../../engine/layers.ts';
import { PROP_LIST, type PropDef } from './catalogue.ts';
import { OBJECT_FLOATS, type PropField } from './field.ts';

/** Props are solid within this distance of the player. */
const SOLID_RANGE = 70;
/** A broken prop stays broken until the player is this far away. */
const REPAIR_RANGE = 200;
/** Fixed steps between two looks at which props are near. */
const LOOK_EVERY = 12;
/** Most bodies made in one step. */
const BODIES_PER_STEP = 60;
/** Most props that roll about at once. The oldest then freeze where they are. */
const MAX_LOOSE = 48;
/** Fastest that a hit can throw something, in m/s. */
const MAX_KICK = 24;
/** Steps ahead that vehicles are looked for. */
const LOOK_AHEAD = 2.5;
/** Room that a loose thing takes up in front of a vehicle, in metres. A piece of hedge is 2 m long and can stand on its end. */
const PUSHED_DEPTH = 2.8;
const SHARDS = 48;
const SHARDS_PER_PANE = 16;
const SHARD_SECONDS = 6;
/** How far around a vehicle's middle to look for things it is about to hit. Half a bus and a bit. */
const VEHICLE_REACH = 9;

const FIXED = collisionGroups('static');
const LOOSE = collisionGroups('projectiles');
/** Splinters land on the ground and touch nothing else. */
const SHARD = ((Layer.projectiles << 16) | Layer.static) >>> 0;
const VEHICLES = queryGroups('vehicles');

/** Links a physics body to its entity, for ray casts. */
export interface BodyTag {
  entity: EntityId;
}

class ActiveProp implements Damageable, Transform {
  readonly slot: number;
  readonly def: PropDef;
  readonly maxHealth: number;
  health: number;
  body: RigidBody | undefined;
  entity: EntityId | undefined;
  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  readonly home = new Vector3();
  readonly homeRotation = new Quaternion();
  readonly #owner: Breakables;

  constructor(owner: Breakables, slot: number, def: PropDef) {
    this.#owner = owner;
    this.slot = slot;
    this.def = def;
    this.maxHealth = this.health = def.breaks?.health ?? Infinity;
  }

  applyDamage(hit: Readonly<DamageHit>): void {
    this.#owner.damage(this, hit);
  }
}

interface Shard {
  slot: number;
  body: RigidBody | undefined;
  age: number;
}

function collidersOf(def: PropDef, scale: number): RAPIER.ColliderDesc[] {
  return def.solid.map((shape) => {
    const desc = 'box' in shape
      ? RAPIER.ColliderDesc.cuboid((shape.box[0] / 2) * scale, (shape.box[1] / 2) * scale, (shape.box[2] / 2) * scale)
      : RAPIER.ColliderDesc.cylinder((shape.post[1] / 2) * scale, shape.post[0] * scale);
    return desc.setTranslation(shape.at[0] * scale, shape.at[1] * scale, shape.at[2] * scale).setCollisionGroups(FIXED).setFriction(0.7).setRestitution(0.15);
  });
}

export class Breakables {
  readonly #world: World;
  readonly #physics: PhysicsWorld;
  readonly #field: PropField;
  /** Props with a body, and broken ones, by slot. */
  readonly #active = new Map<number, ActiveProp>();
  readonly #loose: ActiveProp[] = [];
  #broken = 0;
  readonly #shards: Shard[] = [];
  #nextShard = 0;
  #sinceLook = LOOK_EVERY;
  #room = 0;

  // Reused, so that a step makes no garbage.
  readonly #velocity = new Vector3();
  readonly #impulse = new Vector3();
  readonly #probe = new Vector3();
  readonly #hit: { -readonly [K in keyof DamageHit]: DamageHit[K] } = { amount: 0, type: 'collision', source: null, point: this.#probe, impulse: this.#impulse };
  #struck: Collider | undefined;
  readonly #found = (collider: Collider): boolean => {
    this.#struck = collider;
    return false;
  };
  readonly #eye = new Vector3();
  readonly #activate = (slot: number): void => {
    if (this.#room <= 0 || this.#active.has(slot) || this.#field.isHidden(slot)) return;
    const def = PROP_LIST[this.#field.props[slot] ?? 0];
    if (!def || def.solid.length === 0) return;
    const { objects } = this.#field;
    const at = slot * OBJECT_FLOATS;
    if (Math.hypot((objects[at] ?? 0) - this.#eye.x, (objects[at + 2] ?? 0) - this.#eye.z) > SOLID_RANGE) return;
    this.#room--;
    this.#stand(slot, def);
  };
  readonly #heading = new Vector3();
  readonly #push = new Vector3();
  readonly #turn = new Quaternion();
  readonly #drive = ({ speed, occupants }: Drivable, entity: EntityId): void => {
    const transform = this.#world.get(entity, 'transform');
    if (!transform || Math.abs(speed) < 0.4) return;
    const { position, rotation } = transform;
    this.#heading.set(0, 0, -speed).applyQuaternion(this.#turn.copy(rotation));
    for (const prop of this.#active.values()) {
      if (prop.entity === undefined || prop.health <= 0) continue;
      const near = Math.abs(prop.home.x - position.x) < VEHICLE_REACH && Math.abs(prop.home.z - position.z) < VEHICLE_REACH;
      if (near) this.#test(prop, occupants[0] ?? null);
    }
  };

  constructor(world: World, field: PropField) {
    this.#world = world;
    this.#physics = world.physics;
    this.#field = field;
    const spares = field.add(Array.from({ length: SHARDS }, () => ({ prop: 'shard' as const, x: -5000, y: 0, z: 0, turn: 0 })));
    for (const slot of spares) {
      field.hide(slot, true);
      this.#shards.push({ slot, body: undefined, age: 0 });
    }
  }

  get stats(): { solid: number; loose: number; broken: number } {
    return { solid: this.#active.size, loose: this.#loose.length, broken: this.#broken };
  }

  /** Call before the physics step. `around` is where the player is. */
  fixedUpdate(dt: number, around: Readonly<Vec3>): void {
    this.#follow(dt);
    this.#eye.copy(around);
    if (++this.#sinceLook >= LOOK_EVERY) {
      this.#sinceLook = 0;
      this.#tidy();
    }
    this.#room = BODIES_PER_STEP;
    if (this.#sinceLook < 4) this.#field.each(around.x, around.z, SOLID_RANGE, this.#activate);
    this.#world.each('drivable', this.#drive);
  }

  /** Takes the bodies of props that are about to be removed from the field. */
  forget(slots: Iterable<number>): void {
    for (const slot of slots) {
      const prop = this.#active.get(slot);
      if (prop) this.#drop(prop);
    }
  }

  damage(prop: ActiveProp, hit: Readonly<DamageHit>): void {
    if (prop.health <= 0 || prop.entity === undefined || !prop.def.breaks) return;
    const lost = Math.min(prop.health, Math.max(0, hit.amount));
    if (lost === 0) return;
    prop.health -= lost;
    const { events } = this.#world;
    const { entity } = prop;
    events.emit('damage', { target: entity, hit, healthLost: lost });
    if (prop.health > 0) return;
    this.#knockLoose(prop, hit);
    events.emit('death', { entity, killer: hit.source, cause: hit.type, position: prop.position });
    if (prop.def.breaks.crime && hit.source !== null) {
      events.emit('crime', { type: 'propertyDamage', offender: hit.source, victim: null, position: prop.position });
    }
  }

  dispose(): void {
    for (const prop of [...this.#active.values()]) this.#drop(prop);
    for (const shard of this.#shards) if (shard.body) this.#physics.removeRigidBody(shard.body);
    this.#field.remove(this.#shards.map(({ slot }) => slot));
    this.#shards.length = 0;
  }

  #stand(slot: number, def: PropDef): void {
    const { objects } = this.#field;
    const at = slot * OBJECT_FLOATS;
    const prop = new ActiveProp(this, slot, def);
    prop.home.set(objects[at] ?? 0, objects[at + 1] ?? 0, objects[at + 2] ?? 0);
    prop.homeRotation.set(objects[at + 4] ?? 0, objects[at + 5] ?? 0, objects[at + 6] ?? 0, objects[at + 7] ?? 1);
    prop.position.copy(prop.home);
    prop.rotation.copy(prop.homeRotation);
    const body = this.#physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(prop.home.x, prop.home.y, prop.home.z).setRotation(prop.homeRotation));
    const colliders = collidersOf(def, objects[at + 3] ?? 1);
    for (const desc of colliders) this.#physics.createCollider(def.breaks ? desc.setMass(def.breaks.mass / colliders.length) : desc, body);
    prop.body = body;
    if (def.breaks) {
      prop.entity = this.#world.createEntity();
      body.userData = { entity: prop.entity } satisfies BodyTag;
      this.#world.attach(prop.entity, 'transform', prop);
      this.#world.attach(prop.entity, 'damageable', prop);
    }
    this.#active.set(slot, prop);
  }

  /** Frees everything a prop has, and puts it back where it belongs. */
  #drop(prop: ActiveProp): void {
    if (prop.body) this.#physics.removeRigidBody(prop.body);
    prop.body = undefined;
    const at = this.#loose.indexOf(prop);
    if (at >= 0) this.#loose.splice(at, 1);
    if (prop.entity !== undefined) this.#world.destroyEntity(prop.entity);
    if (prop.health <= 0) {
      this.#broken--;
      const { home, homeRotation } = prop;
      this.#field.hide(prop.slot, false);
      this.#field.setState(prop.slot, 0);
      this.#field.move(prop.slot, home.x, home.y, home.z, homeRotation.x, homeRotation.y, homeRotation.z, homeRotation.w);
    }
    this.#active.delete(prop.slot);
  }

  #tidy(): void {
    for (const prop of this.#active.values()) {
      const away = Math.hypot(prop.home.x - this.#eye.x, prop.home.z - this.#eye.z);
      if (away > (prop.health <= 0 ? REPAIR_RANGE : SOLID_RANGE + 12)) this.#drop(prop);
    }
  }

  /** Breaks a prop if this vehicle will reach it within the next few steps. */
  #test(prop: ActiveProp, driver: EntityId | null): void {
    const { breaks } = prop.def;
    const { body } = prop;
    if (!breaks || !body) return;
    let ahead = LOOK_AHEAD * this.#physics.timestep;
    // Something the vehicle pushes along would arrive first and jam between the two.
    if (this.#isPushed(prop)) ahead = Math.max(ahead, PUSHED_DEPTH / this.#heading.length());
    for (let i = 0; i < body.numColliders(); i++) {
      const collider = body.collider(i);
      const at = collider.translation();
      // Moving the prop towards the vehicle is the same as moving the vehicle towards the prop.
      this.#probe.copy(at).addScaledVector(this.#heading, -ahead);
      this.#struck = undefined;
      this.#physics.intersectionsWithShape(this.#probe, collider.rotation(), collider.shape, this.#found, undefined, VEHICLES);
      // Set by the callback, which the type checker cannot see.
      const striker = (this.#struck as Collider | undefined)?.parent();
      if (!striker) continue;
      const velocity = this.#velocity.copy(striker.linvel());
      if (Math.hypot(velocity.x, velocity.z) < breaks.speed) return;
      const hit = this.#hit;
      hit.amount = prop.health;
      hit.source = driver;
      // About where a bumper is, so that a post falls towards the vehicle.
      this.#probe.set(at.x, prop.home.y + 0.45, at.z);
      // Hit low down, a tall post turns more than it flies, so the bumper feels less of its weight.
      const middle = Math.max(0.1, body.localCom().y);
      const felt = breaks.mass / (1 + 3 * (0.45 / middle - 1) ** 2 * (middle > 0.9 ? 1 : 0));
      this.#impulse.copy(velocity).multiplyScalar(felt * 0.95);
      this.#impulse.y += felt * Math.min(2.5, velocity.length() * 0.14);
      this.damage(prop, hit);
      // The vehicle loses what the prop gains, and a little more for tearing it out of the ground.
      this.#impulse.copy(velocity).multiplyScalar(-felt * 1.2);
      striker.applyImpulse(this.#impulse, true);
      return;
    }
  }

  /** Whether something loose is about to touch the prop. */
  #isPushed({ home }: ActiveProp): boolean {
    for (const { position, body } of this.#loose) {
      if (body && Math.abs(position.x - home.x) < PUSHED_DEPTH && Math.abs(position.z - home.z) < PUSHED_DEPTH) return true;
    }
    return false;
  }

  #knockLoose(prop: ActiveProp, hit: Readonly<DamageHit>): void {
    const { body, def, slot } = prop;
    if (!body || !def.breaks) return;
    this.#broken++;
    if (def.breaks.shatters) {
      this.#shatter(prop, hit);
      return;
    }
    // Broken things do not shine.
    this.#field.setState(slot, 1);
    body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(LOOSE);
    body.setLinearDamping(0.15);
    body.setAngularDamping(0.5);
    // A blast must not send a cone into orbit.
    const { x, y, z } = hit.impulse;
    const most = def.breaks.mass * MAX_KICK;
    const share = Math.min(1, most / Math.max(1e-6, Math.hypot(x, y, z)));
    this.#push.set(x * share, y * share, z * share);
    body.applyImpulseAtPoint(this.#push, hit.point, true);
    this.#loose.push(prop);
    if (this.#loose.length > MAX_LOOSE) this.#freeze(this.#loose[0]);
  }

  /** Leaves a loose prop lying where it is. */
  #freeze(prop: ActiveProp | undefined): void {
    if (!prop?.body) return;
    this.#physics.removeRigidBody(prop.body);
    prop.body = undefined;
    this.#loose.splice(this.#loose.indexOf(prop), 1);
  }

  #shatter(prop: ActiveProp, hit: Readonly<DamageHit>): void {
    const { body, slot } = prop;
    if (!body) return;
    this.#field.hide(slot, true);
    for (let i = 0; i < SHARDS_PER_PANE; i++) {
      const shard = this.#shards[this.#nextShard];
      this.#nextShard = (this.#nextShard + 1) % SHARDS;
      if (!shard) continue;
      const { x, y, z } = body.collider(i % body.numColliders()).translation();
      // Spread over the pane. The numbers only need to look uneven.
      const [a, b] = [((i * 7) % 12) / 11 - 0.5, ((i * 5) % 9) / 8 - 0.5];
      this.#push.set(a * 2.8, b * 1.8, 0).applyQuaternion(prop.homeRotation);
      shard.body ??= this.#physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
      if (shard.body.numColliders() === 0) this.#physics.createCollider(RAPIER.ColliderDesc.cuboid(0.09, 0.08, 0.008).setMass(0.05).setCollisionGroups(SHARD).setFriction(0.9), shard.body);
      shard.age = 0;
      shard.body.setTranslation({ x: x + this.#push.x, y: y + this.#push.y, z: z + this.#push.z }, true);
      const speed = Math.min(5, Math.hypot(hit.impulse.x, hit.impulse.z) / 30);
      const size = Math.max(1e-6, Math.hypot(hit.impulse.x, hit.impulse.z));
      shard.body.setLinvel({ x: (hit.impulse.x / size) * speed + a * 2, y: 0.6 + b, z: (hit.impulse.z / size) * speed + b * 2 }, true);
      shard.body.setAngvel({ x: a * 14, y: b * 9, z: (a - b) * 12 }, true);
      this.#field.hide(shard.slot, false);
    }
    this.#physics.removeRigidBody(body);
    prop.body = undefined;
  }

  /** Moves the pictures to where the physics has taken things. */
  #follow(dt: number): void {
    for (const prop of this.#loose) {
      if (!prop.body || prop.body.isSleeping()) continue;
      prop.position.copy(prop.body.translation());
      prop.rotation.copy(prop.body.rotation());
      this.#show(prop.slot, prop.position, prop.rotation);
    }
    for (const shard of this.#shards) {
      if (!shard.body) continue;
      shard.age += dt;
      if (shard.age > SHARD_SECONDS) {
        this.#physics.removeRigidBody(shard.body);
        shard.body = undefined;
        this.#field.hide(shard.slot, true);
        continue;
      }
      this.#show(shard.slot, shard.body.translation(), shard.body.rotation());
    }
  }

  #show(slot: number, at: Readonly<Vec3>, turn: Readonly<Quat>): void {
    this.#field.move(slot, at.x, at.y, at.z, turn.x, turn.y, turn.z, turn.w);
  }
}

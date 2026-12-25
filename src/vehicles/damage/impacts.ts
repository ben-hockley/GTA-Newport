/** Finds out which vehicles have hit something in the last physics step, where and how hard. */
import type { Collider, TempContactManifold, World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import { effects } from '../../engine/effects.ts';
import { Layer } from '../../engine/layers.ts';
import { vehicles } from '../../engine/vehicles.ts';
import type { Crash, DamagedCar } from './car.ts';
import { BUMP, dentDepth, endsOf } from './rules.ts';

/** A crash takes a few steps. All that happens within this many counts as one. */
const STEPS = 3;
/** Steps after it in which being pushed against the same thing does nothing more. */
const CALM = 14;
/** m/s² of brakes, tyres and the engine. More than this in one step is a crash. */
const DRIVEN = 0.5;
/** Share of its speed that a car keeps while its nose gives way, and the most of it, in m/s. */
const [GIVES, MOST] = [0.4, 5];
/** m/s at which metal that is dragged along throws sparks. */
const SCRAPES = 6;
/** A change of speed, in m/s, that throws a rider off, and one that knocks over a motorbike without one. */
const [THROWS, KNOCKS] = [4.5, 2.2];
/** The share of it that the rider does not feel. */
const CARRIES = 0.85;
const SOLID = Layer.static | Layer.vehicles;

const [now, point, change] = [new Vector3(), new Vector3(), new Vector3()];
const turn = new Quaternion();

/** What is remembered about one vehicle. */
class Trace {
  readonly velocity = new Vector3();
  readonly spin = new Vector3();
  known = false;
  /** Steps since the crash began, or -1, and until another one counts. */
  since = -1;
  calm = 0;
  readonly low = new Vector3();
  readonly high = new Vector3();
  /** The change of its velocity so far, in the world. */
  readonly change = new Vector3();
  turned = 0;
  other: EntityId | undefined;
  touched = false;
}

export class Impacts {
  readonly #physics: PhysicsWorld;
  readonly #random: () => number;
  readonly #traces = new WeakMap<DamagedCar, Trace>();
  #car: DamagedCar | undefined;
  #trace = new Trace();
  #collider: Collider | undefined;
  #contacts = 0;
  readonly #way = new Vector3();
  readonly #crash: Crash & { low: Vector3; high: Vector3; change: number };
  /** Who drives a vehicle, so that somebody can be blamed. */
  readonly #driverOf: (vehicle: EntityId) => EntityId | null;

  constructor(physics: PhysicsWorld, random: () => number, driverOf: (vehicle: EntityId) => EntityId | null) {
    this.#physics = physics;
    this.#random = random;
    this.#driverOf = driverOf;
    this.#crash = { low: new Vector3(), high: new Vector3(), way: this.#way, change: 0 };
  }

  /** It was put somewhere else. */
  forget(car: DamagedCar): void {
    this.#traces.delete(car);
  }

  /** After the physics step. */
  look(car: DamagedCar): void {
    const { body, kinematic } = car.vehicle;
    let trace = this.#traces.get(car);
    if (!trace) this.#traces.set(car, (trace = new Trace()));
    if (kinematic || body.isSleeping()) {
      // What sleeps stands still, and may be hit in the next step.
      trace.known = !kinematic;
      trace.velocity.set(0, 0, 0);
      trace.spin.set(0, 0, 0);
      trace.since = -1;
      return;
    }
    now.copy(body.linvel());
    const spun = point.copy(body.angvel()).sub(trace.spin).length();
    trace.spin.copy(body.angvel());
    change.copy(now).sub(trace.velocity);
    const before = trace.velocity.length();
    trace.velocity.copy(now);
    if (!trace.known) {
      trace.known = true;
      return;
    }
    if (trace.calm > 0) trace.calm--;
    const jolt = change.length();
    const crashes = jolt > DRIVEN && trace.calm === 0;
    if (crashes || trace.since >= 0 || before > SCRAPES) this.#touch(car, trace, crashes);
    if (crashes && trace.touched) {
      if (trace.since < 0) {
        trace.since = 0;
        trace.change.set(0, 0, 0);
        trace.turned = 0;
      }
      trace.change.add(change);
      trace.turned += spun;
    }
    if (trace.since < 0 || ++trace.since < STEPS) return;
    trace.since = -1;
    this.#finish(car, trace);
  }

  /** Where it touches walls and other vehicles. */
  #touch(car: DamagedCar, trace: Trace, crashes: boolean): void {
    this.#car = car;
    this.#trace = trace;
    this.#contacts = 0;
    if (trace.since < 0) {
      trace.low.setScalar(Infinity);
      trace.high.setScalar(-Infinity);
      trace.other = undefined;
    }
    trace.touched = false;
    const { body } = car.vehicle;
    for (let i = 0; i < body.numColliders(); i++) {
      this.#collider = body.collider(i);
      this.#physics.contactPairsWith(this.#collider, this.#pair);
    }
    if (this.#contacts === 0) return;
    trace.touched = true;
    if (!crashes) this.#scrape(car);
  }

  readonly #pair = (other: Collider): void => {
    if (((other.collisionGroups() >>> 16) & SOLID) === 0 || other.isSensor() || !this.#collider) return;
    const entity = (other.parent()?.userData as { entity?: EntityId } | undefined)?.entity;
    const before = this.#contacts;
    this.#physics.contactPair(this.#collider, other, this.#read);
    if (this.#contacts > before && entity !== undefined) this.#trace.other = entity;
  };

  readonly #read = (manifold: TempContactManifold): void => {
    const [car, { low, high }] = [this.#car, this.#trace];
    if (!car) return;
    for (let i = 0; i < manifold.numSolverContacts(); i++) {
      const at = manifold.solverContactPoint(i);
      if (!at) continue;
      this.#contacts++;
      car.toLocal(at, point);
      low.min(point);
      high.max(point);
    }
  };

  #scrape(car: DamagedCar): void {
    const { velocity } = car.vehicle;
    const fast = velocity.length();
    if (fast < SCRAPES || this.#random() > 0.45) return;
    const { low, high } = this.#trace;
    car.toWorld(point.lerpVectors(low, high, this.#random()), point);
    effects.sparks(point, { x: velocity.x * 0.3, y: 0.7, z: velocity.z * 0.3 }, 1 + Math.floor(fast / 9));
  }

  #finish(car: DamagedCar, { low, high, change: total, turned, other }: Trace): void {
    const { vehicle } = car;
    const { size } = vehicle.handling;
    const [front, rear] = endsOf(vehicle.handling);
    // A blow off the middle turns it instead of stopping it.
    const strength = total.length() + Math.min(6, turned) * size.length * 0.16;
    if (strength < BUMP || low.x === Infinity) return;
    const way = this.#way.copy(total).applyQuaternion(turn.copy(vehicle.rotation).invert());
    // The road under it is not what it has crashed into.
    way.y *= 0.35;
    if (way.lengthSq() < 0.04) return;
    way.normalize();
    // To the skin of the car: the contacts lie anywhere between the two.
    this.#toSkin(low, high, way, size.width, front, rear);
    this.#crash.low.copy(low);
    this.#crash.high.copy(high);
    this.#crash.change = strength;
    const found = this.#traces.get(car);
    if (found) found.calm = CALM;
    car.crash(this.#crash, other === undefined ? this.#driverOf(vehicle.entity) : this.#driverOf(other));
    this.#show(car, low, high, way, strength);
    if (vehicle.handling.bike && strength > (vehicle.occupants[0] == null ? KNOCKS : THROWS)) {
      // The rider goes on as fast as the bike was before it hit something.
      vehicles.unseat(vehicle, point.copy(vehicle.body.linvel()).addScaledVector(total, -CARRIES));
    }
    // While the metal gives way the car goes on, or it would stop half a metre short of what it hit.
    const depth = dentDepth(strength, Math.max(high.x - low.x, high.z - low.z));
    if (depth < 0.06 || !vehicle.body.isDynamic()) return;
    const on = Math.min(MOST, strength * GIVES, depth / 0.11);
    vehicle.body.applyImpulse(point.copy(total).setY(0).normalize().multiplyScalar(-on * vehicle.handling.mass), true);
    if (found) found.velocity.copy(vehicle.body.linvel());
  }

  #toSkin(low: Vector3, high: Vector3, way: Readonly<Vec3>, width: number, front: number, rear: number): void {
    if (Math.abs(way.z) > Math.abs(way.x)) {
      const end = way.z > 0 ? front : rear;
      if (way.z > 0) low.z = Math.min(low.z, end);
      else high.z = Math.max(high.z, end);
      // Only as deep as what stands out.
      if (way.z > 0) high.z = Math.min(high.z, end + 0.35);
      else low.z = Math.max(low.z, end - 0.35);
      return;
    }
    const side = (-Math.sign(way.x) * width) / 2;
    if (way.x > 0) {
      low.x = Math.min(low.x, side);
      high.x = Math.min(high.x, side + 0.25);
    } else {
      high.x = Math.max(high.x, side);
      low.x = Math.max(low.x, side - 0.25);
    }
  }

  /** Sparks, flakes and dust. */
  #show(car: DamagedCar, low: Vector3, high: Vector3, way: Readonly<Vec3>, strength: number): void {
    const { velocity, rotation } = car.vehicle;
    const out = now.copy(way).applyQuaternion(rotation).multiplyScalar(Math.min(6, 1 + strength * 0.3));
    out.y = 1 + strength * 0.08;
    const many = Math.min(5, 1 + Math.floor(strength / 4));
    for (let i = 0; i < many; i++) {
      point.set(low.x + (high.x - low.x) * this.#random(), low.y + (high.y - low.y) * this.#random() + 0.1, low.z + (high.z - low.z) * this.#random());
      car.toWorld(point, point);
      effects.sparks(point, out, Math.round(2 + strength * 0.5));
      if (strength > 5) effects.debris('metal', point, { x: out.x * 0.5 + velocity.x * 0.3, y: 1.4, z: out.z * 0.5 + velocity.z * 0.3 }, Math.round(strength * 0.35), 0.2);
    }
    if (strength > 6) effects.puff(point, { x: out.x * 0.2, y: 0.4, z: out.z * 0.2 }, Math.min(2, strength * 0.09), 0.25, 1.2);
  }
}

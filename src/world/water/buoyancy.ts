/**
 * What the river does to things that fall into it: it lifts them, slows them down and carries them along. Cars float
 * for a few seconds while they fill up, and then sink.
 */
import RAPIER, { type Collider, type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { type Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { collisionGroups, Layer } from '../../engine/layers.ts';

/** On the river's rigid body, for a ray that is cast with `queryGroups('water')`. */
export interface WaterBody {
  readonly surface: 'water';
  /** Velocity of the water in m/s. Fills in `out`. */
  flowAt(x: number, z: number, out: { x: number; z: number }): void;
}

/** What it should look like. */
export interface WaterEffects {
  /** Something of this radius hit the surface at `speed` m/s. */
  splash(x: number, z: number, radius: number, speed: number, velocityX: number, velocityZ: number): void;
  /** Something of this radius is moving through the surface. Called every `radius` metres or so. */
  wake(x: number, z: number, radius: number, speed: number, velocityX: number, velocityZ: number): void;
}

/** Metres of the map that the water covers. What is dry there is above its surface. */
export interface WaterArea {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

interface Floating {
  body: RigidBody;
  /** Box around all of its colliders, in the body's own space. */
  readonly centre: Vector3;
  readonly half: Vector3;
  readonly position: Vector3;
  vehicle: boolean;
  /** How much of its weight the water carries when all of it is under, while dry and once full of water. */
  lift: number;
  liftFull: number;
  /** 0 is dry inside, 1 full of water. */
  flood: number;
  /** Share of it that is under water. */
  under: number;
  step: number;
  travelled: number;
}

const GRAVITY = 9.81;
/** Seconds that a car under water takes to fill. */
const FILLING = 13;
/** A hull this full no longer keeps the water out of sight. */
const SHIPPED = 0.5;
/** Steps out of the water after which something is forgotten. */
const FORGET = 90;
const HALF_DEPTH = 8;

const membership = (collider: Collider): number => collider.collisionGroups() >>> 16;

/** Half the size of a collider along its own axes. */
function halfSize(collider: Collider, out: Vector3): Vector3 {
  switch (collider.shapeType()) {
    case RAPIER.ShapeType.Cuboid:
    case RAPIER.ShapeType.RoundCuboid:
      return out.copy(collider.halfExtents() ?? out.setScalar(0.5));
    case RAPIER.ShapeType.Ball:
      return out.setScalar(collider.radius());
    case RAPIER.ShapeType.Capsule:
      return out.set(collider.radius(), collider.halfHeight() + collider.radius(), collider.radius());
    case RAPIER.ShapeType.Cylinder:
    case RAPIER.ShapeType.Cone:
      return out.set(collider.radius(), collider.halfHeight(), collider.radius());
    case RAPIER.ShapeType.ConvexPolyhedron: {
      const vertices = collider.vertices();
      out.set(0, 0, 0);
      for (let i = 0; i < vertices.length; i++) {
        const axis = i % 3;
        out.setComponent(axis, Math.max(out.getComponent(axis), Math.abs(vertices[i] ?? 0)));
      }
      return out;
    }
    default:
      return out.setScalar(Math.cbrt(collider.volume()) / 2);
  }
}

export class Buoyancy {
  readonly #physics: PhysicsWorld;
  readonly #body: RigidBody;
  readonly #sensor: Collider;
  readonly #flowAt: WaterBody['flowAt'];
  readonly #without: ((x: number, z: number) => boolean) | undefined;
  readonly #things = new Map<number, Floating>();
  effects: WaterEffects | undefined;
  #level: number;
  #step = 0;
  #dt = 1 / 60;

  readonly #centre: Vector3;
  readonly #point = new Vector3();
  readonly #velocity = new Vector3();
  readonly #impulse = new Vector3();
  readonly #translation = new Vector3();
  readonly #rotation = new Quaternion();
  readonly #inverse = new Quaternion();
  readonly #size = new Vector3();
  readonly #flow = { x: 0, z: 0 };

  /** `without` tells where other water takes over inside the area. */
  constructor(physics: PhysicsWorld, area: WaterArea, level: number, flowAt: WaterBody['flowAt'], without?: (x: number, z: number) => boolean) {
    this.#physics = physics;
    this.#level = level;
    this.#flowAt = flowAt;
    this.#without = without;
    const { minX, maxX, minZ, maxZ } = area;
    const [width, length] = [maxX - minX, maxZ - minZ];
    this.#centre = new Vector3(minX + width / 2, level - HALF_DEPTH, minZ + length / 2);
    this.#body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.#body.userData = { surface: 'water', flowAt } satisfies WaterBody;
    this.#sensor = physics.createCollider(
      RAPIER.ColliderDesc.cuboid(width / 2, HALF_DEPTH, length / 2)
        .setTranslation(this.#centre.x, this.#centre.y, this.#centre.z)
        .setSensor(true)
        // Characters are kinematic, which Rapier would not pair with something that stands still.
        .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL)
        .setCollisionGroups(collisionGroups('water')),
      this.#body,
    );
  }

  /** How many things are in the water or have just left it. */
  get count(): number {
    return this.#things.size;
  }

  /** Call before the physics step. */
  update(level: number, dt: number): void {
    this.#dt = dt;
    this.#step++;
    if (Math.abs(level - this.#level) > 0.0005) {
      this.#level = level;
      this.#centre.y = level - HALF_DEPTH;
      this.#sensor.setTranslation(this.#centre);
    }
    this.#physics.intersectionPairsWith(this.#sensor, this.#meet);
    for (const [handle, thing] of this.#things) {
      if (this.#step - thing.step > FORGET) this.#things.delete(handle);
    }
  }

  /**
   * Fills in the matrices that take the world to each hull that is still dry inside, where it fills the cube from
   * -1 to 1. Leaves the first `count` as they are, and returns how many there are then.
   */
  dryHulls(eye: Readonly<{ x: number; z: number }>, out: readonly Matrix4[], count = 0): number {
    for (const { body, centre, half, vehicle, flood, step } of this.#things.values()) {
      const matrix = out[count];
      if (!matrix) break;
      if (!vehicle || flood > SHIPPED || step !== this.#step || !body.isValid()) continue;
      body.translation(this.#translation);
      if (Math.hypot(this.#translation.x - eye.x, this.#translation.z - eye.z) > 120) continue;
      body.rotation(this.#rotation);
      this.#point.copy(centre).applyQuaternion(this.#rotation).add(this.#translation);
      // A little inside the bodywork, which hides the edge.
      matrix.compose(this.#point, this.#rotation, this.#size.copy(half).addScalar(-0.03)).invert();
      count++;
    }
    return count;
  }

  dispose(): void {
    this.#things.clear();
    this.#physics.removeRigidBody(this.#body);
  }

  readonly #meet = (collider: Collider): void => {
    const body = collider.parent();
    if (!body || body.isFixed()) return;
    let thing = this.#things.get(body.handle);
    // A body has one box, however many colliders it has.
    if (thing?.step === this.#step) return;
    if (this.#without) {
      body.translation(this.#translation);
      if (this.#without(this.#translation.x, this.#translation.z)) return;
    }
    const entered = !thing;
    if (!thing) {
      thing = this.#measure(body, collider);
      this.#things.set(body.handle, thing);
    }
    const missed = this.#step - thing.step;
    thing.step = this.#step;
    body.translation(this.#translation);
    if (body.isDynamic()) {
      // On the bed, or adrift with nothing left to change.
      if (body.isSleeping()) return;
      body.linvel(this.#velocity);
      if (entered || missed > 20) this.#hit(thing);
      this.#push(thing);
      body.linvel(this.#velocity);
    } else {
      this.#velocity.subVectors(this.#translation, thing.position).divideScalar(this.#dt);
      if (entered || missed > 20) this.#velocity.set(0, 0, 0);
      thing.under = 0.5;
    }
    this.#trail(thing);
    thing.position.copy(this.#translation);
  };

  #measure(body: RigidBody, met: Collider): Floating {
    const low = new Vector3(Infinity, Infinity, Infinity);
    const high = new Vector3(-Infinity, -Infinity, -Infinity);
    const corner = new Vector3();
    const [half, turn] = [new Vector3(), new Quaternion()];
    let volume = 0;
    let groups = membership(met);
    for (let i = 0; i < body.numColliders(); i++) {
      const collider = body.collider(i);
      if (collider.isSensor()) continue;
      groups |= membership(collider);
      volume += collider.volume();
      halfSize(collider, half);
      const at = collider.translationWrtParent();
      const rotation = collider.rotationWrtParent();
      if (rotation) turn.set(rotation.x, rotation.y, rotation.z, rotation.w);
      else turn.identity();
      for (let c = 0; c < 8; c++) {
        corner.set(c & 1 ? half.x : -half.x, c & 2 ? half.y : -half.y, c & 4 ? half.z : -half.z).applyQuaternion(turn);
        if (at) corner.add(at);
        low.min(corner);
        high.max(corner);
      }
    }
    if (low.x > high.x) {
      low.setScalar(-0.3);
      high.setScalar(0.3);
    }
    const vehicle = (groups & Layer.vehicles) !== 0;
    // People float, just. Everything else goes by its density.
    const density = (volume * 1000) / Math.max(body.mass(), 0.001);
    const lift = vehicle ? 1.9 : groups & Layer.ragdolls ? 1.08 : Math.min(4, density);
    body.translation(this.#translation);
    return {
      body, vehicle, lift, liftFull: vehicle ? 0.5 : lift, flood: 0, under: 0, step: this.#step, travelled: 0,
      centre: new Vector3().addVectors(low, high).multiplyScalar(0.5),
      half: new Vector3().subVectors(high, low).multiplyScalar(0.5),
      position: this.#translation.clone(),
    };
  }

  /** Lifts and slows the body at eight points spread through it, so that it also rolls and rights itself. */
  #push(thing: Floating): void {
    const { body, centre, half } = thing;
    const mass = body.mass();
    const share = mass / 8;
    const lift = thing.lift + (thing.liftFull - thing.lift) * thing.flood;
    body.rotation(this.#rotation);
    // Half the height of one of the eight parts, however the body is turned.
    const upright = this.#size.set(0, 1, 0).applyQuaternion(this.#inverse.copy(this.#rotation).invert());
    const tall = Math.max(0.05, (Math.abs(upright.x) * half.x + Math.abs(upright.y) * half.y + Math.abs(upright.z) * half.z) / 2);
    this.#flowAt(this.#translation.x, this.#translation.z, this.#flow);
    // Small things stop sooner.
    const grip = 0.5 / Math.max(0.2, Math.cbrt(half.x * half.y * half.z) * 2);
    let under = 0;
    for (let i = 0; i < 8; i++) {
      this.#point.set(
        centre.x + (i & 1 ? 0.5 : -0.5) * half.x,
        centre.y + (i & 2 ? 0.5 : -0.5) * half.y,
        centre.z + (i & 4 ? 0.5 : -0.5) * half.z,
      ).applyQuaternion(this.#rotation).add(this.#translation);
      const wet = Math.min(1, Math.max(0, (this.#level - this.#point.y) / (2 * tall) + 0.5));
      if (wet === 0) continue;
      under += wet / 8;
      body.velocityAtPoint(this.#point, this.#velocity);
      const x = this.#flow.x - this.#velocity.x;
      const y = -this.#velocity.y;
      const z = this.#flow.z - this.#velocity.z;
      const speed = Math.hypot(x, y, z);
      const slow = 1 - Math.exp(-this.#dt * wet * (0.35 + grip * speed));
      const damp = 1 - Math.exp(-this.#dt * wet * (2.6 + grip * speed * 2));
      this.#impulse.set(x * slow, y * damp + lift * GRAVITY * wet * this.#dt, z * slow).multiplyScalar(share);
      body.applyImpulseAtPoint(this.#impulse, this.#point, true);
    }
    thing.under = under;
    if (thing.vehicle) thing.flood = Math.min(1, thing.flood + (Math.max(0, under - 0.2) * this.#dt) / (FILLING * 0.4));
  }

  #hit(thing: Floating): void {
    const speed = -this.#velocity.y;
    if (speed < 1) return;
    const { x, z } = this.#translation;
    this.effects?.splash(x, z, Math.hypot(thing.half.x, thing.half.z) * 0.7, speed, this.#velocity.x, this.#velocity.z);
  }

  /** Froth behind anything that moves through the surface. */
  #trail(thing: Floating): void {
    if (thing.under < 0.05 || this.#translation.y + thing.half.y < this.#level - 0.1) return;
    const { x, z } = this.#translation;
    this.#flowAt(x, z, this.#flow);
    const speed = Math.hypot(this.#velocity.x - this.#flow.x, this.#velocity.z - this.#flow.z);
    if (speed < 0.7) return;
    const radius = Math.max(0.35, Math.hypot(thing.half.x, thing.half.z) * 0.6);
    thing.travelled += speed * this.#dt;
    if (thing.travelled < radius * 0.7) return;
    thing.travelled = 0;
    this.effects?.wake(x, z, radius, speed, this.#velocity.x, this.#velocity.z);
  }
}

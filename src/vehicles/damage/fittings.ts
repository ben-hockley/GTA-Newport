/** Doors, lids and bumpers: they come loose, flap about and fall off. What has fallen off is a thing of its own. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Box3, Matrix4, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import type { Vec3 } from '../../engine/contracts.ts';
import { InterpolatedTransform } from '../../engine/interpolation.ts';
import { collisionGroups, queryGroups } from '../../engine/layers.ts';
import { sounds } from '../../engine/sounds.ts';
import type { RoadVehicle } from '../physics/vehicle.ts';
import { BUMPERS, LOOKS, LOOSE, type LoosePart, type ModelName } from '../visual/catalogue.ts';
import type { Crush } from '../visual/crush.ts';
import { jointMatrix } from '../visual/joints.ts';
import { type PartPlace, partsOf } from './rules.ts';

/** Metres that the metal around a part has to move before it does not shut any more, and before it comes off. */
const [LOOSENS, TEARS] = [0.1, 0.36];
const GROUPS = collisionGroups('projectiles');
/** Bits that may lie about at once. */
const MOST = 28;
/** How fast a loose part has to hit its stop to be torn off, in shares of its way per second. */
const RIPS = 5.5;
/** In kg. */
const WEIGHTS = { bumper: 7, door: 20, lid: 14 } as const;
/** Seconds until cars bump into it. At first it is still inside of the one that it is from. */
const GHOST = 0.7;
const FREE = queryGroups('static', 'projectiles') & 0xffff | (GROUPS & 0xffff0000);

const [axis, centre, size, speed, about] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [turn, matrix, spare] = [new Quaternion(), new Matrix4(), new Matrix4()];
const ONE = new Vector3(1, 1, 1);

/** A part on the road. */
class Bit extends InterpolatedTransform {
  readonly body: RigidBody;
  /** From its middle to the middle of the car, as it was built. */
  readonly #offset: Matrix4;
  /** For drawing. */
  readonly matrix = new Matrix4();
  readonly owner: Fittings;
  readonly part: LoosePart;
  age = 0;

  constructor(body: RigidBody, offset: Vector3, owner: Fittings, part: LoosePart) {
    super();
    this.body = body;
    this.owner = owner;
    this.part = part;
    this.#offset = new Matrix4().makeTranslation(-offset.x, -offset.y, -offset.z);
    this.snap(body.translation(), body.rotation());
  }

  place(object: Object3D, alpha: number): void {
    this.apply(object, alpha);
    this.matrix.compose(object.position, object.quaternion, ONE).multiply(this.#offset);
  }
}

/** All that lies about, whichever car it is from. */
export class Scrap {
  readonly #physics: PhysicsWorld;
  readonly #bits: Bit[] = [];
  readonly #object = new Object3D();

  constructor(physics: PhysicsWorld) {
    this.#physics = physics;
  }

  get count(): number {
    return this.#bits.length;
  }

  /** `at` is where the car's middle would be if the part were still on it, and `box` the part in the space of the car. */
  add(owner: Fittings, part: LoosePart, at: Matrix4, box: Box3, velocity: Readonly<Vec3>, spin: Readonly<Vec3>): Matrix4 {
    if (this.#bits.length >= MOST) this.#drop(0, true);
    box.getCenter(centre);
    box.getSize(size);
    const offset = centre.clone();
    turn.setFromRotationMatrix(at);
    centre.applyMatrix4(at);
    const body = this.#physics.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(centre.x, centre.y, centre.z).setRotation(turn).setLinvel(velocity.x, velocity.y, velocity.z).setAngvel(spin).setLinearDamping(0.15).setAngularDamping(0.4).setCcdEnabled(true),
    );
    body.userData = { surface: 'metal' };
    const half = (whole: number): number => Math.max(0.025, whole / 2 - 0.03);
    const [x, y, z] = [half(size.x), half(size.y), half(size.z)];
    const kind = kindOf(part);
    const add = (desc: RAPIER.ColliderDesc, share: number): void => {
      this.#physics.createCollider(desc.setMass(WEIGHTS[kind] * share).setFriction(0.6).setRestitution(0.15).setCollisionGroups(FREE).setSolverGroups(FREE), body);
    };
    if (kind === 'bumper') {
      // It bends around the corners of the car, and there is nothing in between.
      const outside = part === 'bumper-front' ? -1 : 1;
      add(RAPIER.ColliderDesc.cuboid(x, y, z * 0.3).setTranslation(0, 0, outside * z * 0.7), 0.7);
      for (const side of [-1, 1]) add(RAPIER.ColliderDesc.cuboid(0.05, y, z * 0.7).setTranslation(side * (x - 0.05), 0, -outside * z * 0.3), 0.15);
    } else add(RAPIER.ColliderDesc.cuboid(x, y, z), 1);
    const bit = new Bit(body, offset, owner, part);
    this.#bits.push(bit);
    bit.place(this.#object, 1);
    return bit.matrix;
  }

  /** Takes away what is from this car. */
  clear(owner: Fittings): void {
    for (let i = this.#bits.length - 1; i >= 0; i--) if (this.#bits[i]?.owner === owner) this.#drop(i, false);
  }

  #drop(i: number, gone: boolean): void {
    const [bit] = this.#bits.splice(i, 1);
    if (!bit) return;
    if (bit.body.isValid()) this.#physics.removeRigidBody(bit.body);
    if (gone) bit.owner.off[bit.part] = null;
  }

  fixedUpdate(dt: number): void {
    for (const bit of this.#bits) {
      if (!bit.body.isSleeping()) bit.record(bit.body.translation(), bit.body.rotation());
      if (bit.age < GHOST && (bit.age += dt) >= GHOST) {
        for (let i = 0; i < bit.body.numColliders(); i++) {
          bit.body.collider(i).setCollisionGroups(GROUPS);
          bit.body.collider(i).setSolverGroups(GROUPS);
        }
      }
    }
  }

  update(alpha: number): void {
    for (const bit of this.#bits) bit.place(this.#object, bit.body.isSleeping() ? 1 : alpha);
  }

  dispose(): void {
    while (this.#bits.length > 0) this.#drop(0, false);
  }
}

/** Where a loose part has swung to, and how fast it moves. */
interface Swing {
  open: number;
  speed: number;
}

const BOXES: Readonly<Record<'lid' | 'door' | 'bumper', readonly [number, number, number]>> = { lid: [1.2, 0.08, 0.8], door: [0.12, 1, 0.9], bumper: [1.6, 0.35, 0.3] };

const kindOf = (part: LoosePart): keyof typeof BOXES => (part.startsWith('bumper') ? 'bumper' : part.startsWith('door') ? 'door' : 'lid');

/** The parts of one car. */
export class Fittings {
  /** For drawing: how far loose ones are open, and where those are that have come off. */
  readonly swings: Partial<Record<LoosePart, number | undefined>> = {};
  readonly off: Partial<Record<LoosePart, Matrix4 | null | undefined>> = {};
  readonly #model: ModelName;
  readonly #scrap: Scrap;
  readonly #places: readonly PartPlace[];
  readonly #loose = new Map<LoosePart, Swing>();
  /** The part as it was modelled, if that is known. */
  readonly #boxOf: (part: LoosePart, out: Box3) => boolean;
  readonly #velocity = new Vector3();
  #known = false;

  constructor(model: ModelName, vehicle: RoadVehicle, scrap: Scrap, boxOf: (part: LoosePart, out: Box3) => boolean) {
    this.#model = model;
    this.#scrap = scrap;
    this.#places = partsOf(model, vehicle.handling);
    this.#boxOf = boxOf;
  }

  get moving(): boolean {
    return this.#loose.size > 0;
  }

  /** Loosens what is mounted on bent metal, and takes off what has lost its hold. */
  strain(crush: Crush, vehicle: RoadVehicle, random: () => number): void {
    for (const { part, x, y, z } of this.#places) {
      if (this.off[part] !== undefined) continue;
      const far = crush.at(about.set(x, y, z), speed).length();
      const bumper = (BUMPERS as readonly LoosePart[]).includes(part);
      if (far > (bumper ? 0.24 : TEARS) * (0.8 + random() * 0.5)) this.tear(part, vehicle, speed.multiplyScalar(-4), random);
      else if (far > LOOSENS && !bumper && !this.#loose.has(part)) this.#loose.set(part, { open: 0.03, speed: 0.6 });
    }
  }

  /** Off it goes. `kick` is in m/s, in the space of the car. */
  tear(part: LoosePart, vehicle: RoadVehicle, kick: Readonly<Vec3>, random: () => number): void {
    if (this.off[part] !== undefined || !this.#places.some((place) => place.part === part)) return;
    const { joints } = LOOKS[this.#model];
    const joint = part in joints ? joints[part as keyof typeof joints] : undefined;
    const open = this.swings[part] ?? 0;
    this.#loose.delete(part);
    this.swings[part] = undefined;
    const box = new Box3();
    if (!this.#boxOf(part, box)) this.#guess(part, box);
    matrix.compose(vehicle.position, vehicle.rotation, ONE);
    if (joint) matrix.multiply(jointMatrix(joint, open, part.endsWith('right'), spare));
    const out = new Vector3().copy(kick).applyQuaternion(vehicle.rotation).add(vehicle.velocity);
    out.x += (random() - 0.5) * 1.2;
    out.y += 0.8 + random() * 1.2;
    out.z += (random() - 0.5) * 1.2;
    const spin = { x: (random() - 0.5) * 9, y: (random() - 0.5) * 7, z: (random() - 0.5) * 9 };
    this.off[part] = this.#scrap.add(this, part, matrix, box, out, spin);
    sounds.play('hit-metal', { at: vehicle.position, rate: 0.7 });
  }

  #guess(part: LoosePart, out: Box3): void {
    const place = this.#places.find((each) => each.part === part);
    if (place) out.setFromCenterAndSize(centre.copy(place), size.set(...BOXES[kindOf(part)]));
  }

  /** The car has exploded. */
  burst(vehicle: RoadVehicle, random: () => number): void {
    let left = this.#places.length;
    for (const { part, x, y, z } of this.#places) {
      const bumper = part.startsWith('bumper');
      // Lorries have few parts. The last of them comes off if none has yet.
      const must = --left === 0 && !this.#places.some((place) => this.off[place.part] !== undefined);
      if (random() < (bumper ? 0.55 : part === 'bonnet' ? 0.95 : 0.62) || must) {
        const out = 2.5 + random() * 4;
        this.tear(part, vehicle, { x: Math.sign(x) * out, y: (part === 'bonnet' || part === 'boot' ? 7 : 2.5) + random() * 4 + y * 0.5, z: (z / 2) * out * 0.8 }, random);
      } else if (!bumper && this.off[part] === undefined) this.#loose.set(part, { open: 0.2 + random() * 0.5, speed: 1 });
    }
  }

  /** Lets loose parts swing as the car moves. Once per fixed step, after it. */
  step(dt: number, vehicle: RoadVehicle, random: () => number): void {
    if (this.#loose.size === 0) {
      this.#known = false;
      return;
    }
    // How hard the car is being pushed, in its own space.
    speed.copy(vehicle.velocity).sub(this.#velocity).divideScalar(dt);
    this.#velocity.copy(vehicle.velocity);
    turn.copy(vehicle.rotation).invert();
    speed.applyQuaternion(turn);
    if (!this.#known) speed.set(0, 0, 0);
    this.#known = true;
    speed.clampLength(0, 60);
    const wind = vehicle.speed;
    const up = axis.set(0, 1, 0).applyQuaternion(vehicle.rotation).y;
    for (const [part, swing] of this.#loose) {
      let push: number;
      if (part === 'bonnet') push = wind * Math.abs(wind) * 0.012 * (0.7 + random() * 0.6) - 5.5 * up - speed.z * 0.12 + Math.abs(speed.y) * 0.1;
      else if (part === 'boot') push = -5 * up + speed.z * 0.1 + Math.abs(speed.y) * 0.14;
      else {
        // Front hinges: braking throws a door open, and so does a bend that leads away from it.
        const right = part.endsWith('right') ? 1 : -1;
        const back = part.startsWith('door-back');
        push = back ? -speed.z * 0.4 + wind * 0.02 : speed.z * 0.25 - speed.x * right * 0.3 - wind * Math.abs(wind) * 0.006;
      }
      swing.speed = (swing.speed + push * dt) * Math.exp(-dt * 0.9);
      swing.open += swing.speed * dt;
      const limit = part === 'bonnet' ? 1 : 0.95;
      if (swing.open < 0 || swing.open > limit) {
        const hard = Math.abs(swing.speed);
        if (swing.open > limit && hard > RIPS * (0.8 + random() * 0.5)) {
          this.tear(part, vehicle, { x: 0, y: 1.5, z: part === 'bonnet' ? wind * 0.35 : 0 }, random);
          continue;
        }
        if (hard > 1.4) sounds.play('car-door-close', { at: vehicle.position, volume: Math.min(0.7, hard * 0.15), rate: 1.2 });
        swing.open = Math.min(limit, Math.max(0, swing.open));
        swing.speed *= -0.3;
      }
      // Its lock is broken, so it never quite shuts.
      this.swings[part] = Math.max(0.035, swing.open);
    }
  }

  describe(): { lost: LoosePart[]; loose: LoosePart[] } {
    return { lost: LOOSE.filter((part) => this.off[part] !== undefined), loose: [...this.#loose.keys()] };
  }

  /** Takes off and loosens what `describe` has named. Parts that have come off are gone. */
  wear(lost: readonly string[], loose: readonly string[]): void {
    this.restore();
    for (const { part } of this.#places) {
      if (lost.includes(part)) this.off[part] = null;
      else if (loose.includes(part)) this.#loose.set(part, { open: 0.035, speed: 0 });
    }
  }

  /** All back on. */
  restore(): void {
    this.#scrap.clear(this);
    this.#loose.clear();
    for (const part of LOOSE) this.swings[part] = this.off[part] = undefined;
  }
}

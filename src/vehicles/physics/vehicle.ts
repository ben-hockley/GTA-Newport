import RAPIER, {
  type Collider,
  type DynamicRayCastVehicleController,
  type RigidBody,
  type World as PhysicsWorld,
} from '@dimforge/rapier3d-compat';
import { type Object3D, Quaternion, Vector3 } from 'three/webgpu';
import type { DriveControls, EntityId, Quat, Vec3 } from '../../engine/contracts.ts';
import { InterpolatedTransform } from '../../engine/interpolation.ts';
import { collisionGroups, Layer, queryGroups } from '../../engine/layers.ts';
import { FIXED_STEP } from '../../engine/loop.ts';
import { headingRotation, type Vehicle, type VehicleLights, type WheelState, type WheelSurface } from '../../engine/vehicles.ts';
import { Balance } from './balance.ts';
import type { Coupling } from './coupling.ts';
import { Drivetrain } from './drivetrain.ts';
import type { Handling } from './handling.ts';
import { gripCurve, loadFactor, surfaceGrip, SURFACES } from './tyre.ts';

const GRAVITY = 9.81;
const DEGREES = Math.PI / 180;
/** Shortest length of a suspension leg, in metres. */
const LEG = 0.05;
/** Bump stops: how much stiffer than the spring, and over which part of the travel. */
const STOP_STIFFNESS = 5;
const STOP_START = 0.55;
/**
 * Ground that leans further than this from the vehicle's own up, as a cosine, is the face of a step such as a kerb. A tyre
 * rolls over its edge, but a ray can end on it, and would then take all of the forward speed for a blow from below.
 */
const FACE = Math.cos(40 * DEGREES);
/** Dampers take no more than this, in m/s. It is a fall from nearly 2 m. */
const BLOW = 6;
/** What bumps into things starts this high up at least, in metres, or a kerb would catch the nose of a low car. */
const UNDERSIDE = 0.18;
/**
 * The same against the ground and everything fixed to it. Wheels climb what is lower than their axles, but at speed the
 * nose is there long before the springs have lifted it. So it lets a ledge up to about its axles pass, or of this
 * much under big wheels, in metres. Walls, bollards and barriers are all higher.
 */
const LEDGE = 0.36;
/** But no more than this above the axle, in metres. */
const OVER_AXLE = 0.04;
/**
 * After a real fall the springs alone are too weak, and the lower underside has to meet the ground as well: from this
 * speed downwards, in m/s, or after this many seconds with no wheel on the ground, until it has stood on its wheels again
 * for as long as `settled`. The hop after a ledge is less than that.
 */
const LANDING = { fall: 3, hang: 0.5, settled: 0.3 } as const;
/** Density, in kg/m³. */
const AIR = 1.2;
/** kg m² of one wheel. */
const WHEEL_INERTIA = 1.3;
/** Slower than this, in m/s, the other pedal changes direction instead of braking. */
const TURNABOUT = 1.2;
/** Slower than this with no pedal pressed, the vehicle holds itself still. */
const HOLD = 0.4;
/** Fixed steps of standing still before it goes to sleep. */
const REST_STEPS = 30;
/** Square of the speed, in m/s, or of the turning rate below which it counts as standing still. */
const MOVED = 0.0025;
/** The same for a floor that is moved by hand, such as a gondola. Only rounding stays below this. */
const CREEP = 1e-8;
/** While it is carried along, the share of its distance from its place that it makes up per second. */
const RETURN = 2;
/** Further than this from its place, in metres, it has really slid and stays where it is. */
const SLID = 0.1;
/** How much spinning a driven wheel counts against its sideways grip. */
const POWER_SLIDE = 0.75;
/** Drift angles, in radians, between which the assistance starts to hold a slide back from becoming a spin. */
const CATCH_FROM = 25 * DEGREES;
const CATCH_FULL = 60 * DEGREES;
/** What is left of the radius and grip of a tyre without air, and how much of its load it drags with. */
const FLAT = { radius: 0.8, grip: 0.62, drag: 0.075 } as const;
/** A motorbike is held upright by this much per radian and per rad/s, and lies on the road with this share of its grip. */
const UPRIGHT = { spring: 70, damping: 14 } as const;
const LIES = 0.55;
/** Seconds in which a difference in pose is smoothed away after the switch to following. */
const BLEND = 0.25;

const AXLES = [{ axle: 'front', first: 0 }, { axle: 'rear', first: 2 }] as const;
const GROUPS = collisionGroups('vehicles');
/** The lower box has two shapes: one for what is fixed, and one for everything else. */
const FIXED_GROUPS = ((Layer.vehicles << 16) | Layer.static) >>> 0;
const LOOSE_GROUPS = (GROUPS & ~Layer.static) >>> 0;
const WHEEL_GROUPS = queryGroups('static', 'vehicles');
const { EXCLUDE_SENSORS } = RAPIER.QueryFilterFlags;
const PAVED = new Set<unknown>(['asphalt', 'paving', 'concrete', 'grass']);

class Wheel implements WheelState {
  readonly front: boolean;
  readonly side: -1 | 1;
  grounded = false;
  surface: WheelSurface = 'asphalt';
  readonly contact = new Vector3();
  readonly normal = new Vector3(0, 1, 0);
  slip = 0;
  load = 0;
  steer = 0;
  spin = 0;
  /** The tyre has let go: it is spinning, or locked. */
  loose = false;
  /** What it stands on, if that can move. Null on fixed ground. */
  floor: RigidBody | null = null;
  /** How that moved under the tyre in the last step, in m/s, and how its speed changes in the next, in m/s². */
  readonly carry = new Vector3();
  readonly carryChange = new Vector3();
  /** Length of the suspension, and the angle the wheel has turned through, in the last two steps. */
  length = 0;
  lastLength = 0;
  angle = 0;
  lastAngle = 0;
  lastSteer = 0;

  // Worked out from the handling.
  radius = 0.3;
  x = 0;
  z = 0;
  spring = 0;
  /** Damping on the way up and down, in N per m/s. */
  bump = 0;
  rebound = 0;
  /** Force at rest. */
  restLoad = 1;
  /** Length when fully drooped, and at rest. */
  droop = 0;
  restLength = 0;

  constructor(index: number) {
    this.front = index < 2;
    this.side = index % 2 === 0 ? -1 : 1;
  }

  remember(): void {
    this.lastLength = this.length;
    this.lastAngle = this.angle;
    this.lastSteer = this.steer;
  }

  stepOff(): void {
    this.floor = null;
    this.carry.set(0, 0, 0);
    this.carryChange.set(0, 0, 0);
  }
}

/** Which way a wheel points on the ground, and what the tyre is asked for. */
class Demand {
  readonly forward = new Vector3();
  readonly side = new Vector3();
}

// One vehicle is worked out at a time, so they can share these.
const position = new Vector3();
const rotation = new Quaternion();
const spinning = new Vector3();
const right = new Vector3();
const up = new Vector3();
const forward = new Vector3();
const middle = new Vector3();
const arm = new Vector3();
const push = new Vector3();
const impulse = new Vector3();
const turn = new Vector3();
const cross = new Vector3();
const demand = new Demand();
const pose = new Quaternion();
const floorAt = new Vector3();
const floorNext = new Vector3();
const floorTurn = new Quaternion();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

const isGrounded = (wheel: Wheel): boolean => wheel.grounded;
const isCarried = (wheel: Wheel): boolean => wheel.floor?.isKinematic() === true;
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Roads say what they are made of; see docs/roads.md. */
function groundOf(collider: Collider | null): WheelSurface {
  const body = collider?.parent();
  if (!body) return 'other';
  const surface = (body.userData as { surface?: unknown } | undefined)?.surface;
  if (PAVED.has(surface)) return surface as WheelSurface;
  return body.isFixed() ? 'ground' : 'other';
}

/** Reads how the floor of a wheel moves. Returns whether that is enough to take a vehicle along. */
function readFloor(wheel: Wheel, dt: number): boolean {
  const { floor, carry, carryChange } = wheel;
  if (!floor) return false;
  if (!floor.isValid()) {
    // Whatever it stood on is gone.
    wheel.stepOff();
    return true;
  }
  floor.velocityAtPoint(wheel.contact, carry);
  carryChange.set(0, 0, 0);
  if (!floor.isKinematic()) return carry.lengthSq() > MOVED;
  // It has been told where to be after this step. Without looking ahead, the vehicle would always lag behind a little.
  floor.translation(floorAt);
  floor.rotation(floorTurn);
  floorNext.copy(wheel.contact).sub(floorAt).applyQuaternion(floorTurn.invert());
  floor.nextRotation(floorTurn);
  floor.nextTranslation(floorAt);
  floorNext.applyQuaternion(floorTurn).add(floorAt).sub(wheel.contact).divideScalar(dt);
  carryChange.copy(floorNext).sub(carry).divideScalar(dt);
  return carry.lengthSq() > CREEP || floorNext.lengthSq() > CREEP;
}

/**
 * A car on four springs. Rapier's ray-cast vehicle does the rays; the rest is worked out here. Its
 * own springs throw a car that meets the face of a kerb, and its friction has no slip angle and
 * lets go all at once.
 *
 * Each step: rays and springs, anti-roll bars, engine and brakes, then one force per tyre. All of
 * it reaches the body as a single impulse.
 */
export class RoadVehicle extends InterpolatedTransform implements Vehicle {
  readonly entity: EntityId;
  readonly model: string;
  readonly body: RigidBody;
  readonly velocity = new Vector3();
  /** As Rapier has it, before the correction for gravity. */
  readonly #motion = new Vector3();
  /** The same, measured against what it stands on. */
  readonly #travel = new Vector3();
  /** While it is carried along: by what, its place on that, and the speed that takes it back there. */
  #carrier: RigidBody | null = null;
  readonly #place = new Vector3();
  readonly #return = new Vector3();
  readonly wheels: readonly Wheel[] = [0, 1, 2, 3].map((index) => new Wheel(index));
  readonly engine: Drivetrain;
  readonly lights = { head: false, indicators: 'off', beacons: false, brake: false, reverse: false } as VehicleLights & { brake: boolean; reverse: boolean };
  readonly occupants: (EntityId | null)[];
  locked = false;
  power = 1;
  readonly flat = [false, false, false, false];
  bend = 0;
  wrecked = false;
  speed = 0;
  kinematic = false;
  /** Set for both halves of an articulated lorry. */
  coupling: Coupling | undefined;
  /** Only motorbikes have one. */
  readonly #balance: Balance | undefined;

  #handling: Handling;
  /** The lower box, which gets shorter when the ends are crushed. */
  #lower: Collider | undefined;
  /** The same against what is fixed, with a higher underside. */
  #ledge: Collider | undefined;
  #upper: Collider | undefined;
  readonly #physics: PhysicsWorld;
  readonly #controller: DynamicRayCastVehicleController;
  readonly #controls: DriveControls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  readonly #centre = new Vector3();
  #yawInertia = 1;
  #tiltInertia = 1;
  #rollInertia = 1;
  #still = 0;
  /** Rapier has not moved it yet. */
  #fresh = true;
  #airborne = 0;
  /** Seconds for which its lower underside still meets what is fixed. */
  #landing = 0;
  /** Following: the last place, whether there is one, and what is left of the difference in pose. */
  #followed = false;
  readonly #offset = new Vector3();
  readonly #offsetRotation = new Quaternion();
  #blend = 0;
  readonly #followVelocity = new Vector3();
  readonly #followSpin = new Vector3();

  constructor(physics: PhysicsWorld, entity: EntityId, model: string, handling: Handling, road: Readonly<Vec3>, heading: number) {
    super();
    this.entity = entity;
    this.model = model;
    this.#physics = physics;
    this.#handling = handling;
    this.engine = new Drivetrain(handling);
    this.#balance = handling.bike && new Balance(handling.bike);
    this.occupants = Array.from({ length: handling.seats }, () => null);
    headingRotation(heading, rotation);
    this.body = physics.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(road.x, road.y, road.z)
        .setRotation(rotation)
        // So that nothing goes through a wall at speed.
        .setCcdEnabled(true)
        .setAngularDamping(0.15),
    );
    this.body.userData = { entity };
    this.#addColliders();
    this.#controller = physics.createVehicleController(this.body);
    for (let i = 0; i < 4; i++) this.#controller.addWheel({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, 0.3, 0.3);
    this.retune(handling);
    this.snap(road, rotation);
  }

  get name(): string {
    return this.#handling.name;
  }

  get handling(): Handling {
    return this.#handling;
  }

  get trailer(): Vehicle | undefined {
    return this.coupling?.tractor === this ? this.coupling.trailer : undefined;
  }

  get pulledBy(): Vehicle | undefined {
    return this.coupling?.trailer === this ? this.coupling.tractor : undefined;
  }

  get lean(): number {
    return this.#balance?.lean ?? 0;
  }

  get fallen(): boolean {
    return (this.#balance?.fallen ?? 0) !== 0;
  }

  topple(side: 1 | -1): void {
    if (!this.#balance || this.fallen) return;
    this.#balance.fallen = side;
    // What others bump into lies beside the line of its tyres now.
    const { size } = this.#handling;
    for (const box of [this.#lower, this.#ledge]) {
      box?.setHalfExtents({ x: size.height * 0.36, y: 0.1, z: size.length / 2 - 0.12 });
      box?.setTranslationWrtParent({ x: -side * size.height * 0.45, y: 0.26, z: 0 });
    }
    this.#upper?.setEnabled(false);
    this.body.wakeUp();
  }

  raise(): void {
    if (!this.#balance || !this.fallen) return;
    this.#balance.fallen = 0;
    this.#upper?.setEnabled(true);
    this.#shape();
    this.body.wakeUp();
    this.#still = 0;
  }

  /** It has stood still for long enough to sleep. */
  get resting(): boolean {
    return this.#still > REST_STEPS || this.body.isSleeping();
  }

  get controls(): Readonly<DriveControls> {
    return this.#controls;
  }

  /** Two boxes: the body, with rounded edges that ride up kerbs, and the cabin. Trailers have one more. */
  #addColliders(): void {
    const { size, cabin, shift = 0, skirt } = this.#handling;
    const { loose: clearance, fixed } = this.#undersides();
    const round = 0.08;
    const lower = (base: number): RAPIER.ColliderDesc => {
      const half = (cabin.base - base) / 2;
      return RAPIER.ColliderDesc.roundCuboid(size.width / 2 - round, half - round, size.length / 2 - round, round).setTranslation(0, base + half, shift);
    };
    const shapes = [
      lower(clearance),
      RAPIER.ColliderDesc.roundCuboid(size.width / 2 - 0.12 - round, (size.height - cabin.base) / 2 - round / 2, (cabin.rear - cabin.front) / 2 - round, round)
        .setTranslation(0, (size.height + cabin.base) / 2 - round / 2, (cabin.rear + cabin.front) / 2),
    ];
    if (skirt) {
      shapes.push(RAPIER.ColliderDesc.roundCuboid(size.width / 2 - 0.05 - round, (clearance + 0.1 - skirt.low) / 2 - round, (skirt.rear - skirt.front) / 2 - round, round)
        .setTranslation(0, (clearance + 0.1 + skirt.low) / 2, (skirt.rear + skirt.front) / 2));
    }
    const add = (shape: RAPIER.ColliderDesc, groups: number): Collider =>
      this.#physics.createCollider(shape.setDensity(0).setCollisionGroups(groups).setSolverGroups(groups).setFriction(0.35).setRestitution(0.08), this.body);
    // Both groups. Without the second it would belong to every layer, and people, who leave vehicles out of theirs so
    // as not to be like a wall, would push it away with a force that nothing limits.
    for (const shape of shapes) {
      const collider = add(shape, this.#lower ? GROUPS : LOOSE_GROUPS);
      if (!this.#lower) this.#lower = collider;
      else this.#upper ??= collider;
    }
    this.#ledge = add(lower(fixed), FIXED_GROUPS);
  }

  /** How high the lower box starts, against what is fixed and against everything else. */
  #undersides(): { fixed: number; loose: number } {
    const { clearance, wheelRadius } = this.#handling;
    const loose = Math.max(UNDERSIDE, clearance);
    return { loose, fixed: Math.max(loose, Math.min(LEDGE, wheelRadius + OVER_AXLE)) };
  }

  /** Shortens what others bump into by so many metres at the front and at the rear. */
  crumple(front: number, rear: number): void {
    [this.#crumpled.front, this.#crumpled.rear] = [front, rear];
    if (!this.fallen) this.#shape();
  }

  readonly #crumpled = { front: 0, rear: 0 };

  #shape(): void {
    const { front, rear } = this.#crumpled;
    const { size, cabin, shift = 0 } = this.#handling;
    const { fixed, loose } = this.#undersides();
    const round = 0.08;
    const fit = (box: Collider | undefined, base: number): void => {
      const half = (cabin.base - base) / 2;
      box?.setHalfExtents({ x: size.width / 2 - round, y: half - round, z: (size.length - front - rear) / 2 - round });
      box?.setTranslationWrtParent({ x: 0, y: base + half, z: shift + (front - rear) / 2 });
    };
    fit(this.#lower, loose);
    fit(this.#ledge, fixed);
  }

  /** Lets the air out of tyres, and back in. */
  #inflate(): void {
    const { wheelRadius } = this.#handling;
    for (let i = 0; i < 4; i++) {
      const wheel = this.wheels[i];
      const radius = wheelRadius * (this.flat[i] ? FLAT.radius : 1);
      if (!wheel || wheel.radius === radius) continue;
      wheel.radius = radius;
      this.#controller.setWheelRadius(i, radius);
      this.body.wakeUp();
    }
  }

  /** Applies other handling to a vehicle that exists. Its colliders stay as they are. */
  retune(handling: Handling): void {
    this.#handling = handling;
    this.engine.retune(handling);
    const { mass, size, wheelbase, track, wheelRadius, centreOfMass, suspension, hitch } = handling;
    const pulls = hitch?.trailer !== undefined;
    // The part of a trailer that rests on its coupling is not on its wheels.
    this.#centre.set(0, centreOfMass.height, hitch && !pulls ? (hitch.load * hitch.z) / mass : wheelbase * (0.5 - centreOfMass.frontShare));
    // A box, with the weight a little closer to the middle than spread evenly.
    const box = (a: number, b: number): number => (mass / 12) * (a * a + b * b);
    const [pitch, yaw, roll] = [0.85 * box(size.length, size.height), 0.9 * box(size.length, size.width), box(size.width, size.height)];
    this.#yawInertia = yaw;
    this.#tiltInertia = pitch;
    this.#rollInertia = roll;
    this.body.setAdditionalMassProperties(mass, this.#centre, { x: pitch, y: yaw, z: roll }, { x: 0, y: 0, z: 0, w: 1 }, true);

    const controller = this.#controller;
    this.wheels.forEach((wheel, i) => {
      const axle = wheel.front ? 'front' : 'rear';
      let carried = mass * (wheel.front ? centreOfMass.frontShare : 1 - centreOfMass.frontShare);
      if (hitch) carried += pulls ? hitch.load * (0.5 + (wheel.front ? -hitch.z : hitch.z) / wheelbase) : -hitch.load / 2;
      const share = carried / mass / 2;
      const omega = 2 * Math.PI * suspension.frequency[axle];
      const sag = GRAVITY / (omega * omega);
      wheel.x = (wheel.side * track[axle]) / 2;
      wheel.z = (wheel.front ? -wheelbase : wheelbase) / 2;
      wheel.spring = mass * share * omega * omega;
      wheel.restLoad = mass * share * GRAVITY;
      wheel.restLength = LEG + suspension.travel;
      wheel.droop = wheel.restLength + sag;
      wheel.length = wheel.lastLength = wheel.restLength;
      controller.setWheelChassisConnectionPointCs(i, { x: wheel.x, y: wheelRadius + wheel.restLength, z: wheel.z });
      wheel.radius = wheelRadius;
      controller.setWheelRadius(i, wheelRadius);
      controller.setWheelSuspensionRestLength(i, wheel.droop);
      controller.setWheelMaxSuspensionTravel(i, sag + suspension.travel);
      wheel.bump = 2 * suspension.bump * omega * share * mass;
      wheel.rebound = 2 * suspension.rebound * omega * share * mass;
      // Its own springs and friction are off. It only casts the rays.
      controller.setWheelSuspensionStiffness(i, 0);
      controller.setWheelSuspensionCompression(i, 0);
      controller.setWheelSuspensionRelaxation(i, 0);
      controller.setWheelFrictionSlip(i, 0);
      controller.setWheelSideFrictionStiffness(i, 0);
    });
  }

  setControls({ throttle, brake, steer, handbrake }: Readonly<DriveControls>): void {
    const own = this.#controls;
    own.throttle = clamp(throttle, -1, 1);
    own.brake = clamp(brake, 0, 1);
    own.steer = clamp(steer, -1, 1);
    own.handbrake = handbrake;
  }

  // --- Full physics ------------------------------------------------------------------------------

  /** Before the physics world moves on. `roadGrip` comes from the weather. */
  step(dt: number, roadGrip: number): void {
    this.#inflate();
    if (this.coupling?.tractor === this) this.coupling.pass();
    if (this.kinematic) return;
    if (this.#fresh) {
      // A new body that its springs hold up in its very first step is never moved at all: it hangs there for good,
      // however hard it is pushed. After one step of its own, all is well.
      this.#fresh = false;
      return;
    }
    const { body, wheels } = this;
    const controls = this.#controls;
    let carried = false;
    for (const wheel of wheels) {
      wheel.remember();
      if (readFloor(wheel, dt)) carried = true;
    }
    if (body.isSleeping()) {
      this.lights.brake = controls.brake > 0.05;
      // Only rays touch the floor, so nothing else would wake it when that sets off. And while somebody walks through
      // it, Rapier lets it fall although it sleeps.
      if (controls.throttle === 0 && !carried && !body.isMoving()) return;
      body.wakeUp();
      this.#still = 0;
    }
    const handling = this.#handling;
    body.translation(position);
    body.rotation(rotation);
    body.linvel(this.velocity);
    this.#motion.copy(this.velocity);
    body.angvel(spinning);
    // Rapier adds gravity in parts during its step and impulses at the start. A body at rest is therefore left with
    // a little speed downwards, which would make it creep on slopes.
    const parts = this.#physics.numSolverIterations;
    this.velocity.y += (GRAVITY * dt * (parts - 1)) / (2 * parts);
    right.set(1, 0, 0).applyQuaternion(rotation);
    up.set(0, 1, 0).applyQuaternion(rotation);
    forward.set(0, 0, -1).applyQuaternion(rotation);
    middle.copy(this.#centre).applyQuaternion(rotation).add(position);
    this.#measureTravel();
    const speed = (this.speed = this.#travel.dot(forward));
    const yawRate = spinning.dot(up);

    // Pedals. The one against the direction of travel brakes, and then turns the vehicle round.
    let { throttle, brake } = controls;
    const { fallen } = this;
    if (fallen) [throttle, brake] = [0, 1];
    const reversing = throttle < 0 ? speed < TURNABOUT : throttle === 0 && this.engine.gear < 0 && speed < TURNABOUT;
    if (throttle * speed < 0 && Math.abs(speed) > TURNABOUT) {
      brake = Math.max(brake, Math.abs(throttle));
      throttle = 0;
    }
    throttle = Math.abs(throttle);
    this.lights.brake = brake > 0.05;
    this.lights.reverse = reversing;
    const idle = throttle === 0 && Math.abs(speed) < HOLD;
    this.#keepPlace(idle && carried);
    const moved = carried || this.#travel.lengthSq() > MOVED || spinning.lengthSq() > MOVED;
    this.#still = idle && !moved && this.wheels.every(isGrounded) && this.#balance?.moves !== true ? this.#still + 1 : 0;
    const other = this.coupling?.other(this);
    if (this.#still > REST_STEPS && other?.resting !== false) {
      body.sleep();
      other?.body.sleep();
      return;
    }

    this.#steer(dt, speed, yawRate);
    this.#balance?.step(dt, speed, yawRate, this.occupants[0] != null);

    const controller = this.#controller;
    controller.updateVehicle(dt, EXCLUDE_SENSORS, WHEEL_GROUPS);
    impulse.set(0, 0, 0);
    turn.set(0, 0, 0);
    const total = this.#suspension(dt);

    // Engine, gearbox and brakes.
    const { frontDrive, brakes, wheelRadius } = handling;
    let driven = 0;
    for (const wheel of wheels) driven += (wheel.spin * (wheel.front ? frontDrive : 1 - frontDrive)) / 2;
    let pull = this.engine.step(dt, throttle, reversing, driven, speed / wheelRadius, this.power);
    // Braking lets go of the engine, which would otherwise lock the driven wheels early.
    if (pull * speed < 0) pull *= 1 - brake;
    const engineInertia = this.engine.inertia;
    // Both pedals at a standstill: the rear wheels spin and the front ones hold.
    const burnout = brake > 0.5 && throttle > 0.5 && frontDrive < 0.5 && Math.abs(speed) < 3;

    let grounded = 0;
    for (const wheel of wheels) {
      const share = (wheel.front ? frontDrive : 1 - frontDrive) / 2;
      const inertia = WHEEL_INERTIA + engineInertia * share;
      let stopping = (brake * brakes.torque * (wheel.front ? brakes.frontShare : 1 - brakes.frontShare)) / 2;
      if (burnout && !wheel.front) stopping = 0;
      if (idle) stopping = Math.max(stopping, brakes.torque * 0.2);
      const handbrake = controls.handbrake && !wheel.front;
      if (handbrake) stopping += brakes.handbrake / 2;
      if (wheel.grounded) {
        grounded++;
        this.#tyre(wheel, dt, pull * share, stopping, handbrake, inertia, total, yawRate, fallen ? roadGrip * LIES : roadGrip);
      } else {
        wheel.slip = 0;
        wheel.loose = false;
        wheel.spin += (pull * share * dt) / inertia;
        wheel.spin -= clamp(wheel.spin, (-stopping * dt) / inertia, (stopping * dt) / inertia);
      }
      wheel.angle += wheel.spin * dt;
    }

    if (this.#balance) turn.addScaledVector(forward, (right.y * UPRIGHT.spring - spinning.dot(forward) * UPRIGHT.damping) * this.#rollInertia);
    const drag = 0.5 * AIR * handling.dragArea * this.velocity.length();
    impulse.addScaledVector(this.velocity, -drag);
    this.#airborne = grounded === 0 ? this.#airborne + dt : 0;
    if (this.#airborne > 0.15) this.#tilt();
    this.#brace(dt, grounded);
    if (grounded > 2 && speed > 3 && !controls.handbrake) this.#catch(yawRate, speed);

    body.applyImpulse(impulse.multiplyScalar(dt), true);
    body.applyTorqueImpulse(turn.multiplyScalar(dt), true);
  }

  /** Lowers the underside for a landing, and lifts it again once the wheels carry it. */
  #brace(dt: number, grounded: number): void {
    const before = this.#landing;
    const falls = this.#airborne > 0.15 && this.velocity.y < -LANDING.fall;
    if (falls || this.#airborne > LANDING.hang) this.#landing = LANDING.settled;
    else if (grounded > 2) this.#landing = Math.max(0, before - dt);
    if (before > 0 === this.#landing > 0) return;
    const groups = this.#landing > 0 ? GROUPS : LOOSE_GROUPS;
    this.#lower?.setCollisionGroups(groups);
    this.#lower?.setSolverGroups(groups);
  }

  /** Takes the speed of the floor, averaged over the wheels on the ground, off its own. */
  #measureTravel(): void {
    this.#travel.set(0, 0, 0);
    let grounded = 0;
    for (const wheel of this.wheels) {
      if (!wheel.grounded) continue;
      grounded++;
      this.#travel.sub(wheel.carry);
    }
    if (grounded > 0) this.#travel.divideScalar(grounded);
    this.#travel.add(this.velocity);
  }

  /** Rounding of positions far from the origin would otherwise make it creep, some centimetres in every crossing. */
  #keepPlace(held: boolean): void {
    this.#return.set(0, 0, 0);
    const under = held ? (this.wheels.find(isCarried)?.floor ?? null) : null;
    if (!under) {
      this.#carrier = null;
      return;
    }
    under.translation(floorAt);
    under.rotation(floorTurn);
    if (this.#carrier?.handle === under.handle) {
      this.#return.copy(this.#place).applyQuaternion(floorTurn).add(floorAt).sub(position);
      if (this.#return.lengthSq() < SLID * SLID) {
        this.#return.multiplyScalar(RETURN);
        return;
      }
      this.#return.set(0, 0, 0);
    }
    this.#carrier = under;
    this.#place.copy(position).sub(floorAt).applyQuaternion(floorTurn.invert());
  }

  /** Turns the front wheels towards where the driver wants them, at the speed of real hands. */
  #steer(dt: number, speed: number, yawRate: number): void {
    const { steering, tyres, wheelbase } = this.#handling;
    const lock = steering.lock * DEGREES;
    const fast = Math.max(Math.abs(speed), 1);
    // The angle that follows the tightest bend the tyres can hold, plus the slip that they need for it.
    const tightest = (wheelbase * tyres.grip.front * GRAVITY) / (fast * fast) + tyres.peakSlip * DEGREES * steering.slip;
    let wanted = this.#controls.steer * Math.min(lock, tightest);
    if (speed > 4) {
      // Where the front axle is really going.
      const sideways = this.#travel.dot(right) - yawRate * (wheelbase / 2);
      const drift = Math.atan2(sideways, speed);
      wanted += drift * steering.assist * Math.min(1, (speed - 4) / 6);
    }
    wanted = clamp(wanted + this.bend, -lock, lock);
    const [left] = this.wheels;
    const now = left?.steer ?? 0;
    // Back to the middle goes faster: the tyres help.
    const rate = steering.speed * DEGREES * dt * (wanted * now < 0 || Math.abs(wanted) < Math.abs(now) ? 1.6 : 1);
    const next = now + clamp(wanted - now, -rate, rate);
    for (const wheel of this.wheels) if (wheel.front) wheel.steer = next;
  }

  /** Holds back a slide that is about to become a spin. */
  #catch(yawRate: number, speed: number): void {
    const drift = Math.atan2(this.#travel.dot(right), speed);
    // Turning clockwise, which is a negative rate, while going to the left of where it points.
    if (drift * yawRate <= 0) return;
    const share = clamp((Math.abs(drift) - CATCH_FROM) / (CATCH_FULL - CATCH_FROM), 0, 1);
    turn.addScaledVector(up, -yawRate * share * this.#handling.steering.assist * 6 * this.#yawInertia);
  }

  /** Reads what the rays found, and adds bump stops and anti-roll bars. Returns the load on all wheels. */
  #suspension(dt: number): number {
    const controller = this.#controller;
    const { suspension } = this.#handling;
    this.wheels.forEach((wheel, i) => {
      wheel.grounded = controller.wheelIsInContact(i);
      wheel.length = controller.wheelSuspensionLength(i) ?? wheel.droop;
      wheel.load = 0;
      if (!wheel.grounded) {
        wheel.stepOff();
        return;
      }
      controller.wheelContactPoint(i, wheel.contact);
      controller.wheelContactNormal(i, wheel.normal);
      const ground = controller.wheelGroundObject(i);
      wheel.surface = groundOf(ground);
      const under = ground?.parent() ?? null;
      if (!under || under.isFixed()) {
        if (wheel.floor) wheel.stepOff();
      } else if (wheel.floor?.handle !== under.handle) {
        wheel.floor = under;
        readFloor(wheel, dt);
      }
      if (wheel.normal.dot(up) < FACE) wheel.normal.copy(up);
      this.#spring(wheel);
      const into = wheel.restLength - suspension.travel * STOP_START - wheel.length;
      if (into > 0) {
        const extra = wheel.spring * STOP_STIFFNESS * into;
        wheel.load += extra;
        this.#pushAt(wheel, push.copy(wheel.normal).multiplyScalar(extra), 0);
      }
    });
    let total = 0;
    for (const { axle, first } of AXLES) {
      const [a, b] = [this.wheels[first], this.wheels[first + 1]];
      if (!a || !b) continue;
      // Takes load from the wheel that hangs lower and gives it to the other.
      const moved = clamp(a.spring * suspension.antiRoll[axle] * (b.length - a.length), -a.load, b.load);
      if (moved !== 0) {
        a.load += moved;
        b.load -= moved;
        turn.addScaledVector(cross.crossVectors(arm.copy(right).multiplyScalar(a.x), up), moved);
        turn.addScaledVector(cross.crossVectors(arm.copy(right).multiplyScalar(b.x), up), -moved);
      }
      total += a.load + b.load;
    }
    return total;
  }

  /** The spring and the damper of a wheel on the ground. */
  #spring(wheel: Wheel): void {
    const { normal } = wheel;
    // The leg points down from the body and not along the normal, so it is pushed in further and faster than that.
    const longer = 1 / normal.dot(up);
    arm.copy(wheel.contact).sub(middle);
    const closing = Math.max(-BLOW, cross.crossVectors(spinning, arm).add(this.#motion).dot(normal) * longer);
    wheel.load = Math.max(0, wheel.spring * (wheel.droop - wheel.length) * longer - (closing < 0 ? wheel.bump : wheel.rebound) * closing);
    this.#pushAt(wheel, push.copy(normal).multiplyScalar(wheel.load), 0);
  }

  /** Adds a force where a wheel touches the ground, raised by `lift` metres. */
  #pushAt(wheel: Wheel, force: Vector3, lift: number): void {
    impulse.add(force);
    arm.copy(wheel.contact).sub(middle).addScaledVector(up, lift);
    turn.add(cross.crossVectors(arm, force));
  }

  /** The force of one tyre, and what it does to the wheel's spin. */
  #tyre(wheel: Wheel, dt: number, pull: number, stopping: number, handbrake: boolean, inertia: number, total: number, yawRate: number, roadGrip: number): void {
    const { tyres, wheelRadius, suspension, centreOfMass, mass, brakes } = this.#handling;
    const { normal, radius } = wheel;
    const flat = radius < wheelRadius;
    const { forward: along, side } = demand;
    const [cos, sin] = [Math.cos(wheel.steer), Math.sin(wheel.steer)];
    along.copy(forward).multiplyScalar(cos).addScaledVector(right, sin);
    along.addScaledVector(normal, -along.dot(normal)).normalize();
    side.crossVectors(along, normal);

    // Only the vehicle's travel and yaw. Its rocking on the springs would feed back through the tyres.
    arm.copy(wheel.contact).sub(middle);
    cross.crossVectors(up, arm).multiplyScalar(yawRate).add(this.velocity).sub(wheel.carry).sub(this.#return);
    const vx = cross.dot(along);
    const vy = cross.dot(side);

    const cap = wheel.load * tyres.grip[wheel.front ? 'front' : 'rear'] * surfaceGrip(wheel.surface, roadGrip)
      * loadFactor(wheel.load / wheel.restLoad, tyres.loadSensitivity) * (flat ? FLAT.grip : 1);
    if (cap <= 0) return;

    // The forces that would stop it dead in this step, gravity and a floor that speeds up included. Nothing may push harder, or it would shake.
    const carried = (mass * wheel.load) / Math.max(total, 1);
    const stopX = -carried * ((0.9 * vx) / dt - GRAVITY * along.y - wheel.carryChange.dot(along));
    const stopY = -carried * ((0.6 * vy) / dt - GRAVITY * side.y - wheel.carryChange.dot(side));

    // Along: what the engine and the brakes ask for.
    const rolling = (SURFACES[wheel.surface].drag + (flat ? FLAT.drag : 0)) * wheel.load;
    let resist = stopping / radius + rolling;
    if (brakes.antiLock && !handbrake) resist = Math.min(resist, Math.max(cap * 0.92, rolling));
    let fx = pull / radius;
    fx += clamp(stopX - fx, -resist, resist);
    // Between the best grip and a full slide a wheel can go either way, so it needs a push to let go.
    const free = vx / radius;
    // Sliding friction per m/s of slip, softened below a crawl so that it cannot shake.
    let friction = 0;
    if (wheel.loose) {
      wheel.spin += (pull * dt) / inertia;
      const gap = wheel.spin - free;
      // Real tyres lose nearly all sideways grip when they spin. This keeps some, so that power slides can be held.
      const size = Math.hypot(gap * radius * (pull === 0 || handbrake ? 1 : POWER_SLIDE), vy);
      friction = (cap * (tyres.slide + (1 - tyres.slide) * Math.exp(-size / 2))) / Math.max(size, 0.3);
      // The road pulls the wheel back to rolling, by as much as will be left at the end of the step, and the brakes to a stop.
      const kept = gap / (1 + (friction * radius * radius * dt) / inertia);
      wheel.spin = free + kept;
      wheel.spin -= clamp(wheel.spin, (-stopping * dt) / inertia, (stopping * dt) / inertia);
      if (Math.abs(wheel.spin - free) * radius < 0.5 && Math.abs(fx) < cap * 0.95) wheel.loose = false;
    } else if (Math.abs(fx) > cap * 1.02) {
      wheel.loose = true;
    }

    let fy: number;
    if (wheel.loose) {
      // Friction against the way the rubber moves over the ground.
      const slipX = vx - wheel.spin * radius;
      wheel.slip = Math.hypot(slipX, vy);
      fx = clamp(-slipX * friction, -cap, cap);
      fy = clamp(-vy * friction, -Math.abs(stopY), Math.abs(stopY));
      if (pull === 0) fx = clamp(fx, -Math.abs(stopX), Math.abs(stopX));
    } else {
      wheel.spin = free;
      const angle = Math.atan2(Math.abs(vy), Math.abs(vx));
      const left = Math.sqrt(Math.max(0.05, 1 - (fx / cap) ** 2));
      const most = cap * left * gripCurve(angle / (tyres.peakSlip * DEGREES), tyres.slide);
      // At a crawl the slip angle means nothing, and full grip may hold it on a slope.
      const crawl = clamp(1 - (Math.abs(vx) + Math.abs(vy)) / 1.5, 0, 1);
      const limit = most + (cap * left - most) * crawl;
      fy = clamp(stopY, -limit, limit);
      wheel.slip = Math.abs(vy) * clamp(angle / (tyres.peakSlip * DEGREES) - 0.7, 0, 1);
    }

    push.copy(along).multiplyScalar(fx);
    this.#pushAt(wheel, push, 0);
    push.copy(side).multiplyScalar(fy);
    this.#pushAt(wheel, push, suspension.rollCentre * centreOfMass.height);
  }

  /** In the air the driver can tip the nose and turn a little. */
  #tilt(): void {
    const { airControl } = this.#handling;
    const { throttle, brake, steer } = this.#controls;
    const nose = clamp(throttle - brake, -1, 1);
    // Less and less, so that it never becomes a spin.
    const pitchRate = spinning.dot(right);
    const yawRate = spinning.dot(up);
    turn.addScaledVector(right, (-nose * airControl - pitchRate * 0.5) * this.#tiltInertia);
    turn.addScaledVector(up, (-steer * airControl * 0.6 - yawRate * 0.5) * this.#yawInertia);
  }

  // --- Following -----------------------------------------------------------------------------------

  setKinematic(kinematic: boolean): void {
    if (kinematic === this.kinematic) return;
    this.kinematic = kinematic;
    this.coupling?.other(this).setKinematic(kinematic);
    this.#still = 0;
    this.#carrier = null;
    for (const wheel of this.wheels) wheel.stepOff();
    if (kinematic) {
      this.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      this.#followed = false;
      this.#blend = 0;
      return;
    }
    this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    this.body.setLinvel(this.#followVelocity, true);
    this.body.setAngvel(this.#followSpin, true);
    this.velocity.copy(this.#followVelocity);
    this.engine.match(Math.max(0, this.speed) / this.#handling.wheelRadius);
  }

  follow(road: Readonly<Vec3>, ahead: Readonly<Vec3>): void {
    if (!this.kinematic) return;
    for (const wheel of this.wheels) wheel.remember();
    // A rotation that takes -z to `ahead` without leaning.
    const level = Math.hypot(ahead.x, ahead.z);
    rotation.setFromAxisAngle(Y, Math.atan2(-ahead.x, -ahead.z));
    rotation.multiply(pose.setFromAxisAngle(X, Math.atan2(ahead.y, level)));
    position.copy(road);
    if (!this.#followed) {
      this.#followed = true;
      this.#offset.copy(this.position).sub(position);
      this.#blend = this.#offset.length() < 3 ? 1 : 0;
      // The road's point is already one step further on.
      if (this.#blend > 0) this.#offset.addScaledVector(this.velocity, FIXED_STEP);
      this.#offsetRotation.copy(rotation).invert().multiply(this.rotation);
      if (this.#blend === 0) this.snap(position, rotation);
    }
    if (this.#blend > 0) {
      position.addScaledVector(this.#offset, this.#blend);
      rotation.multiply(pose.identity().slerp(this.#offsetRotation, this.#blend));
      this.#blend *= Math.exp(-FIXED_STEP / BLEND);
      if (this.#blend < 0.005) this.#blend = 0;
    }
    this.body.setNextKinematicTranslation(position);
    this.body.setNextKinematicRotation(rotation);

    // The body's velocity is that of its centre of mass.
    middle.copy(this.#centre).applyQuaternion(rotation).add(position);
    arm.copy(this.#centre).applyQuaternion(this.rotation).add(this.position);
    this.#followVelocity.copy(middle).sub(arm).multiplyScalar(1 / FIXED_STEP);
    pose.copy(this.rotation).invert().premultiply(rotation);
    if (pose.w < 0) pose.set(-pose.x, -pose.y, -pose.z, -pose.w);
    this.#followSpin.set(pose.x, pose.y, pose.z).multiplyScalar(2 / FIXED_STEP);
    this.velocity.copy(this.#followVelocity);
    forward.set(0, 0, -1).applyQuaternion(rotation);
    this.speed = this.velocity.dot(forward);

    const { wheelbase, wheelRadius, steering } = this.#handling;
    const lock = steering.lock * DEGREES;
    const bend = Math.abs(this.speed) > 0.5 ? clamp(Math.atan((-this.#followSpin.y * wheelbase) / this.speed), -lock, lock) : 0;
    for (const wheel of this.wheels) {
      wheel.grounded = true;
      wheel.slip = 0;
      wheel.loose = false;
      wheel.load = wheel.restLoad;
      wheel.length += (wheel.restLength - wheel.length) * 0.1;
      wheel.spin = this.speed / wheelRadius;
      wheel.angle += wheel.spin * FIXED_STEP;
      if (wheel.front) wheel.steer += (bend - wheel.steer) * 0.2;
    }
    this.#balance?.step(FIXED_STEP, this.speed, this.#followSpin.y, this.occupants[0] != null);
    this.lights.brake = this.#controls.brake > 0.05;
    this.lights.reverse = this.speed < -0.2;
    if (this.coupling?.tractor === this) this.coupling.trail(position, rotation);
  }

  place(road: Readonly<Vec3>, heading: number): void {
    this.set(road, headingRotation(heading, rotation));
    if (this.coupling?.tractor === this) this.coupling.align();
  }

  /** The same with any rotation, and without its trailer. */
  set(road: Readonly<Vec3>, turned: Readonly<Quat>): void {
    rotation.copy(turned);
    this.body.setTranslation(road, true);
    this.body.setRotation(rotation, true);
    this.velocity.set(0, 0, 0);
    this.body.setLinvel(this.velocity, true);
    this.body.setAngvel(this.velocity, true);
    this.#followVelocity.set(0, 0, 0);
    this.#followSpin.set(0, 0, 0);
    this.#followed = false;
    this.speed = 0;
    this.#still = 0;
    this.#carrier = null;
    this.engine.match(0);
    for (const wheel of this.wheels) {
      wheel.spin = wheel.steer = wheel.slip = 0;
      wheel.length = wheel.restLength;
      wheel.loose = false;
      wheel.stepOff();
      wheel.remember();
    }
    this.snap(road, rotation);
  }

  // --- After the step, and drawing -------------------------------------------------------------------

  /** After the physics world has moved on. */
  settle(): void {
    const { body } = this;
    if (body.isSleeping()) {
      if (this.speed === 0) return;
      this.speed = 0;
      this.velocity.set(0, 0, 0);
      this.snap(this.position, this.rotation);
      for (const wheel of this.wheels) {
        wheel.spin = wheel.slip = 0;
        wheel.remember();
      }
      return;
    }
    body.translation(position);
    body.rotation(rotation);
    this.record(position, rotation);
  }

  applyBody(object: Object3D, alpha: number): void {
    this.apply(object, alpha);
    this.#balance?.apply(object, alpha);
  }

  applyWheel(index: number, object: Object3D, alpha: number): void {
    const wheel = this.wheels[index];
    if (!wheel) return;
    const length = wheel.lastLength + (wheel.length - wheel.lastLength) * alpha;
    // Both wheels of an axle of a motorbike are the same one.
    object.position.set(this.#balance ? 0 : wheel.x, this.#handling.wheelRadius + wheel.restLength - length, wheel.z);
    object.quaternion.setFromAxisAngle(Y, -(wheel.lastSteer + (wheel.steer - wheel.lastSteer) * alpha));
    object.quaternion.multiply(pose.setFromAxisAngle(X, -(wheel.lastAngle + (wheel.angle - wheel.lastAngle) * alpha)));
  }

  dispose(): void {
    this.#physics.removeVehicleController(this.#controller);
    this.#physics.removeRigidBody(this.body);
  }
}

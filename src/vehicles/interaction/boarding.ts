/**
 * How the player gets into a vehicle, drives it and gets out. One thing happens at a time, and each is a stage.
 *
 *     foot -> walk -> (lift) -> (smash) -> (open -> pull) -> enter -> (slide) -> drive
 *     drive -> stop -> (slide) -> leave -> foot, or drive -> foot at speed
 *
 * `docs/vehicles.md` explains what the player can do.
 */
import { MathUtils, Matrix4, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { type Actor, actors, type LimbTarget } from '../../engine/actors.ts';
import type { DriveControls, Drivable, EntityId, Vec3, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { sounds } from '../../engine/sounds.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { readControls } from '../physics/driver.ts';
import { HANDLING } from '../physics/handling.ts';
import { isModel, LOOKS } from '../visual/catalogue.ts';
import { jointMatrix } from '../visual/joints.ts';
import { visuals } from '../visual/visuals.ts';
import { type Cabin, CABINS, doorOn, hasDoor, seatOn, type Side, SIDES } from './cabins.ts';
import { Doors } from './doors.ts';
import { ExitFinder } from './exits.ts';
import { doorEntering, doorLeaving, ENTER, entering, EXIT, footEntering, footLeaving, leaving, type Stand } from './paths.ts';
import { Posture } from './posture.ts';
import { throwOff } from './thrown.ts';
import { DRAG, Pulled } from './pulled.ts';
import { type Footprint, nextStep, type Point } from './route.ts';

export type Stage = 'foot' | 'walk' | 'lift' | 'smash' | 'open' | 'pull' | 'enter' | 'slide' | 'drive' | 'stop' | 'leave' | 'crawl';

/** Metres from the vehicle's side at which F works. */
const REACH = 5;
/** From the middle of the longest vehicle to its corners. */
const FAR = 9;
/** Nobody gets into something that is faster than this, in m/s. */
const TOO_FAST = 2.5;
/** At this speed the player no longer waits for the vehicle to stop. */
export const BAIL = 6;
/** Seconds after which a walk to a door is given up, and without getting closer. */
const PATIENCE = 14;
const STUCK = 0.75;
/** Metres from the place beside the door at which the clip takes over. */
const ARRIVED = 0.24;
const ENTER_RATE = 1.7;
const EXIT_RATE = 1.75;
const SMASH = { from: 2, hit: 18, to: 27, rate: 1.15, away: 0.78 } as const;
const SLIDE = 0.75;
const CRAWL = 0.7;
const PULL = DRAG + 0.12;
/** Seconds that it takes to pick up a motorbike. */
const LIFT = 0.95;
/** Frames of the roll after a jump out of a moving car. */
const ROLL = { from: 17, to: 80, rate: 1.3 } as const;
/** Metres a second above which that hurts, and health points for each one more. */
const HURTS = 7;
const HURT = 2.4;
/** How fast a difference from the path of a clip fades, per second. */
const FADE = 9;
const SOLID = queryGroups('static', 'vehicles');
const STATIC = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };
const STILL: DriveControls = { throttle: 0, brake: 0, steer: 0, handbrake: false };

/** The part of each clip that is left where there is no door: from the open door to the seat, and from the seat to the ground. */
const DOORLESS = { enter: ENTER.wide, seated: ENTER.pull, exit: EXIT.open + 6 } as const;
const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Radians to the left of north. */
function headingOf({ x, y, z, w }: Readonly<{ x: number; y: number; z: number; w: number }>): number {
  return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
}

interface Hand extends LimbTarget {
  readonly position: Vector3;
}

const local = new Vector3();
const other = new Vector3();
const turn = new Quaternion();
const upright = new Quaternion();
const matrix = new Matrix4();
const step: Point = { x: 0, z: 0 };
const from: Point = { x: 0, z: 0 };
const UP = new Vector3(0, 1, 0);

/** What the camera and others want to know. */
export interface BoardingEvents {
  /** The player begins to get in. */
  boards?(vehicle: Vehicle, size: Footprint, height: number): void;
  /** They are on their feet again. */
  leaves?(actor: Actor): void;
}

export class Boarding {
  readonly events: BoardingEvents = {};
  stage: Stage = 'foot';
  vehicle: Vehicle | undefined;
  readonly doors = new Doors();
  readonly posture = new Posture();
  /** Whether it is dark, so that the lights go on with the engine. */
  dark = false;

  readonly #world: World;
  readonly #exits: ExitFinder;
  readonly #controls: DriveControls = { ...STILL };
  readonly #stolen = new Set<EntityId>();
  readonly #pulled: Pulled[] = [];
  readonly #body = new Object3D();
  readonly #hit = new CastHit();
  readonly #hand: Hand = { position: new Vector3() };
  readonly #path: Stand = { x: 0, y: 0, z: 0, heading: 0 };
  /** Where the player was drawn, in the vehicle's space, and how far that is from the clip's path. */
  readonly #at: Stand = { x: 0, y: 0, z: 0, heading: 0 };
  readonly #off: Stand = { x: 0, y: 0, z: 0, heading: 0 };
  #fresh = true;
  readonly #spot = new Vector3();
  readonly #from = new Vector3();
  readonly #goal: Stand = { x: 0, y: 0, z: 0, heading: 0 };
  #side: Side = 1;
  /** Height of the ground at the door, in the vehicle's space. */
  #ground = 0;
  #time = 0;
  /** Of the clip, in the simulation. */
  #frame = 0;
  #seat: 0 | 1 = 0;
  #sat = false;
  #closed = false;
  #tried = 0;
  #best = Infinity;
  #stuck = 0;
  /** The way the controls pointed when the player pressed F. */
  readonly #push: Point = { x: 0, z: 0 };
  #nearest: Vehicle | undefined;
  #cost = Infinity;
  readonly #consider = (_: Drivable, entity: EntityId): void => {
    const vehicle = vehicles.of(entity);
    const actor = this.#actor;
    if (!vehicle || !actor || vehicle.pulledBy || !isModel(vehicle.model)) return;
    const cost = this.#rate(actor, vehicle);
    if (cost < this.#cost) [this.#cost, this.#nearest] = [cost, vehicle];
  };

  constructor(world: World) {
    this.#world = world;
    this.#exits = new ExitFinder(world.physics);
  }

  get #actor(): Actor | undefined {
    return actors.of(this.#world.player);
  }

  /** Whether this moves someone itself, so that nobody else may put them in their seat. */
  moves(entity: EntityId): boolean {
    if (this.#pulled.some(({ actor }) => actor.entity === entity)) return true;
    return entity === this.#world.player && this.stage !== 'drive' && this.stage !== 'stop' && this.stage !== 'foot';
  }

  /** Someone who is at the wheel, or was a moment ago, from the player's seat. */
  get drives(): boolean {
    return this.#sat;
  }

  // --- Each step --------------------------------------------------------------------------------

  fixedUpdate(dt: number): void {
    this.doors.fixedUpdate(dt);
    for (const each of this.#pulled) each.fixedUpdate(dt);
    if (this.#pulled.some(({ done }) => done)) this.#pulled.splice(0, this.#pulled.length, ...this.#pulled.filter(({ done }) => !done));

    const actor = this.#actor;
    if (!actor) return;
    const { input } = this.#world;
    const { vehicle } = this;
    if (this.stage === 'foot') {
      if (input.pressed('enterVehicle') && actor.ready) this.#begin(actor);
      return;
    }
    if (!vehicle || vehicles.of(vehicle.entity) !== vehicle || !isModel(vehicle.model)) {
      this.#abandon(actor);
      return;
    }
    this.#time += dt;
    const cabin = CABINS[vehicle.model];
    switch (this.stage) {
      case 'walk':
        this.#walk(actor, vehicle, cabin, dt);
        break;
      case 'lift':
        if (this.#time > 0.25) vehicle.raise();
        if (this.#time >= LIFT) this.#open(actor, vehicle);
        break;
      case 'smash':
        this.#smash(actor, vehicle, dt);
        break;
      case 'open':
        this.#frame += dt * 30 * ENTER_RATE;
        this.#swing(vehicle, doorEntering(this.#frame), ENTER.open, dt * 30 * ENTER_RATE);
        if (this.#frame >= ENTER.wide) this.#pull(actor, vehicle, cabin);
        break;
      case 'pull':
        if (this.#time >= PULL) this.#enter(actor, ENTER.wide);
        break;
      case 'enter':
        this.#getIn(actor, vehicle, dt);
        break;
      case 'slide':
        if (this.#time >= SLIDE) this.#slid(actor, vehicle, cabin);
        break;
      case 'drive':
        this.#drive(actor, vehicle, cabin);
        break;
      case 'stop':
        this.#brake(actor, vehicle, cabin);
        break;
      case 'leave':
        this.#getOut(actor, vehicle, dt);
        break;
      case 'crawl':
        if (this.#time >= CRAWL) this.#land(actor, vehicle);
        break;
    }
  }

  /** Once a frame, before the animation. */
  update(dt: number, alpha: number): void {
    for (const each of this.#pulled) each.update(alpha);
    const [actor, vehicle] = [this.#actor, this.vehicle];
    if (!actor || !vehicle || this.stage === 'foot' || this.stage === 'walk' || !isModel(vehicle.model)) return;
    if (this.stage === 'drive' || this.stage === 'stop') return;
    vehicle.applyBody(this.#body, alpha);
    const cabin = CABINS[vehicle.model];
    if (this.stage === 'slide') {
      this.#slide(actor, vehicle, cabin, dt);
      return;
    }
    const share = this.#follow(actor, vehicle, cabin, dt);
    this.#draw(actor, dt, share);
    this.#reach(actor, vehicle, cabin);
  }

  // --- Choosing ---------------------------------------------------------------------------------

  #sizeOf(vehicle: Vehicle): { x: number; z: number; height: number } {
    const size = HANDLING.get(vehicle.model)?.size;
    return { x: (size?.width ?? 1.8) / 2, z: (size?.length ?? 4.5) / 2, height: size?.height ?? 1.5 };
  }

  /** A point of the world as seen from the vehicle. */
  #inside(vehicle: Vehicle, point: Readonly<Vec3>): Vector3 {
    return local.copy(point).sub(vehicle.position).applyQuaternion(turn.copy(vehicle.rotation).invert());
  }

  /** How much the player means this one. Infinity if they cannot get in. */
  #rate(actor: Actor, vehicle: Vehicle): number {
    const { feet } = actor;
    const { position } = vehicle;
    const far = Math.hypot(position.x - feet.x, position.z - feet.z);
    if (vehicle.wrecked || far > REACH + FAR || Math.abs(vehicle.speed) > TOO_FAST) return Infinity;
    if (other.set(0, 1, 0).applyQuaternion(turn.copy(vehicle.rotation)).y < 0.6) return Infinity;
    const at = this.#inside(vehicle, feet);
    const size = this.#sizeOf(vehicle);
    if (at.y < -1.6 || at.y > size.height + 1) return Infinity;
    const distance = Math.hypot(Math.max(0, Math.abs(at.x) - size.x), Math.max(0, Math.abs(at.z) - size.z));
    if (distance > REACH) return Infinity;
    if (!this.#sees(feet, vehicle, size)) return Infinity;
    // What they face counts for more.
    const off = Math.abs(turnBetween(actor.heading, Math.atan2(feet.x - position.x, feet.z - position.z)));
    return distance + off * 1.2;
  }

  /** Whether the middle or an end of it is in view: not through a wall, but past a post. */
  #sees(feet: Readonly<Vec3>, vehicle: Vehicle, size: Footprint): boolean {
    const eyes = { x: feet.x, y: feet.y + 1.4, z: feet.z };
    for (const end of [0, 1, -1]) {
      const way = other.set(0, 1, end * size.z * 0.8).applyQuaternion(turn.copy(vehicle.rotation)).add(vehicle.position).sub(eyes);
      const length = way.length();
      if (length < 0.5 || !castRay(this.#world.physics, eyes, way.divideScalar(length), length, STATIC, this.#hit)) return true;
    }
    return false;
  }

  #begin(actor: Actor): void {
    this.#nearest = undefined;
    this.#cost = Infinity;
    this.#world.each('drivable', this.#consider);
    const vehicle = this.#nearest as Vehicle | undefined;
    if (!vehicle || !isModel(vehicle.model)) return;
    this.vehicle = vehicle;
    this.#tried = 0;
    if (!this.#choose(actor, vehicle, CABINS[vehicle.model])) {
      this.vehicle = undefined;
      return;
    }
    const { input } = this.#world;
    [this.#push.x, this.#push.z] = [input.axis('moveX'), input.axis('moveY')];
    this.#go('walk');
  }

  /** The closest door that can be reached and has room beside it. Those in `#tried` are left out. */
  #choose(actor: Actor, vehicle: Vehicle, cabin: Cabin): boolean {
    let best = Infinity;
    const size = this.#sizeOf(vehicle);
    const at = this.#inside(vehicle, actor.feet);
    [from.x, from.z] = [at.x, at.z];
    for (const side of SIDES) {
      const seat = seatOn(side, cabin.astride);
      if (!cabin.seats[seat]) continue;
      if ((this.#tried & (1 << seatOn(side))) !== 0) continue;
      // Whoever sits at the wheel is pulled out through their own door.
      if (seat === 1 && (vehicle.occupants[0] != null || vehicle.occupants[1] != null)) continue;
      entering(actor, cabin, side, this.#hasDoor(vehicle, side) ? ENTER.from : DOORLESS.enter, 0, this.#path);
      const { x, z } = this.#path;
      if (!this.#exits.check(actor, vehicle, cabin.seats[seat], x, z, other)) continue;
      const ground = this.#inside(vehicle, other).y;
      // To slide over takes as long as a few steps.
      const cost = nextStep(from, { x, z }, size, step) + seat * 1.5;
      if (cost >= best) continue;
      best = cost;
      this.#side = side;
      this.#seat = seat;
      this.#ground = ground;
    }
    if (best === Infinity) return false;
    entering(actor, cabin, this.#side, this.#hasDoor(vehicle) ? ENTER.from : DOORLESS.enter, 0, this.#goal);
    this.#best = Infinity;
    this.#stuck = 0;
    this.#time = 0;
    return true;
  }

  #hasDoor(vehicle: Vehicle, side = this.#side): boolean {
    return isModel(vehicle.model) && hasDoor(vehicle.model, side);
  }

  #go(stage: Stage): void {
    this.stage = stage;
    this.#time = 0;
    this.#fresh = true;
  }

  // --- To the door ------------------------------------------------------------------------------

  #walk(actor: Actor, vehicle: Vehicle, cabin: Cabin, dt: number): void {
    if (this.#wantsOff() || Math.abs(vehicle.speed) > TOO_FAST) {
      this.#cancel(actor);
      return;
    }
    const at = this.#inside(vehicle, actor.feet);
    [from.x, from.z] = [at.x, at.z];
    const height = at.y;
    const left = nextStep(from, this.#goal, this.#sizeOf(vehicle), step);
    if (left < this.#best - 0.12) {
      this.#best = left;
      this.#stuck = 0;
    } else this.#stuck += dt;
    if (left < ARRIVED && actor.ready && Math.abs(height - this.#ground) < 0.6) {
      this.#take(actor, vehicle);
      return;
    }
    if (this.#stuck > STUCK || this.#time > PATIENCE) {
      this.#tried |= 1 << seatOn(this.#side);
      if (this.#time > PATIENCE || !this.#choose(actor, vehicle, cabin)) this.#cancel(actor);
      return;
    }
    local.set(step.x - from.x, 0, step.z - from.z).applyQuaternion(turn.copy(vehicle.rotation)).setY(0);
    const size = Math.max(0.01, local.length());
    local.multiplyScalar(MathUtils.clamp(left / 0.5, 0.35, 1) / size);
    actor.walk(local, left > 1.8);
  }

  /** Whether the player has changed their mind. Keys that were down before do not count. */
  #wantsOff(): boolean {
    const { input } = this.#world;
    if (this.#time > 0.15 && (input.pressed('enterVehicle') || input.pressed('jump'))) return true;
    const [x, z] = [input.axis('moveX'), input.axis('moveY')];
    if (Math.hypot(x, z) < 0.3) {
      this.#push.x = this.#push.z = 0;
      return false;
    }
    return x * this.#push.x + z * this.#push.z < 0.3;
  }

  #cancel(actor: Actor): void {
    actor.walk(undefined);
    this.vehicle = undefined;
    this.#go('foot');
  }

  /** At the door. From here on the player is held. */
  #take(actor: Actor, vehicle: Vehicle): void {
    const at = this.#at;
    const place = this.#inside(vehicle, actor.object.position);
    [at.x, at.y, at.z] = [place.x, place.y, place.z];
    at.heading = turnBetween(headingOf(vehicle.rotation), headingOf(actor.object.quaternion));
    actor.hold();
    this.events.boards?.(vehicle, this.#sizeOf(vehicle), this.#sizeOf(vehicle).height);
    if (!this.#hasDoor(vehicle)) vehicle.locked = false;
    if (vehicle.fallen) {
      this.#go('lift');
      actor.animator.play('pull-out', { rate: 1.6, blend: 0.2 });
      return;
    }
    if (vehicle.locked) {
      this.#go('smash');
      actor.animator.play('punch-right', { from: SMASH.from, to: SMASH.to, rate: SMASH.rate, blend: 0.18 });
      this.#frame = SMASH.from;
    } else this.#open(actor, vehicle);
  }

  #open(actor: Actor, vehicle: Vehicle): void {
    const door = this.#hasDoor(vehicle);
    if (vehicle.occupants[0] == null) {
      this.#enter(actor, door ? ENTER.from : DOORLESS.enter);
      return;
    }
    if (!door && isModel(vehicle.model)) {
      this.#frame = ENTER.wide;
      this.#pull(actor, vehicle, CABINS[vehicle.model]);
      return;
    }
    this.#go('open');
    this.#frame = ENTER.from;
    actor.animator.play('car-enter', { from: ENTER.from, to: ENTER.wide, rate: ENTER_RATE, mirrored: this.#side > 0, blend: 0.2, hold: true });
  }

  #smash(actor: Actor, vehicle: Vehicle, dt: number): void {
    const before = this.#frame;
    this.#frame += dt * 30 * SMASH.rate;
    if (before < SMASH.hit && this.#frame >= SMASH.hit) {
      const look = visuals.of(vehicle);
      if (look) look.smashed[doorOn(this.#side)] = true;
      vehicle.locked = false;
      sounds.play('glass-break', { at: actor.object.position });
      this.#steal(actor, vehicle, vehicle.occupants[0] ?? null);
    }
    if (this.#frame >= SMASH.to) this.#open(actor, vehicle);
  }

  #steal(actor: Actor, vehicle: Vehicle, victim: EntityId | null): void {
    if (this.#stolen.has(vehicle.entity)) return;
    this.#stolen.add(vehicle.entity);
    const { x, y, z } = actor.object.position;
    this.#world.events.emit('crime', { type: 'vehicleTheft', offender: actor.entity, victim, position: { x, y, z } });
  }

  /** Moves the door along with a clip. */
  #swing(vehicle: Vehicle, open: number, opens: number, advanced: number): void {
    if (!this.#hasDoor(vehicle)) return;
    this.doors.set(vehicle, doorOn(this.#side), open);
    if (this.#frame >= opens && this.#frame - advanced < opens) sounds.play('car-door-open', { at: vehicle.position });
  }

  #pull(actor: Actor, vehicle: Vehicle, cabin: Cabin): void {
    const victim = vehicle.occupants[0] ?? null;
    this.#go('pull');
    actor.animator.play('pull-out', { rate: 2.2, blend: 0.18 });
    if (victim === null) return;
    this.#steal(actor, vehicle, victim);
    const driver = actors.of(victim);
    if (driver) {
      driver.hold();
      this.#pulled.push(new Pulled(this.#world.physics, driver, vehicle, cabin, this.#side, this.#sizeOf(vehicle), this.#ground));
    }
    vehicle.occupants[0] = null;
    vehicle.setControls(STILL);
    this.#world.events.emit('vehicleExited', { vehicle: vehicle.entity, occupant: victim, seat: 0 });
  }

  // --- In ---------------------------------------------------------------------------------------

  #enter(actor: Actor, frame: number): void {
    this.#go('enter');
    this.#frame = frame;
    this.#sat = this.#closed = false;
    actor.animator.play('car-enter', { from: frame, to: ENTER.to, rate: ENTER_RATE, mirrored: this.#side > 0, blend: 0.22, hold: true });
  }

  #getIn(actor: Actor, vehicle: Vehicle, dt: number): void {
    const advanced = dt * 30 * ENTER_RATE;
    this.#frame += advanced;
    this.#swing(vehicle, doorEntering(this.#frame), ENTER.open, advanced);
    if (this.#frame >= ENTER.lift) actor.animator.mode = 'seat';
    if (this.#seat === 0 && !this.#sat && this.#frame >= ENTER.reach) this.#start(actor, vehicle);
    this.#latch(vehicle, ENTER.shut);
    if (this.#sat) vehicle.setControls(this.#frame > ENTER.pull ? readControls(this.#world.input, vehicle.speed, this.#controls) : STILL);
    if (this.#frame < (this.#hasDoor(vehicle) ? ENTER.to : DOORLESS.seated)) return;
    this.#settle(actor, this.#seat === 0 ? 'drive' : 'slide');
  }

  /** The door falls into its lock. */
  #latch(vehicle: Vehicle, shut: number): void {
    if (this.#closed || this.#frame < shut || !this.#hasDoor(vehicle)) return;
    this.#closed = true;
    sounds.play('car-door-close', { at: vehicle.position });
  }

  /** In the driver's seat: the engine starts, and others hear of it. */
  #start(actor: Actor, vehicle: Vehicle): void {
    this.#sat = true;
    vehicle.occupants[0] = actor.entity;
    if (this.dark) vehicle.lights.head = true;
    this.#steal(actor, vehicle, null);
    this.#world.events.emit('vehicleEntered', { vehicle: vehicle.entity, occupant: actor.entity, seat: 0 });
  }

  #settle(actor: Actor, stage: Stage): void {
    actor.animator.stop('body');
    actor.animator.ease(0.3);
    this.#go(stage);
  }

  /** From one front seat to the other, over whatever is between them. */
  #slide(actor: Actor, vehicle: Vehicle, cabin: Cabin, dt: number): void {
    const [here, there] = [cabin.seats[this.#seat], cabin.seats[1 - this.#seat]];
    if (!here || !there) return;
    const share = MathUtils.smootherstep(Math.min(1, this.#time / SLIDE), 0, 1);
    local.set((there.x - here.x) * share, Math.sin(share * Math.PI) * 0.1, (there.z - here.z) * share);
    this.posture.sit(actor, vehicle, this.#body, this.#seat, dt, local);
    if (this.#sat ? share < 0.25 : share > 0.7) this.posture.holdWheel(actor.animator, vehicle, this.#body);
  }

  #slid(actor: Actor, vehicle: Vehicle, cabin: Cabin): void {
    if (!this.#sat) {
      this.#seat = 0;
      this.#start(actor, vehicle);
      this.#go('drive');
      return;
    }
    this.#seat = 1;
    this.#leave(actor, vehicle, cabin);
  }

  // --- At the wheel -----------------------------------------------------------------------------

  #drive(actor: Actor, vehicle: Vehicle, cabin: Cabin): void {
    const { input } = this.#world;
    vehicle.setControls(readControls(input, vehicle.speed, this.#controls));
    if (input.pressed('headlights')) vehicle.lights.head = !vehicle.lights.head;
    if (!input.pressed('enterVehicle')) return;
    if (Math.abs(vehicle.speed) < BAIL) this.#go('stop');
    else this.#bail(actor, vehicle, cabin);
  }

  #brake(actor: Actor, vehicle: Vehicle, cabin: Cabin): void {
    this.#controls.throttle = 0;
    this.#controls.brake = 1;
    this.#controls.handbrake = false;
    vehicle.setControls(this.#controls);
    const speed = Math.hypot(vehicle.velocity.x, vehicle.velocity.y, vehicle.velocity.z);
    if (speed > 0.6 && this.#time < 3) return;
    if (speed > BAIL) this.#bail(actor, vehicle, cabin);
    else this.#finish(actor, vehicle, cabin);
  }

  /** The vehicle stands. Looks for the best way out of it. */
  #finish(actor: Actor, vehicle: Vehicle, cabin: Cabin): void {
    const seat = cabin.seats[0];
    if (!seat) return;
    vehicle.setControls(STILL);
    const level = other.set(0, 1, 0).applyQuaternion(turn.copy(vehicle.rotation)).y > 0.8;
    if (level) {
      for (const side of SIDES) {
        if (side < 0 && vehicle.occupants[1] != null) continue;
        if (!this.#findDoor(actor, vehicle, cabin, side)) continue;
        this.#side = side;
        if (side > 0 || cabin.astride) this.#leave(actor, vehicle, cabin);
        else this.#go('slide');
        return;
      }
    }
    const size = this.#sizeOf(vehicle);
    if (!this.#exits.anywhere(actor, vehicle, seat, size, size.height, this.#spot)) {
      // There is no way out here.
      this.#go('drive');
      return;
    }
    this.#go('crawl');
    actor.animator.mode = 'ground';
    actor.animator.hips = undefined;
    this.posture.rest(actor);
    this.#from.copy(actor.object.position);
    this.#rise(actor, vehicle);
  }

  /** Whether the player can stand where the clip ends, or a little to the side of it. Fills in `#spot`. */
  #findDoor(actor: Actor, vehicle: Vehicle, cabin: Cabin, side: Side): boolean {
    const seat = cabin.seats[seatOn(side, cabin.astride)];
    if (!seat) return false;
    // They have to be able to stand up in the open door too.
    leaving(actor, cabin, side, EXIT.free, 0, this.#path);
    const { x, z } = this.#path;
    if (!this.#exits.check(actor, vehicle, seat, x, z, this.#spot)) return false;
    leaving(actor, cabin, side, EXIT.to, 0, this.#path);
    const far = this.#path;
    for (const share of [1, 0.6, 0.3]) {
      if (this.#exits.check(actor, vehicle, seat, MathUtils.lerp(x, far.x, share), MathUtils.lerp(z, far.z, share), this.#spot)) return true;
    }
    return this.#exits.check(actor, vehicle, seat, x, z, this.#spot);
  }

  // --- Out --------------------------------------------------------------------------------------

  /** Opens the door from the seat beside it. */
  #leave(actor: Actor, vehicle: Vehicle, cabin: Cabin): void {
    // Things may have moved since.
    if (!this.#findDoor(actor, vehicle, cabin, this.#side)) {
      this.#go('drive');
      this.#seat = 0;
      return;
    }
    vehicle.setControls(STILL);
    const spot = this.#inside(vehicle, this.#spot);
    this.#ground = spot.y;
    leaving(actor, cabin, this.#side, EXIT.to, spot.y, this.#path);
    [this.#goal.x, this.#goal.z] = [spot.x - this.#path.x, spot.z - this.#path.z];
    this.#seat = seatOn(this.#side, cabin.astride);
    this.#closed = false;
    const at = this.#at;
    const place = this.#inside(vehicle, actor.object.position);
    [at.x, at.y, at.z, at.heading] = [place.x, place.y, place.z, 0];
    this.#go('leave');
    this.#frame = this.#hasDoor(vehicle) ? EXIT.from : DOORLESS.exit;
    this.posture.rest(actor);
    actor.animator.hips = undefined;
    actor.animator.play('car-exit', { from: this.#frame, to: EXIT.to, rate: EXIT_RATE, mirrored: this.#side > 0, blend: 0.25, hold: true });
  }

  #getOut(actor: Actor, vehicle: Vehicle, dt: number): void {
    const advanced = dt * 30 * EXIT_RATE;
    this.#frame += advanced;
    this.#swing(vehicle, doorLeaving(this.#frame), EXIT.open, advanced);
    if (this.#sat && this.#frame >= EXIT.lower) this.#rise(actor, vehicle);
    if (this.#frame >= EXIT.down) actor.animator.mode = 'ground';
    this.#latch(vehicle, EXIT.shut);
    const { input } = this.#world;
    // Without a door nothing keeps them there.
    const door = this.#hasDoor(vehicle);
    const hurry = this.#frame >= EXIT.free && (!door || Math.hypot(input.axis('moveX'), input.axis('moveY')) > 0.3);
    if (!hurry && this.#frame < EXIT.to) return;
    if (hurry) {
      // Off at once, if there is room. The door falls shut by itself.
      const { x, y, z } = actor.object.position;
      if (!actor.fits(other.set(x, y + 0.03, z)) && this.#frame < EXIT.to) return;
      this.#spot.copy(other);
      if (door) this.doors.drop(vehicle, doorOn(this.#side), doorLeaving(this.#frame), 0.25);
    }
    this.#land(actor, vehicle);
  }

  /** Off the seat. */
  #rise(actor: Actor, vehicle: Vehicle): void {
    this.#sat = false;
    if (vehicle.occupants[0] === actor.entity) vehicle.occupants[0] = null;
    this.#world.events.emit('vehicleExited', { vehicle: vehicle.entity, occupant: actor.entity, seat: 0 });
  }

  /** On the ground at `#spot`. */
  #land(actor: Actor, vehicle: Vehicle): void {
    if (!actor.fits(this.#spot)) {
      // Something has come in the way since.
      const size = this.#sizeOf(vehicle);
      const seat = isModel(vehicle.model) ? CABINS[vehicle.model].seats[0] : undefined;
      if (seat && !this.#exits.anywhere(actor, vehicle, seat, size, size.height, other)) other.copy(this.#spot);
      this.#spot.copy(other);
    }
    actor.animator.stop('body');
    actor.release({ feet: this.#spot, heading: headingOf(actor.object.quaternion) });
    this.#done(actor);
  }

  #done(actor: Actor): void {
    this.vehicle = undefined;
    this.#sat = false;
    this.#seat = 0;
    this.#go('foot');
    this.events.leaves?.(actor);
  }

  /** Out of a moving vehicle, which goes on without its driver. */
  #bail(actor: Actor, vehicle: Vehicle, cabin: Cabin): void {
    const size = this.#sizeOf(vehicle);
    const seat = cabin.seats[0];
    if (!seat) return;
    const side = SIDES.find((each) => this.#exits.check(actor, vehicle, seat, each * (size.x + 0.5), seat.z, this.#spot, false));
    if (side === undefined) return;
    this.#side = side;
    const { velocity } = vehicle;
    const speed = Math.hypot(velocity.x, velocity.z);
    this.#controls.throttle = this.#controls.brake = 0;
    this.#controls.handbrake = false;
    vehicle.setControls(this.#controls);
    if (this.#hasDoor(vehicle)) {
      this.doors.drop(vehicle, doorOn(side), 0.85, 1.2);
      sounds.play('car-door-open', { at: vehicle.position });
    }
    this.posture.rest(actor);
    actor.animator.hips = undefined;
    this.#rise(actor, vehicle);

    local.set(side, 0, 0).applyQuaternion(turn.copy(vehicle.rotation)).setY(0).normalize();
    const away = { x: velocity.x * 0.92 + local.x * 2.4, y: 1.4, z: velocity.z * 0.92 + local.z * 2.4 };
    this.#spot.y += 0.12;
    const seconds = (ROLL.to - ROLL.from) / 30 / ROLL.rate;
    actor.animator.mode = 'ground';
    actor.animator.play('car-dive', { from: ROLL.from, to: ROLL.to, rate: ROLL.rate, blend: 0.16 });
    actor.release({ feet: this.#spot, heading: Math.atan2(-away.x, -away.z), velocity: away, stunned: seconds });
    if (speed > HURTS) {
      const { x, y, z } = this.#spot;
      this.#world.get(actor.entity, 'damageable')?.applyDamage({ amount: (speed - HURTS) * HURT, type: 'fall', source: null, point: { x, y, z }, impulse: { x: 0, y: 0, z: 0 } });
    }
    this.#world.camera.shake(Math.min(0.6, speed / 40), 0.35);
    vehicle.topple(side > 0 ? 1 : -1);
    this.#done(actor);
  }

  /** Thrown off a motorbike, or off it before they fell with it. Returns whether they were on it. */
  thrown(vehicle: Vehicle, velocity: Readonly<Vec3>): boolean {
    const actor = this.#actor;
    if (!actor || this.vehicle !== vehicle || !this.#sat) return false;
    vehicle.setControls(STILL);
    this.posture.rest(actor);
    actor.animator.hips = undefined;
    actor.animator.mode = 'ground';
    actor.animator.stop('body');
    this.#rise(actor, vehicle);
    throwOff(actor, velocity);
    this.#world.camera.shake(Math.min(0.7, Math.hypot(velocity.x, velocity.z) / 30), 0.4);
    this.#done(actor);
    return true;
  }

  /** Out at once, whatever they were doing. */
  eject(): void {
    const [actor, vehicle] = [this.#actor, this.vehicle];
    if (!actor || this.stage === 'foot') return;
    vehicle?.setControls(STILL);
    this.#abandon(actor);
  }

  /** The vehicle has gone from under the player, such as when its part of the city is unloaded. */
  #abandon(actor: Actor): void {
    const { vehicle } = this;
    actor.walk(undefined);
    if (this.stage === 'walk' || !vehicle) {
      this.#cancel(actor);
      return;
    }
    if (this.#sat) this.#rise(actor, vehicle);
    const spot = this.#spot.copy(actor.object.position);
    spot.y += 1;
    if (castRay(this.#world.physics, spot, DOWN, 40, SOLID, this.#hit)) spot.copy(this.#hit.point);
    spot.y += 0.03;
    actor.animator.stop('body');
    actor.release({ feet: spot, heading: headingOf(actor.object.quaternion) });
    this.#done(actor);
  }

  // --- Where the player is drawn ------------------------------------------------------------------

  /** Works out the place on the path of the clip, and how much the player leans with the vehicle. */
  #follow(actor: Actor, vehicle: Vehicle, cabin: Cabin, dt: number): number {
    const path = this.#path;
    const { playing } = actor.animator;
    // The clip moves on after this, in the same frame.
    const next = (name: string, rate: number, to: number, fallback: number): number => (playing.clip === name ? Math.min(to, playing.frame + dt * 30 * rate) : fallback);
    if (this.stage === 'enter' || this.stage === 'open') {
      const frame = next('car-enter', ENTER_RATE, this.stage === 'open' ? ENTER.wide : ENTER.to, this.#frame);
      entering(actor, cabin, this.#side, frame, this.#ground, path);
      return MathUtils.smoothstep(frame, ENTER.lift, ENTER.inside);
    }
    if (this.stage === 'leave') {
      const frame = next('car-exit', EXIT_RATE, EXIT.to, this.#frame);
      leaving(actor, cabin, this.#side, frame, this.#ground, path);
      // To the place that was found to be free.
      path.x += this.#shifted(this.#goal.x, frame);
      path.z += this.#shifted(this.#goal.z, frame);
      return 1 - MathUtils.smoothstep(frame, EXIT.lower, EXIT.down);
    }
    if (this.stage === 'lift') {
      entering(actor, cabin, this.#side, DOORLESS.enter, this.#ground, path);
      path.heading = (this.#side * Math.PI) / 2;
      return 0;
    }
    if (this.stage === 'smash') {
      const { window } = cabin.door;
      path.x = this.#side * (window.x + SMASH.away);
      path.z = window.z + 0.05;
      path.y = this.#ground;
      path.heading = (this.#side * Math.PI) / 2;
      return 0;
    }
    if (this.stage === 'pull') {
      // A step back and to the front, with the driver in both hands.
      const share = Math.sin(Math.min(1, this.#time / PULL) * Math.PI);
      entering(actor, cabin, this.#side, ENTER.wide, this.#ground, path);
      path.x += this.#side * share * 0.35;
      path.z -= share * 0.3;
      path.heading += turnBetween(path.heading, this.#side * 2) * Math.min(1, share * 1.6);
      return 0;
    }
    const share = MathUtils.smoothstep(this.#time / CRAWL, 0, 1);
    other.lerpVectors(this.#from, this.#spot, share);
    const at = this.#inside(vehicle, other);
    [path.x, path.y, path.z] = [at.x, at.y + Math.sin(share * Math.PI) * 0.3, at.z];
    return 1 - share;
  }

  /** How much of the way from where the clip of getting out ends to where the player will stand is done. */
  #shifted(way: number, frame = this.#frame): number {
    return way * MathUtils.smoothstep(frame, EXIT.lower, EXIT.push);
  }

  /** Draws the player there. Where one path does not begin at the end of the last, the gap closes by itself. */
  #draw(actor: Actor, dt: number, lean: number): void {
    const [path, at, off] = [this.#path, this.#at, this.#off];
    if (this.#fresh) {
      this.#fresh = false;
      [off.x, off.y, off.z] = [at.x - path.x, at.y - path.y, at.z - path.z];
      off.heading = turnBetween(path.heading, at.heading);
    }
    const left = Math.exp(-dt * FADE);
    off.x *= left;
    off.y *= left;
    off.z *= left;
    off.heading *= left;
    at.x = path.x + off.x;
    at.y = path.y + off.y;
    at.z = path.z + off.z;
    at.heading = path.heading + off.heading;
    Posture.place(actor, this.#body, at);
    if (lean < 1) actor.object.quaternion.slerp(upright.setFromAxisAngle(UP, headingOf(actor.object.quaternion)), 1 - lean);
    // The place may have moved further than people walk.
    actor.animator.velocity.set(0, 0, 0);
  }

  /** The hand that belongs on the door, or in the window. */
  #reach(actor: Actor, vehicle: Vehicle, cabin: Cabin): void {
    const { hands } = actor.animator;
    // The clips use the hand next to the hinge: the right one at the driver's door.
    const near = this.#side > 0 ? 1 : 0;
    hands[0] = hands[1] = undefined;
    const frame = this.#frame;
    const { door } = cabin;
    for (const foot of [0, 1] as const) {
      const ankle = this.posture.ankle(foot);
      const placed =
        this.stage === 'enter' ? footEntering(cabin, this.#side, foot, frame, this.#ground, ankle)
        : this.stage === 'leave' && footLeaving(cabin, this.#side, foot, frame, this.#ground, this.#shifted(this.#goal.x), this.#shifted(this.#goal.z), ankle);
      if (placed) this.posture.step(actor.animator, foot, this.#body);
      else actor.animator.ankles[foot] = undefined;
    }
    if (this.stage === 'smash') {
      if (frame > 13 && frame < 22) hands[1] = this.#hold(vehicle, door.window, 0);
      return;
    }
    const entersOutside = (this.stage === 'enter' || this.stage === 'open') && frame > ENTER.grab && frame < ENTER.wide - 8;
    if (entersOutside) hands[near] = this.#hold(vehicle, door.outside, doorEntering(frame));
    else if (cabin.astride) {
      // Both hands on the bars from the start to the end.
      if (this.stage === 'enter' || (this.stage === 'leave' && frame < EXIT.free - 14)) this.posture.holdWheel(actor.animator, vehicle, this.#body);
    }
    // Left to the clip, the arm would go through the open door.
    else if (this.stage === 'enter' && frame >= ENTER.wide - 8 && frame < ENTER.shut) hands[near] = this.#hold(vehicle, door.inside, doorEntering(frame));
    else if (this.stage === 'enter' && frame >= ENTER.shut && this.#seat === 0) this.posture.holdWheel(actor.animator, vehicle, this.#body);
    else if (this.stage === 'leave' && frame < EXIT.wide - 6) hands[near] = this.#hold(vehicle, door.inside, doorLeaving(frame));
  }

  #hold(vehicle: Vehicle, at: Readonly<Vec3>, open: number): Hand {
    const { position } = this.#hand;
    position.set(at.x * this.#side, at.y, at.z);
    const joint = isModel(vehicle.model) ? LOOKS[vehicle.model].joints[doorOn(this.#side)] : undefined;
    if (joint) position.applyMatrix4(jointMatrix(joint, open, this.#side > 0, matrix));
    position.applyQuaternion(this.#body.quaternion).add(this.#body.position);
    return this.#hand;
  }

  dispose(): void {
    const actor = this.#actor;
    if (actor && this.stage === 'walk') actor.walk(undefined);
  }
}

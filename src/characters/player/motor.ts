/**
 * How the player moves: on foot, through the air, over walls, on ladders and in water. It runs in fixed steps and
 * knows nothing about keys, clips or cameras, so that tests can drive it.
 */
import { MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import type { RigidBody, World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { CharacterBody } from './body.ts';
import { HIGHEST_CLIMB, type Ledge, LedgeFinder } from './ledge.ts';
import { Script, type ScriptKind } from './script.ts';
import { type LadderSpot, Surroundings } from './surroundings.ts';

export type MotorMode = 'ground' | 'air' | 'swim' | 'ladder' | 'script';

/** What the player wants, for one step. */
export interface Intent {
  /** Where to, in the world. The length is how much, from 0 to 1. */
  x: number;
  z: number;
  /** Forwards on the stick, from -1 to 1, whichever way the camera looks. For ladders. */
  ahead: number;
  sprint: boolean;
  /** These two are true for the step in which the key goes down. */
  jump: boolean;
  crouch: boolean;
  /** The jump key is still down. */
  reach: boolean;
  /** See `ActorGuard` in `src/engine/actors.ts`. */
  face?: number | undefined;
  low?: boolean | undefined;
  braced?: boolean | undefined;
}

export interface MotorEvents {
  jumped?(): void;
  /** `speed` is how fast the player hit the ground, in m/s. */
  landed?(speed: number, rolling: boolean): void;
  began?(kind: ScriptKind, script: Script): void;
  ended?(kind: ScriptKind): void;
}

/** Metres. Nothing moves this far in one step, unless it is put somewhere else. */
const LEAP = 2;
/** Metres from the middle of something that moves to where a jump off it has left it behind. */
const OFF = 14;
/** Metres a second. */
export const SPEEDS = { walk: 1.9, run: 4.6, sprint: 6.4, crouch: 1.45, aim: 2.2, swim: 1.2, swimFast: 2, ladder: 1.1, ladderFast: 1.7 } as const;
/** Falls that end faster than this hurt. The animation has the same limit. */
export const HARD_LANDING = 8.5;
/** Water this deep, above the feet, is swum in. Someone who swims stands up when it gets less than the second one. */
const DEEP = 1.25;
const SHALLOW = 1.1;
/** How far the feet of a swimmer are below the surface. */
export const DRAUGHT = 1.45;
/** From the rungs to the climber. */
const FROM_RUNGS = 0.4;
/** Height of the ladder's top above the feet of someone who can go no further up. */
const LADDER_REACH = 1.15;

// More than real gravity, so that jumps feel quick.
const GRAVITY = 12.5;
const JUMP = 4.4;
const TERMINAL = 45;
/** Seconds before full sprint. */
const WIND_UP = 1.1;
/** Seconds for which a press of jump is remembered, and in which one can still jump after stepping off an edge. */
const REMEMBER = 0.13;
const COYOTE = 0.1;
/** Distance down to which the feet follow the ground, such as down stairs. */
const FOLLOW = 0.36;

export const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const towards = (from: number, to: number, most: number): number => from + MathUtils.clamp(to - from, -most, most);

/** Below the bed of the river, in metres. */
const LOWEST = -40;

export class Motor {
  readonly body: CharacterBody;
  readonly around: Surroundings;
  readonly events: MotorEvents = {};
  mode: MotorMode = 'air';
  /** Radians to the left of north. */
  heading = 0;
  /** What the body really did in the last step, in m/s. In water, relative to the water. */
  readonly velocity = new Vector3();
  /** The speed that the controls ask for. */
  wanted = 0;
  crouched = false;
  /** Back against a wall. */
  braced = false;
  /** 0 to 1. */
  sprinting = 0;
  readonly script = new Script();
  ladder: LadderSpot | undefined;
  /** A ladder that goes down from where the player stands. */
  ladderBelow: LadderSpot | undefined;

  readonly #ledges: LedgeFinder;
  /** What the player means to do, before walls have their say. */
  readonly #plan = new Vector3();
  #speed = 0;
  /** Which way the player goes, in radians to the left of north. Only someone who aims does not face that way. */
  #course = 0;
  #sprintTime = 0;
  #jumpWish = 0;
  #sinceGround = 0;
  /** Seconds in which the player cannot steer, after a hard landing. */
  #stunned = 0;
  #rolling = false;
  #ladderPause = 0;
  #takeOff = 0;
  /** Steps in the air without getting anywhere. */
  #wedged = 0;
  #look = 0;
  /** The last place that was certainly good, for when everything else fails. */
  readonly #safe = new Vector3();
  #buried = 0;
  /** How often the player had to be put back. For tests: it should never happen. */
  rescues = 0;
  #safeIn = 0;
  readonly #before = new Vector3();
  /** What the player stands on, or jumped from, if it moves. `#plan` and `#speed` are as seen from there. */
  #carrier: RigidBody | undefined;
  /** Metres that it takes the player along in one step, and its speed. */
  readonly #shift = new Vector3();
  readonly #platform = new Vector3();
  readonly #turn = new Quaternion();
  readonly #next = new Quaternion();
  readonly #direction = new Vector3();
  readonly #to = new Vector3();

  constructor(physics: PhysicsWorld, entity: EntityId) {
    this.body = new CharacterBody(physics, entity);
    this.around = new Surroundings(physics);
    this.#ledges = new LedgeFinder(this.body);
  }

  get stunned(): boolean {
    return this.#stunned > 0;
  }

  get depth(): number {
    return this.around.water - this.body.position.y;
  }

  /** Puts the player somewhere, standing still. */
  place(feet: Readonly<Vec3>, heading = this.heading): void {
    const { body } = this;
    body.position.copy(feet);
    this.#stop();
    this.heading = this.#course = heading;
    this.mode = 'air';
    this.crouched = false;
    if (!body.setLow(false)) body.low = false;
    body.separate();
    this.#takeOff = body.position.y;
    this.#safe.copy(body.position);
    if (body.findGround(0.6) === 'walkable' && body.setHeight(body.groundHeight)) this.mode = 'ground';
    body.commit(true);
  }

  /** Puts the player somewhere with a speed, such as out of a moving car. They cannot steer for `stunned` seconds. */
  launch(feet: Readonly<Vec3>, heading: number, velocity: Readonly<Vec3> | undefined, stunned: number): void {
    this.place(feet, heading);
    this.#stunned = stunned;
    if (!velocity) return;
    this.#plan.copy(velocity);
    this.#speed = Math.max(0, -(velocity.x * Math.sin(heading) + velocity.z * Math.cos(heading)));
    if (velocity.y > 0) this.#lift();
  }

  #stop(): void {
    this.#carrier = undefined;
    this.velocity.set(0, 0, 0);
    this.#plan.set(0, 0, 0);
    this.#speed = this.#stunned = this.#jumpWish = this.#sinceGround = this.#sprintTime = this.sprinting = this.wanted = 0;
    this.ladder = this.ladderBelow = undefined;
    this.braced = false;
  }

  step(dt: number, intent: Readonly<Intent>): void {
    const { body } = this;
    this.#before.copy(body.position);
    this.#jumpWish = intent.jump ? REMEMBER : Math.max(0, this.#jumpWish - dt);
    this.#stunned = Math.max(0, this.#stunned - dt);
    this.#ladderPause = Math.max(0, this.#ladderPause - dt);
    if (this.mode === 'script') this.#follow(dt);
    else {
      this.around.findWater(body.position);
      if (this.mode === 'ladder') this.#climb(dt, intent);
      else {
        body.separate();
        if (this.mode === 'ground') this.#walk(dt, intent);
        else if (this.mode === 'air') this.#fall(dt, intent);
        else this.#swim(dt, intent);
        this.#findLadders(intent);
      }
    }
    this.velocity.subVectors(body.position, this.#before).divideScalar(dt);
    if (this.mode === 'swim') this.velocity.sub(this.#to.set(this.around.flow.x, 0, this.around.flow.z));
    this.#guard(dt);
    this.#ride(dt);
    body.commit();
  }

  // --- On foot --------------------------------------------------------------------------------

  /** Turns, speeds up and slows down. Leaves the speed in `#speed` and the direction in `heading`. */
  #steer(dt: number, intent: Readonly<Intent>): void {
    const push = this.#stunned > 0 ? 0 : Math.min(1, Math.hypot(intent.x, intent.z));
    const { face } = intent;
    const running = intent.sprint && push > 0.3 && !this.crouched && face === undefined;
    this.#sprintTime = running && this.#speed > 1 ? this.#sprintTime + dt : 0;
    const top = this.crouched ? SPEEDS.crouch : face !== undefined ? SPEEDS.aim : running ? MathUtils.lerp(SPEEDS.run, SPEEDS.sprint, MathUtils.clamp((this.#sprintTime - 0.3) / WIND_UP, 0, 1)) : SPEEDS.walk;
    let target = top * push;
    // Uphill, and through water.
    const { normal } = this.body;
    const rise = (normal.x * Math.sin(this.#course) + normal.z * Math.cos(this.#course)) / Math.max(0.3, normal.y);
    if (rise > 0) target *= 1 - Math.min(0.45, rise * 0.5);
    target *= 1 - 0.55 * MathUtils.clamp((this.depth - 0.25) / (DEEP - 0.25), 0, 1);
    this.wanted = target;

    if (face !== undefined) {
      this.heading += MathUtils.clamp(turnBetween(this.heading, face), -14 * dt, 14 * dt);
      if (push > 0.02) {
        const off = turnBetween(this.#course, Math.atan2(-intent.x, -intent.z));
        // Whoever changes sides stops first.
        if (this.#speed < 0.6) this.#course += off;
        else if (Math.abs(off) > 1.9) target = 0;
        else this.#course += MathUtils.clamp(off, -12 * dt, 12 * dt);
      }
    } else if (Math.abs(turnBetween(this.heading, this.#course)) > 1e-3) {
      // No longer aims, and goes on in the direction they face.
      this.#speed *= Math.max(0, Math.cos(turnBetween(this.heading, this.#course)));
      this.#course = this.heading;
    }
    if (face === undefined && push > 0.02) {
      const off = turnBetween(this.heading, Math.atan2(-intent.x, -intent.z));
      const about = Math.abs(off) > 2 && this.#speed > 3;
      // The faster, the wider the turn. To turn back, a runner has to stop first.
      const rate = about ? 2.2 : MathUtils.lerp(13, 4.2, Math.min(1, this.#speed / SPEEDS.sprint));
      this.heading += Math.sign(off) * Math.min(Math.abs(off), rate * dt);
      if (about) target = 0;
      else if (Math.abs(off) > 0.5) target *= Math.max(0.3, Math.cos(off));
    }
    if (this.#stunned > 0 && this.#rolling) target = 3.4;
    const change = this.#speed < target ? (this.#speed < 2 ? 16 : 6.5) : this.#speed > 3 ? 10 : 13;
    this.#speed = towards(this.#speed, target, change * dt);
    if (face === undefined) this.#course = this.heading;
    this.sprinting = MathUtils.clamp((this.#speed - SPEEDS.run) / (SPEEDS.sprint - SPEEDS.run), 0, 1);
  }

  #walk(dt: number, intent: Readonly<Intent>): void {
    const { body } = this;
    this.braced = intent.braced === true;
    if (intent.low !== undefined) this.crouched = intent.low;
    else if (intent.crouch) this.crouched = !this.crouched;
    else if (this.crouched && intent.sprint && Math.hypot(intent.x, intent.z) > 0.3) this.crouched = false;
    if (!body.setLow(this.crouched)) this.crouched = true;
    this.#steer(dt, intent);
    if (this.#jumpWish > 0 && this.#stunned === 0 && this.#leave(intent)) return;

    const plan = this.#plan.set(-Math.sin(this.#course) * this.#speed, 0, -Math.cos(this.#course) * this.#speed);
    const { position } = body;
    const [x, y, z] = [position.x, position.y, position.z];
    body.slide(plan.x * dt, 0, plan.z * dt, true);
    this.#lose((position.x - x) / dt, (position.z - z) / dt);

    let found = body.findGround(FOLLOW);
    if (found === 'walkable' && !body.setHeight(body.groundHeight)) {
      // Too low to go on.
      position.set(x, y, z);
      this.#speed = 0;
      found = body.findGround(FOLLOW);
      if (found === 'walkable') body.setHeight(Math.min(position.y, body.groundHeight));
    }
    if (this.depth > DEEP) {
      this.#enterWater();
      return;
    }
    if (found === 'walkable') {
      this.#sinceGround = 0;
      this.#takeOff = position.y;
      return;
    }
    this.#lift();
  }

  /** Speed that a wall has taken does not come back by itself. */
  #lose(x: number, z: number): void {
    const ahead = -(x * Math.sin(this.#course) + z * Math.cos(this.#course));
    if (ahead < this.#speed - 0.05) this.#speed = Math.max(0, Math.min(this.#speed, ahead + 0.25));
  }

  /**
   * Whatever moves takes the player along. Everything else in a step happens as if it stood still, so that someone
   * can walk about inside a train at full speed. It comes last, because the train itself has not moved yet.
   */
  #ride(dt: number): void {
    const { body, mode } = this;
    if (mode === 'ground') {
      const under = body.ground?.isValid() ? body.ground.parent() : null;
      this.#carrier = under && !under.isFixed() ? under : undefined;
    } else if (mode !== 'air' || this.#carrier?.isValid() === false) this.#carrier = undefined;
    const carrier = this.#carrier;
    if (!carrier) return;
    const [shift, turn] = [this.#shift, this.#turn];
    let turned = 0;
    if (carrier.isKinematic()) {
      const [from, to] = [carrier.translation(), carrier.nextTranslation()];
      turn.copy(carrier.rotation()).invert().premultiply(this.#next.copy(carrier.nextRotation()));
      shift.copy(body.position).sub(from).applyQuaternion(turn).add(to).sub(body.position);
      turned = 2 * Math.atan2(turn.y, turn.w);
    } else {
      const { x, y, z } = carrier.velocityAtPoint(body.position);
      if (Math.hypot(x, y, z) > 0.05) shift.set(x * dt, 0, z * dt);
      else shift.set(0, 0, 0);
    }
    this.#platform.set(shift.x / dt, 0, shift.z / dt);
    if (shift.lengthSq() > LEAP * LEAP) shift.set(0, 0, 0);
    this.heading += turned;
    this.#course += turned;
    if (mode === 'air') this.#plan.applyAxisAngle(this.#to.set(0, 1, 0), turned);
    const free = body.carry(shift, carrier);
    if (mode === 'air' && (!free || body.position.distanceTo(carrier.translation()) > OFF)) this.#part(free);
  }

  /** In the air, far enough from what the player jumped off. They keep its speed, unless something stopped them. */
  #part(free: boolean): void {
    if (free) this.#plan.add(this.#platform);
    this.#carrier = undefined;
  }

  #lift(): void {
    this.braced = false;
    this.mode = 'air';
    this.#wedged = 0;
    this.#sinceGround = 0;
  }

  /** Jumps, or gets over what is ahead. */
  #leave(intent: Readonly<Intent>): boolean {
    this.#jumpWish = 0;
    if (this.#overcome(intent, 0.55 + this.#speed * 0.16, HIGHEST_CLIMB)) return true;
    if (this.crouched) {
      if (!this.body.setLow(false)) return false;
      this.crouched = false;
    }
    this.#plan.set(-Math.sin(this.#course) * this.#speed, JUMP + this.sprinting * 0.35, -Math.cos(this.#course) * this.#speed);
    this.#lift();
    this.#sinceGround = COYOTE;
    this.events.jumped?.();
    this.#glide(1 / 60);
    return true;
  }

  // --- Over things ----------------------------------------------------------------------------

  #overcome(intent: Readonly<Intent>, reach: number, highest: number): boolean {
    if (highest < 0.4) return false;
    const push = Math.hypot(intent.x, intent.z);
    if (push > 0.3) this.#direction.set(intent.x / push, 0, intent.z / push);
    else this.#direction.set(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    const ledge = this.#ledges.find(this.#direction, reach, highest);
    if (!ledge) return false;
    this.#over(ledge);
    return true;
  }

  #over(ledge: Ledge): void {
    const { body, script } = this;
    script.begin(ledge.kind, body.position, ledge.to, ledge.top, this.heading, Math.atan2(-ledge.into.x, -ledge.into.z), ledge.low);
    this.#beginScript();
  }

  #beginScript(): void {
    this.mode = 'script';
    this.braced = false;
    this.crouched = false;
    this.ladderBelow = undefined;
    this.events.began?.(this.script.kind, this.script);
  }

  #follow(dt: number): void {
    const { body, script } = this;
    script.time += dt;
    script.place(body.position);
    this.heading = script.heading;
    if (!script.done) return;
    const { kind } = script;
    body.position.copy(script.to);
    this.crouched = script.low;
    this.#course = this.heading;
    body.low = false;
    if (!body.setLow(this.crouched) || !body.separate()) {
      // Something has moved there in the meantime.
      if (!body.fits(body.position, true)) body.position.copy(script.from);
    }
    if (kind === 'ladderDown') {
      this.mode = 'ladder';
      this.#speed = 0;
    } else {
      this.#speed = kind === 'vault' ? Math.min(3.4, Math.max(1.5, this.#speed)) : 0;
      this.#plan.set(-Math.sin(this.heading) * this.#speed, 0, -Math.cos(this.heading) * this.#speed);
      this.#lift();
      if (body.findGround(0.3) === 'walkable' && body.setHeight(body.groundHeight)) this.mode = 'ground';
      this.#takeOff = body.position.y;
    }
    this.events.ended?.(kind);
  }

  // --- In the air -----------------------------------------------------------------------------

  #fall(dt: number, intent: Readonly<Intent>): void {
    const plan = this.#plan;
    this.#sinceGround += dt;
    if (this.#jumpWish > 0 && this.#sinceGround < COYOTE && plan.y <= 0) {
      this.#speed = Math.hypot(plan.x, plan.z);
      if (this.#leave(intent)) return;
    }
    // Hold jump to catch an edge.
    if (intent.reach && plan.y < 1.5 && plan.y > -HARD_LANDING) {
      const left = this.#takeOff + HIGHEST_CLIMB - this.body.position.y;
      if (this.#overcome(intent, 0.35, Math.min(left, 1.7))) return;
    }
    const push = this.#stunned > 0 ? 0 : Math.min(1, Math.hypot(intent.x, intent.z));
    if (push > 0.05) {
      const top = Math.max(2.4, Math.hypot(plan.x, plan.z));
      plan.x += intent.x * 5 * dt;
      plan.z += intent.z * 5 * dt;
      const speed = Math.hypot(plan.x, plan.z);
      if (speed > top) {
        plan.x *= top / speed;
        plan.z *= top / speed;
      }
      const off = turnBetween(this.heading, Math.atan2(-intent.x, -intent.z));
      this.heading += MathUtils.clamp(off, -3 * dt, 3 * dt);
    }
    plan.y = Math.max(-TERMINAL, plan.y - GRAVITY * dt);
    this.wanted = Math.hypot(plan.x, plan.z);
    this.#glide(dt);
  }

  #glide(dt: number): void {
    const { body } = this;
    const { position } = body;
    const plan = this.#plan;
    const [x, y, z] = [position.x, position.y, position.z];
    const falling = plan.y;
    body.slide(plan.x * dt, plan.y * dt, plan.z * dt, false);
    // Walls and ceilings stop what runs into them.
    plan.x = towards(plan.x, (position.x - x) / dt, 60 * dt);
    plan.z = towards(plan.z, (position.z - z) / dt, 60 * dt);
    if (plan.y > 0 && position.y - y < plan.y * dt * 0.5) plan.y = 0;

    const { water } = this.around;
    if (water > position.y + 0.9 && plan.y <= 0 && !this.#standsAbove(water - SHALLOW)) {
      this.#enterWater();
      return;
    }
    if (plan.y > 0) return;
    const found = body.findGround(0.02);
    if (found === 'none') {
      this.#countWedged(x, y, z, dt, falling);
      return;
    }
    body.setHeight(body.groundHeight);
    if (found === 'walkable') {
      this.#land(-falling);
      return;
    }
    // Too steep: slide down it.
    const { normal } = body;
    const into = plan.dot(normal);
    if (into < 0) plan.addScaledVector(normal, -into);
    this.#countWedged(x, y, z, dt, falling);
  }

  /** Between two steep slopes there is nothing to stand on, but nowhere to fall either. */
  #countWedged(x: number, y: number, z: number, dt: number, falling: number): void {
    const { position } = this.body;
    const moved = Math.hypot(position.x - x, position.y - y, position.z - z);
    this.#wedged = moved < 0.25 * dt ? this.#wedged + 1 : 0;
    if (this.#wedged > 9) this.#land(Math.min(1, -falling));
  }

  #standsAbove(height: number): boolean {
    return this.body.findGround(0.6) === 'walkable' && this.body.groundHeight > height;
  }

  #land(speed: number): void {
    const plan = this.#plan;
    // From something that moves to something that does not.
    if (this.#carrier && this.body.ground?.parent()?.isFixed()) this.#part(true);
    this.mode = 'ground';
    this.#course = this.heading;
    this.#speed = Math.max(0, -(plan.x * Math.sin(this.heading) + plan.z * Math.cos(this.heading)));
    plan.y = 0;
    this.#sinceGround = 0;
    this.#takeOff = this.body.position.y;
    // Shallow water takes some of the blow.
    const hit = speed * (1 - 0.5 * MathUtils.clamp(this.depth / DEEP, 0, 1));
    this.#rolling = false;
    if (hit > HARD_LANDING) {
      this.#rolling = this.#speed > 2;
      this.#stunned = this.#rolling ? 0.75 : 0.85;
      if (!this.#rolling) this.#speed = 0;
    }
    if (hit > 1) this.events.landed?.(hit, this.#rolling);
  }

  // --- In water -------------------------------------------------------------------------------

  #enterWater(): void {
    this.mode = 'swim';
    this.#course = this.heading;
    this.braced = false;
    if (this.crouched) {
      this.crouched = false;
      this.body.low = !this.body.setLow(false);
    }
    this.#speed = Math.min(this.#speed, SPEEDS.swimFast);
    this.#stunned = 0;
  }

  #swim(dt: number, intent: Readonly<Intent>): void {
    const { body, around } = this;
    const { position } = body;
    if (around.water === -Infinity) {
      this.#plan.set(0, 0, 0);
      this.#lift();
      return;
    }
    if (this.#jumpWish > 0) {
      this.#jumpWish = 0;
      if (this.#overcome(intent, 0.7, HIGHEST_CLIMB)) return;
    }
    const push = Math.min(1, Math.hypot(intent.x, intent.z));
    this.wanted = push * (intent.sprint ? SPEEDS.swimFast : SPEEDS.swim);
    if (push > 0.05) {
      const off = turnBetween(this.heading, Math.atan2(-intent.x, -intent.z));
      this.heading += MathUtils.clamp(off, -3.2 * dt, 3.2 * dt);
      if (Math.abs(off) > 0.7) this.wanted *= 0.4;
    }
    this.#course = this.heading;
    this.#speed = towards(this.#speed, this.wanted, 2.6 * dt);
    this.sprinting = 0;
    const plan = this.#plan;
    // Water stops a dive and then lifts.
    plan.y += ((around.water - DRAUGHT - position.y) * 14 - plan.y * 5.5) * dt;
    plan.x = -Math.sin(this.heading) * this.#speed;
    plan.z = -Math.cos(this.heading) * this.#speed;
    const [x, y, z] = [position.x, position.y, position.z];
    body.slide((plan.x + around.flow.x) * dt, plan.y * dt, (plan.z + around.flow.z) * dt, false);
    this.#lose((position.x - x) / dt - around.flow.x, (position.z - z) / dt - around.flow.z);
    if (Math.abs(position.y - y) < Math.abs(plan.y * dt) * 0.3) plan.y *= 0.5;
    const found = body.findGround(0.1);
    if (found === 'none') return;
    if (body.groundHeight > position.y) body.setHeight(body.groundHeight);
    if (found === 'walkable' && around.water - body.groundHeight < SHALLOW) {
      this.mode = 'ground';
      this.#sinceGround = 0;
      this.#takeOff = position.y;
    }
  }

  // --- Ladders --------------------------------------------------------------------------------

  #findLadders(intent: Readonly<Intent>): void {
    if (this.mode === 'script') return;
    const push = Math.hypot(intent.x, intent.z);
    // A quarter of a look in every step is often enough.
    if (this.#look > 0) {
      this.#look--;
      return;
    }
    this.#look = 3;
    this.ladderBelow = undefined;
    if (this.#ladderPause > 0) return;
    const { position } = this.body;
    const ladder = this.around.findLadder(position);
    if (!ladder) return;
    const [dx, dz] = [position.x - ladder.x, position.z - ladder.z];
    const out = dx * ladder.outX + dz * ladder.outZ;
    const along = Math.abs(dx * ladder.outZ - dz * ladder.outX);
    const above = position.y - ladder.top;
    if (above > -0.6) {
      if (out < 0.1 && this.mode === 'ground') this.ladderBelow = ladder;
      return;
    }
    if (above > -LADDER_REACH || out < -0.05 || out > 0.75 || along > 0.5 || push < 0.3) return;
    if (-(intent.x * ladder.outX + intent.z * ladder.outZ) / push < 0.6) return;
    this.#hold(ladder);
  }

  #hold(ladder: LadderSpot): void {
    this.mode = 'ladder';
    this.ladder = ladder;
    this.crouched = false;
    this.#speed = 0;
    this.#plan.set(0, 0, 0);
    this.#jumpWish = 0;
    this.sprinting = 0;
    if (this.body.low) this.body.low = !this.body.setLow(false);
  }

  /** From the top. Returns whether there was a ladder. */
  climbDown(): boolean {
    const ladder = this.ladderBelow;
    if (!ladder || this.mode !== 'ground') return false;
    this.#to.set(ladder.x + ladder.outX * FROM_RUNGS, ladder.top - LADDER_REACH - 0.1, ladder.z + ladder.outZ * FROM_RUNGS);
    this.#hold(ladder);
    this.script.begin('ladderDown', this.body.position, this.#to, ladder.top, this.heading, Math.atan2(ladder.outX, ladder.outZ));
    this.#beginScript();
    return true;
  }

  #climb(dt: number, intent: Readonly<Intent>): void {
    const { body, ladder } = this;
    if (!ladder) {
      this.#lift();
      return;
    }
    const { position } = body;
    const { outX, outZ } = ladder;
    this.heading += MathUtils.clamp(turnBetween(this.heading, Math.atan2(outX, outZ)), -9 * dt, 9 * dt);
    position.x = towards(position.x, ladder.x + outX * FROM_RUNGS, 2.5 * dt);
    position.z = towards(position.z, ladder.z + outZ * FROM_RUNGS, 2.5 * dt);
    const pace = intent.sprint ? SPEEDS.ladderFast : SPEEDS.ladder;
    this.#speed = towards(this.#speed, intent.ahead * pace, 9 * dt);
    this.wanted = Math.abs(intent.ahead) * pace;
    if (this.#jumpWish > 0) {
      this.#let(2.4, 1.2);
      return;
    }
    if (this.#speed < 0) {
      const found = body.findGround(-this.#speed * dt + 0.03);
      if (this.depth > DRAUGHT || position.y < ladder.bottom || found === 'walkable') {
        if (found === 'walkable') body.setHeight(body.groundHeight);
        this.#let(0.3, 0);
        return;
      }
    }
    const highest = ladder.top - LADDER_REACH;
    if (this.#speed > 0 && position.y >= highest - 0.01) {
      this.#speed = 0;
      this.#getOff(ladder);
      return;
    }
    position.y = Math.min(highest, position.y + this.#speed * dt);
  }

  #let(out: number, up: number): void {
    const { ladder } = this;
    this.#plan.set((ladder?.outX ?? 0) * out, up, (ladder?.outZ ?? 0) * out);
    this.ladder = undefined;
    this.#speed = 0;
    this.#jumpWish = 0;
    this.#ladderPause = 0.6;
    this.#takeOff = this.body.position.y;
    this.#lift();
    this.#sinceGround = COYOTE;
  }

  /** Over the top, to the nearest place with room. */
  #getOff(ladder: LadderSpot): void {
    const { body } = this;
    for (const inland of [0.85, 1.1, 0.65, 1.4]) {
      this.#to.set(ladder.x - ladder.outX * inland, ladder.top + 0.05, ladder.z - ladder.outZ * inland);
      if (!body.fits(this.#to, false)) continue;
      this.ladder = undefined;
      this.#ladderPause = 0.6;
      this.script.begin('ladderTop', body.position, this.#to, ladder.top, this.heading, this.heading);
      this.#beginScript();
      return;
    }
  }

  // --- When all else fails --------------------------------------------------------------------

  /** Remembers good places, and goes back to the last one from under the world or inside something. */
  #guard(dt: number): void {
    const { body } = this;
    const { position } = body;
    const lost = !Number.isFinite(position.x + position.y + position.z) || position.y < LOWEST;
    if (lost) {
      this.place(this.#safe);
      this.rescues++;
      return;
    }
    if (this.mode === 'script' || this.mode === 'ladder') return;
    this.#safeIn -= dt;
    if (this.#safeIn > 0) return;
    this.#safeIn = 0.5;
    if (this.mode === 'ground' && body.ground?.parent()?.isFixed() && body.fits(position)) {
      this.#safe.copy(position);
      this.#buried = 0;
    } else if (!body.fits(position) && ++this.#buried > 3) {
      this.place(this.#safe);
      this.rescues++;
      this.#buried = 0;
    }
  }

  dispose(): void {
    this.body.dispose();
  }
}

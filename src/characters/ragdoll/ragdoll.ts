/**
 * One limp body: eleven rigid bodies with joints between them. It starts in the pose and at the speed that the person
 * had, and gives back a pose for every frame. That pose only has turns, so whatever physics does, no limb can stretch.
 */
import RAPIER, { type ImpulseJoint, type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import type { Vec3 } from '../../engine/contracts.ts';
import type { Knock } from '../../engine/ragdolls.ts';
import { collisionGroups, queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { bone, type Pose } from '../animation/pose.ts';
import type { Rig } from '../animation/rig.ts';
import { HINGES, PARTS, type Range } from './anatomy.ts';

/** Faster than this, in m/s and radians a second, is no fall but a mistake of the sums. */
const [FASTEST, FASTEST_TURN] = [32, 22];
/** Slower than this counts as lying still. */
const STILL = 0.22;
/** Seconds in which muscles still hold back. A dead body has none. */
const STIFF = { living: 3.2, dead: 0.7 } as const;
/**
 * Limp people do not sit up or stay arched over their own legs, but joints that have reached their ends can hold them so.
 * Metres that the chest or the pelvis is then above the lowest part, radians that the back is bent of someone face down,
 * how hard they are tipped over in m/s², and for how many seconds at most: on a step or a car they may lie like that.
 */
const PROPPED = { chest: 0.22, pelvis: 0.2, bent: 0.45, tip: 11, most: 1.6 } as const;
/** Metres below the ground at which a body is lifted out again. */
const SUNK = 0.25;
const GROUPS = collisionGroups('ragdolls');
const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };
const [ANG_X, ANG_Y, ANG_Z] = [3, 4, 5];
const [HINGE, BALL] = [[ANG_X], [ANG_X, ANG_Y, ANG_Z]];
const UP = new Vector3(0, 1, 0);
const NUMBERS = 7;
/** How much of their speed people keep when they bounce off something. */
const BOUNCE = 0.12;
/** Slower than this they do not bounce. */
const FAST = 4;

/** Rapier has limits and motors for each axis of a ball joint, but its typed interface shows limits for hinges only. */
interface Raw {
  readonly rawSet: {
    jointSetLimits(handle: number, axis: number, least: number, most: number): void;
    jointConfigureMotorVelocity(handle: number, axis: number, speed: number, factor: number): void;
  };
}
const rawSet = (joint: ImpulseJoint): Raw['rawSet'] => (joint as unknown as Raw).rawSet;
const centre = ([least, most]: Range): number => (least + most) / 2;
const half = ([least, most]: Range): number => (most - least) / 2;

interface Link {
  readonly joint: ImpulseJoint;
  readonly parent: number;
  /** From the parent's joint to this one, at rest. */
  readonly arm: Vector3;
  readonly hinge?: { readonly axis: Vector3; readonly range: Range };
  readonly ball?: { readonly middle: Quaternion; readonly halves: readonly [number, number, number] };
}

const [a, b, c, d] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [p, q, r, s] = [new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion()];
const NONE = new Quaternion();
const hit = new CastHit();
const [SPINE, SPINE1, SPINE2, NECK, HEAD] = [bone('Spine'), bone('Spine1'), bone('Spine2'), bone('Neck'), bone('Head')];
const SHOULDERS = [bone('LeftShoulder'), bone('RightShoulder')] as const;
const DRIVEN = new Set([0, SPINE, SPINE1, SPINE2, NECK, HEAD, ...PARTS.map((part) => part.bone)]);
/** Bones that nothing holds up: hands, fingers, feet and collar bones. They go slack. */
const [CHEST, SKULL] = [1, 2];

export class Ragdoll {
  readonly bodies: readonly RigidBody[];
  /** Seconds since it went limp, and since it last moved. */
  age = 0;
  still = 0;
  /** How often it had to be put right. For tests: it should never happen. */
  rescues = 0;
  readonly #physics: PhysicsWorld;
  readonly #links: Link[] = [];
  readonly #rig: Rig;
  /** Place and turn of each part after the last two steps. */
  #now = new Float32Array(PARTS.length * NUMBERS);
  #before = new Float32Array(PARTS.length * NUMBERS);
  /** How the bones that have no body were turned when it began. */
  readonly #slack: Float32Array;
  /** Of the pelvis, in the frame that is drawn. */
  readonly hips = new Vector3();
  /** Turn of each part in the frame that is drawn. */
  readonly #turns = PARTS.map(() => new Quaternion());
  #stiff = 0;
  /** Metres a second of the whole body now, and the most of a moment ago. */
  readonly #flow = new Vector3();
  readonly #came = new Vector3();
  #thuds = 0;
  /** Seconds that it has been tipped over, and to which of its sides. */
  #tipped = 0;
  #side = 0;

  /** `place` and `turn` are where the person is drawn. `pose` is the last one shown. */
  constructor(physics: PhysicsWorld, rig: Rig, pose: Readonly<Pose>, place: Readonly<Vec3>, turn: Readonly<Quaternion>, velocity: Readonly<Vec3>, userData: unknown) {
    this.#physics = physics;
    this.#rig = rig;
    this.#slack = pose.turns.slice();
    const rest = (joint: number, out: Vector3): Vector3 => out.fromArray(rig.joints, joint * 3);
    const bodies: RigidBody[] = [];
    this.bodies = bodies;
    PARTS.forEach((part) => {
      // As the bone is turned now.
      const turned = new Quaternion().fromArray(rig.turn, part.bone * 4).premultiply(turn);
      const link = part.parent < 0 ? undefined : this.#link(part, rest);
      const above = bodies[part.parent];
      const at = new Vector3();
      if (link && above) {
        p.copy(above.rotation());
        this.#fit(link, p, turned);
        at.copy(link.arm).applyQuaternion(p).add(above.translation());
      } else at.fromArray(rig.at, part.joint * 3).applyQuaternion(turn).add(place);
      const body = physics.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(turned).setLinvel(velocity.x, velocity.y, velocity.z)
          .setLinearDamping(0.05).setAngularDamping(0.6).setCcdEnabled(true).setAdditionalSolverIterations(4),
      );
      body.userData = userData;
      rest(part.joint, a);
      for (const { from, to, beyond = 0, radius, mass } of part.shapes) {
        rest(from, b).sub(a);
        if (typeof to === 'number') rest(to, c).sub(a);
        else c.set(...to).add(b);
        d.subVectors(c, b);
        const length = d.length();
        d.divideScalar(length || 1);
        c.addScaledVector(d, beyond);
        if (beyond < 0) b.addScaledVector(d, -beyond);
        const long = Math.max(0.005, b.distanceTo(c) / 2);
        b.add(c).multiplyScalar(0.5);
        physics.createCollider(
          RAPIER.ColliderDesc.capsule(long, radius).setTranslation(b.x, b.y, b.z).setRotation(q.setFromUnitVectors(UP, d))
            .setMass(mass).setFriction(0.75).setRestitution(0.02).setCollisionGroups(GROUPS),
          body,
        );
      }
      bodies.push(body);
      if (link && above) this.#links.push(this.#join(link, above, body));
    });
    this.record();
    this.#before.set(this.#now);
  }

  #link(part: (typeof PARTS)[number], rest: (joint: number, out: Vector3) => Vector3): Omit<Link, 'joint'> {
    const parent = PARTS[part.parent];
    if (!parent) throw new Error(`${part.name} hangs from nothing`);
    const arm = rest(part.joint, new Vector3()).sub(rest(parent.joint, a));
    if (part.hinge) {
      const lower = part.shapes[0]?.to;
      // Which way the two halves of the limb point at rest, and so how far it is bent.
      const upper = b.copy(arm).normalize();
      const below = rest(typeof lower === 'number' ? lower : part.joint, c).sub(rest(part.joint, a)).normalize();
      const axis = part.hinge === 'knee' ? new Vector3(-1, 0, 0) : new Vector3().crossVectors(upper, below).normalize();
      const bent = Math.atan2(d.crossVectors(upper, below).dot(axis), upper.dot(below));
      const [least, most] = HINGES[part.hinge];
      return { parent: part.parent, arm, hinge: { axis, range: [least - bent, most - bent] } };
    }
    const [x, y, z] = part.bends ?? [[0, 0], [0, 0], [0, 0]];
    const middle = new Quaternion().setFromAxisAngle(a.set(1, 0, 0), centre(x));
    middle.multiply(q.setFromAxisAngle(a.set(0, 1, 0), centre(y))).multiply(q.setFromAxisAngle(a.set(0, 0, 1), centre(z)));
    return { parent: part.parent, arm, ball: { middle, halves: [half(x), half(y), half(z)] } };
  }

  /** Changes a turn to the nearest that the joint allows. Clips bend people further than bones do. */
  #fit({ hinge, ball }: Omit<Link, 'joint'>, above: Readonly<Quaternion>, turned: Quaternion): void {
    r.copy(above).invert().multiply(turned);
    if (hinge) {
      const { axis, range: [least, most] } = hinge;
      const along = r.x * axis.x + r.y * axis.y + r.z * axis.z;
      const angle = 2 * Math.atan2(along, r.w);
      const round = Math.atan2(Math.sin(angle), Math.cos(angle));
      r.setFromAxisAngle(axis, Math.min(most, Math.max(least, round)));
    } else if (ball) {
      r.premultiply(s.copy(ball.middle).invert());
      if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w);
      const [x, y, z] = ball.halves.map((most, i) => {
        const limit = Math.sin(most / 2) * 0.97;
        return Math.min(limit, Math.max(-limit, [r.x, r.y, r.z][i] ?? 0));
      }) as [number, number, number];
      r.set(x, y, z, Math.sqrt(Math.max(0.01, 1 - x * x - y * y - z * z))).normalize().premultiply(ball.middle);
    }
    turned.copy(above).multiply(r);
  }

  #join(link: Omit<Link, 'joint'>, above: RigidBody, below: RigidBody): Link {
    const { hinge, ball, arm } = link;
    const data = hinge ? RAPIER.JointData.revolute(arm, { x: 0, y: 0, z: 0 }, hinge.axis) : RAPIER.JointData.spherical(arm, { x: 0, y: 0, z: 0 });
    const joint = this.#physics.createImpulseJoint(data, above, below, true);
    joint.setContactsEnabled(false);
    if (hinge) rawSet(joint).jointSetLimits(joint.handle, ANG_X, ...hinge.range);
    if (ball) {
      joint.setFrameX1(ball.middle);
      rawSet(joint).jointSetLimits(joint.handle, ANG_X, -ball.halves[0], ball.halves[0]);
      rawSet(joint).jointSetLimits(joint.handle, ANG_Y, -ball.halves[1], ball.halves[1]);
      rawSet(joint).jointSetLimits(joint.handle, ANG_Z, -ball.halves[2], ball.halves[2]);
    }
    return { ...link, joint };
  }

  /** Muscles that slow the joints down. */
  #tense(strength: number): void {
    if (Math.abs(strength - this.#stiff) < 0.05) return;
    this.#stiff = strength;
    for (const { joint, hinge } of this.#links) {
      for (const axis of hinge ? HINGE : BALL) rawSet(joint).jointConfigureMotorVelocity(joint.handle, axis, 0, strength);
    }
  }

  push({ impulse, point, part }: Readonly<Knock>): void {
    if (!impulse) return;
    let best = Infinity;
    let body = this.bodies[CHEST];
    if (point) {
      PARTS.forEach((each, i) => {
        const own = this.bodies[i];
        if (!own || (part && each.hit !== part)) return;
        const { x, y, z } = own.worldCom();
        const far = (x - point.x) ** 2 + (y - point.y) ** 2 + (z - point.z) ** 2;
        if (far < best) [best, body] = [far, own];
      });
    }
    if (!body) return;
    const size = Math.hypot(impulse.x, impulse.y, impulse.z);
    if (size < 1e-6) return;
    // Light parts get only as much as they can take, and the chest gets the rest, as if they were one.
    const own = Math.min(size, body.mass() * 4);
    // At the point only if it is on the body: a wrong one would spin it like a top.
    const near = point && best < 0.09 ? point : body.worldCom();
    body.applyImpulseAtPoint(a.copy(impulse).multiplyScalar(own / size), near, true);
    if (own < size) {
      const share = (size - own) / this.mass;
      for (const each of this.bodies) each.applyImpulse(a.copy(impulse).multiplyScalar((share / size) * each.mass()), true);
    }
  }

  get mass(): number {
    return this.bodies.reduce((sum, each) => sum + each.mass(), 0);
  }

  /** Of the whole body, in m/s, after the latest step. */
  get speed(): number {
    return this.#flow.length();
  }

  get asleep(): boolean {
    return this.bodies.every((body) => body.isSleeping());
  }

  /** Changes what others find out about it from its bodies. */
  tag(userData: unknown): void {
    for (const body of this.bodies) body.userData = userData;
  }

  /** Before each physics step. */
  step(dt: number, living: boolean): void {
    this.age += dt;
    const from = living ? STIFF.living : STIFF.dead;
    // Whoever lies on the ground does not twitch.
    this.#tense(this.#side ? STIFF.dead : this.still > 0.15 ? 6 : from);
    if (this.#side) this.#tip(dt);
    for (const body of this.bodies) {
      const { x, y, z } = body.linvel();
      const speed = Math.hypot(x, y, z);
      if (speed > FASTEST) body.setLinvel({ x: (x / speed) * FASTEST, y: (y / speed) * FASTEST, z: (z / speed) * FASTEST }, false);
      const turn = body.angvel();
      const turning = Math.hypot(turn.x, turn.y, turn.z);
      if (turning > FASTEST_TURN) body.setAngvel({ x: (turn.x / turning) * FASTEST_TURN, y: (turn.y / turning) * FASTEST_TURN, z: (turn.z / turning) * FASTEST_TURN }, false);
    }
  }

  /** Lets someone who is propped up fall on their side. */
  #tip(dt: number): void {
    const [pelvis, chest] = [this.bodies[0], this.bodies[CHEST]];
    if (!pelvis || !chest) return;
    this.#tipped += dt;
    a.set(1, 0, 0).applyQuaternion(p.copy(chest.rotation())).setY(0);
    if (a.lengthSq() < 0.04) return;
    a.normalize();
    for (const body of [pelvis, chest]) body.applyImpulse(b.copy(a).multiplyScalar(body.mass() * PROPPED.tip * dt * this.#side), true);
  }

  /** Which side they are to fall on, or 0 if they lie down already. */
  #lean(pelvis: RigidBody, chest: RigidBody): number {
    if (this.#tipped > PROPPED.most) return 0;
    let low = Infinity;
    for (const body of this.bodies) low = Math.min(low, body.worldCom().y);
    p.copy(chest.rotation());
    // Face down with the back bent, they are on their knees and forehead.
    const [ahead, up] = [a.set(0, 0, -1).applyQuaternion(p), b.set(0, 1, 0).applyQuaternion(p)];
    q.copy(pelvis.rotation());
    const bent = Math.atan2(up.dot(c.set(0, 0, -1).applyQuaternion(q)), up.dot(d.set(0, 1, 0).applyQuaternion(q)));
    const curled = ahead.y < -0.45 && bent > PROPPED.bent;
    if (!curled && chest.worldCom().y - low < PROPPED.chest && pelvis.worldCom().y - low < PROPPED.pelvis) return 0;
    if (this.#side) return this.#side;
    a.set(1, 0, 0).applyQuaternion(p);
    // The way they lean already.
    return a.y > 0 ? -1 : 1;
  }

  /** After each physics step. */
  record(dt = 0): void {
    [this.#now, this.#before] = [this.#before, this.#now];
    this.bodies.forEach((body, i) => {
      const at = body.translation();
      const turn = body.rotation();
      this.#now.set([at.x, at.y, at.z, turn.x, turn.y, turn.z, turn.w], i * NUMBERS);
    });
    const [pelvis, chest] = [this.bodies[0], this.bodies[CHEST]];
    if (!pelvis || !chest) return;
    const [u, v] = [pelvis.linvel(), chest.linvel()];
    this.still = Math.hypot(u.x, u.y, u.z) < STILL && Math.hypot(v.x, v.y, v.z) < STILL ? this.still + dt : 0;
    if (this.still > 0.05 || this.#side) this.#side = this.#lean(pelvis, chest);
    if (this.#side) this.still = 0;
    this.#thud(dt);
    if (Math.round(this.age * 60) % 6 === 0) this.#rescue(pelvis);
  }

  /**
   * People land with a thud. The physics engine makes a spring of a body that comes down fast on straight legs, so this
   * takes away what bounces back too hard.
   */
  #thud(dt: number): void {
    const flow = this.#flow.set(0, 0, 0);
    let mass = 0;
    for (const body of this.bodies) {
      const own = body.mass();
      mass += own;
      flow.addScaledVector(a.copy(body.linvel()), own);
    }
    flow.divideScalar(mass);
    const came = this.#came;
    // Down and along are two things: someone who falls off a moving car goes on along the road.
    const down = came.y < -FAST ? flow.y + came.y * BOUNCE : 0;
    const fast = Math.hypot(came.x, came.z);
    const back = fast > FAST ? -(flow.x * came.x + flow.z * came.z) / fast - fast * BOUNCE : 0;
    // Once this has gone on for a while it is something else that pushes them, such as a car.
    if ((down > 0 || back > 0) && ++this.#thuds <= 6) {
      a.set(0, -Math.max(0, down), 0);
      if (back > 0) a.addScaledVector(b.set(came.x / fast, 0, came.z / fast), back);
      flow.add(a);
      for (const body of this.bodies) body.setLinvel(b.copy(body.linvel()).add(a), true);
      return;
    }
    if (down > 0 || back > 0) came.copy(flow);
    else came.multiplyScalar(Math.exp(-6 * dt));
    if (Math.abs(flow.y) >= Math.abs(came.y)) came.y = flow.y;
    if (Math.hypot(flow.x, flow.z) >= Math.hypot(came.x, came.z)) [came.x, came.z] = [flow.x, flow.z];
    this.#thuds = 0;
  }

  /** Lifts a body out of the ground, should it ever get in. */
  #rescue(pelvis: RigidBody): void {
    const { x, y, z } = pelvis.translation();
    if (!castRay(this.#physics, a.set(x, y + 2.2, z), DOWN, 2.2 - SUNK, GROUND, hit) || hit.normal.y < 0.5 || hit.distance < 0.05) return;
    // Below a floor, or below a bridge or roof? In the ground there is nothing further down.
    if (castRay(this.#physics, a.set(x, y, z), DOWN, 200, GROUND, hit)) return;
    castRay(this.#physics, a.set(x, y + 2.2, z), DOWN, 2.2, GROUND, hit);
    this.rescues++;
    const lift = hit.point.y - y + 0.3;
    for (const body of this.bodies) {
      const at = body.translation();
      body.setTranslation({ x: at.x, y: at.y + lift, z: at.z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  /** Works out where everything is in this frame. */
  frame(alpha: number): void {
    const [now, before] = [this.#now, this.#before];
    this.hips.fromArray(before, 0).lerp(a.fromArray(now, 0), alpha);
    this.#turns.forEach((turn, i) => {
      turn.fromArray(before, i * NUMBERS + 3).slerp(p.fromArray(now, i * NUMBERS + 3), alpha);
    });
  }

  /** The turn of a part in this frame, in the world. */
  turnOf(part: 'pelvis' | 'chest'): Readonly<Quaternion> {
    return this.#turns[part === 'pelvis' ? 0 : CHEST] ?? NONE;
  }

  /** Writes the pose of this frame for someone who is drawn there. */
  write(pose: Pose, place: Readonly<Vec3>, turn: Readonly<Quaternion>): void {
    const { turns } = pose;
    const [pelvis, chest, head] = [this.#turns[0] ?? NONE, this.#turns[CHEST] ?? NONE, this.#turns[SKULL] ?? NONE];
    q.copy(turn).invert();
    this.#rig.placeHips(pose, a.copy(this.hips).sub(place).applyQuaternion(q));
    p.copy(q).multiply(pelvis).toArray(turns, 0);
    // The back bends evenly.
    r.identity().slerp(p.copy(pelvis).invert().multiply(chest), 1 / 3);
    for (const each of [SPINE, SPINE1, SPINE2]) r.toArray(turns, each * 4);
    r.identity().slerp(p.copy(chest).invert().multiply(head), 0.5);
    for (const each of [NECK, HEAD]) r.toArray(turns, each * 4);
    const left = Math.exp(-this.age * 5);
    for (let i = 0; i < turns.length / 4; i++) {
      if (DRIVEN.has(i)) continue;
      r.identity().slerp(p.fromArray(this.#slack, i * 4), left).toArray(turns, i * 4);
    }
    PARTS.forEach(({ bone: index, parent, hit: kind }, i) => {
      if (i <= SKULL) return;
      p.copy(this.#turns[parent] ?? NONE);
      // The collar bone is between the chest and the arm.
      const collar = parent === CHEST && kind === 'arm' ? SHOULDERS[i === 3 ? 0 : 1] : undefined;
      if (collar !== undefined) p.multiply(r.fromArray(turns, collar * 4));
      p.invert().multiply(this.#turns[i] ?? NONE).toArray(turns, index * 4);
    });
  }

  /** How far apart the two sides of the worst joint are, in metres. */
  get gap(): number {
    let worst = 0;
    this.#links.forEach(({ parent, arm }, i) => {
      const [above, below] = [this.bodies[parent], this.bodies[i + 1]];
      if (!above || !below) return;
      a.copy(arm).applyQuaternion(p.copy(above.rotation())).add(above.translation());
      worst = Math.max(worst, a.distanceTo(b.copy(below.translation())));
    });
    return worst;
  }

  dispose(): void {
    // The joints go with them.
    for (const body of this.bodies) this.#physics.removeRigidBody(body);
  }
}

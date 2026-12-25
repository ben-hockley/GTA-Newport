/** Someone who has been knocked over: limp, then on their feet again, unless they are dead. */
import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import type { Actor, ActorClip, ClipRoot, Landing } from '../../engine/actors.ts';
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { type Knock, ragdolls } from '../../engine/ragdolls.ts';
import type { CharacterAnimator } from '../animation/animator.ts';
import { animators } from '../animation/crowd.ts';
import { Ragdoll } from './ragdoll.ts';

/** Seconds on the ground before someone gets up, and in which the drawn person turns to where the clip begins. */
const LIES = 0.45;
const TURNS = 0.25;
/** Nobody lies still for ever on a slope, or under a car. */
const PATIENCE = 7;
/** Seconds in the river before the player swims. */
const SOAKED = 0.9;
/** Losing less speed than this at once hurts nobody. */
const HARD = 4;
/** What friction takes in a second, and some more. */
const SLIDE = 30;
/** Metres of water that someone may lie under, and that nobody drowns in. */
const [DEEP, SHALLOW] = [12, 0.5];
/** Which way the head is when the clips begin, and how they are played. */
const UPS = {
  back: { clip: 'get-up-back', head: 1, rate: 1.15, blend: 0.55 },
  front: { clip: 'get-up-front', head: -1, rate: 2.3, blend: 0.55 },
} as const;
const GROUND = queryGroups('static', 'vehicles');
const STATIC = queryGroups('static');
const WATER = queryGroups('water');
const DOWN = { x: 0, y: -1, z: 0 };
const UP = new Vector3(0, 1, 0);
const STILL = new Vector3();

const [from, way, spot, head] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const hit = new CastHit();
const root: ClipRoot = { x: 0, z: 0, turn: 0 };

export type FallStage = 'limp' | 'turns' | 'rises' | 'lies' | 'done';

export class Faller {
  readonly entity: EntityId;
  readonly actor: Actor;
  readonly animator: CharacterAnimator;
  stage: FallStage = 'limp';
  dead: boolean;
  /** In the river. */
  wet = false;
  doll: Ragdoll | undefined;
  readonly #physics: PhysicsWorld;
  readonly #swims: boolean;
  /** From the hips to where the person is drawn. */
  readonly #below = new Vector3();
  readonly #start = new Vector3();
  readonly #startTurn = new Quaternion();
  readonly #feet = new Vector3();
  readonly #turn = new Quaternion();
  #heading = 0;
  #up: (typeof UPS)[keyof typeof UPS] = UPS.back;
  #clip: ActorClip | undefined;
  #time = 0;
  #soaked = 0;
  #sleeps = false;
  /** How fast the body went a moment ago. */
  #fast = 0;
  /** How much of it is gone. */
  #lost = 0;

  /** `swims`: gets out of the river by themselves. */
  constructor(physics: PhysicsWorld, actor: Actor, animator: CharacterAnimator, knock: Readonly<Knock>, swims: boolean) {
    this.#physics = physics;
    this.entity = actor.entity;
    this.actor = actor;
    this.animator = animator;
    this.dead = knock.stays ?? false;
    this.#swims = swims;
    this.#limp(knock);
  }

  /** Goes limp as they stand, or as far as they have got up. */
  #limp(knock: Readonly<Knock>): void {
    const { actor, animator } = this;
    const { object } = actor;
    from.copy(knock.velocity ?? animator.velocity);
    if (!(actor.held ?? false)) actor.hold();
    this.stage = 'limp';
    this.doll = new Ragdoll(this.#physics, animator.rig, animator.pose, object.position, object.quaternion, from, this.#tag());
    this.doll.push(knock);
    this.doll.frame(1);
    this.#below.subVectors(object.position, this.doll.hips);
    animator.stop();
    animator.velocity.set(0, 0, 0);
    animator.override = (pose) => { this.doll?.write(pose, object.position, object.quaternion); };
    animator.limp = true;
    animator.ease(0.18);
  }

  /** Bullets push a dead body by themselves, and ask the health of someone alive. */
  #tag(): unknown {
    return this.dead ? { limp: true } : { limp: true, entity: this.entity };
  }

  /** Hit again. */
  knock(knock: Readonly<Knock>): void {
    if (knock.stays && !this.dead) {
      this.dead = true;
      this.doll?.tag(this.#tag());
    }
    if (this.stage === 'rises') this.#limp(knock);
    else if (this.doll) {
      this.stage = 'limp';
      this.doll.push(knock);
      // Someone may be hit by a car while they are on the ground.
      this.doll.still = 0;
    }
  }

  /** Before each physics step. */
  step(dt: number): void {
    const { doll } = this;
    this.#time += dt;
    if (!doll) return;
    if (doll.asleep) {
      // Nothing changes until something wakes it, so nothing has to be worked out.
      if (this.dead && !this.#sleeps) {
        this.#sleeps = true;
        animators.remove(this.animator);
      }
      return;
    }
    if (this.#sleeps) {
      this.#sleeps = false;
      animators.add(this.animator, true);
    }
    doll.step(dt, !this.dead);
  }

  /** After each physics step. */
  settle(dt: number): void {
    const { doll } = this;
    if (!doll || doll.asleep) return;
    doll.record(dt);
    if (this.dead) return;
    this.#feel(doll, dt);
    this.#soak(doll, dt);
    if (this.stage !== 'limp') return;
    if (this.wet) {
      if (this.#swims && this.#soaked > SOAKED) this.#swim(doll);
      return;
    }
    if ((doll.still > LIES && doll.age > 0.7) || doll.age > PATIENCE) this.#prepare(doll);
  }

  /** Tells how hard the body has hit something: how much speed it lost, faster than any slide would take it. */
  #feel(doll: Ragdoll, dt: number): void {
    const { speed } = doll;
    this.#fast = Math.max(speed, this.#fast - SLIDE * dt);
    const lost = this.#fast - speed;
    if (lost > this.#lost) this.#lost = lost;
    else if (this.#lost > HARD) {
      ragdolls.onLand(this.entity, this.#lost, doll.bodies[0]?.translation() ?? this.actor.feet);
      this.#fast = speed;
      this.#lost = 0;
    } else this.#lost = lost;
  }

  #soak(doll: Ragdoll, dt: number): void {
    const at = doll.bodies[0]?.translation();
    if (!at) return;
    // The way down from high above meets the surface first. In shallow water they get up.
    from.set(at.x, at.y + DEEP, at.z);
    this.wet = castRay(this.#physics, from, DOWN, DEEP - SHALLOW, WATER, hit);
    this.#soaked = this.wet ? this.#soaked + dt : 0;
  }

  #swim(doll: Ragdoll): void {
    const at = doll.bodies[0]?.translation();
    if (!at) return;
    this.release({ feet: spot.set(at.x, at.y - 1, at.z), heading: this.#heading });
  }

  /** Gets up now if there is any room, whether or not they lie still. */
  hurry(): void {
    if (this.stage === 'limp' && this.doll && !this.dead) this.#prepare(this.doll);
  }

  /** Finds out how they lie, and where their feet will be. */
  #prepare(doll: Ragdoll): void {
    doll.frame(1);
    const face = way.set(0, 0, -1).applyQuaternion(doll.turnOf('chest')).y;
    this.#up = face > 0 ? UPS.back : UPS.front;
    // From the hips to the head, along the ground.
    head.set(0, 1, 0).applyQuaternion(doll.turnOf('pelvis')).add(way.set(0, 1, 0).applyQuaternion(doll.turnOf('chest'))).setY(0);
    if (head.lengthSq() < 0.01) head.set(0, 0, 1).applyQuaternion(this.actor.object.quaternion);
    this.#heading = Math.atan2(head.x * this.#up.head, head.z * this.#up.head);
    this.#turn.setFromAxisAngle(UP, this.#heading);
    this.#clip = this.actor.clip(this.#up.clip as 'get-up-back');
    this.#clip.hips(0, way).setY(0).applyQuaternion(this.#turn);
    if (!this.#findRoom(from.copy(doll.hips).sub(way), doll.hips)) {
      // Under a car, perhaps. It may drive off.
      if (doll.age < PATIENCE * 2) {
        doll.still = 0;
        return;
      }
      this.#feet.copy(from);
    }
    this.stage = 'turns';
    this.#time = 0;
    this.#start.copy(this.actor.object.position);
    this.#startTurn.copy(this.actor.object.quaternion);
  }

  /** The closest place to stand up. */
  #findRoom(wish: Readonly<Vec3>, hips: Readonly<Vec3>): boolean {
    for (const far of [0, 0.35, 0.7, 1.2, 1.8]) {
      for (let i = 0; i < (far === 0 ? 1 : 8); i++) {
        const angle = (i * Math.PI) / 4;
        spot.set(wish.x + Math.sin(angle) * far, hips.y + 0.6, wish.z + Math.cos(angle) * far);
        // Not through a wall.
        way.subVectors(spot, head.set(hips.x, hips.y + 0.25, hips.z));
        const length = way.length();
        if (castRay(this.#physics, head, way.divideScalar(length), length, STATIC, hit)) continue;
        if (!castRay(this.#physics, spot, DOWN, 2.4, GROUND, hit) || hit.normal.y < 0.6) continue;
        spot.y = hit.point.y + 0.03;
        if (!this.actor.fits(spot)) continue;
        this.#feet.copy(spot).y -= 0.03;
        return true;
      }
    }
    return false;
  }

  /** Once a frame, before the animation. */
  update(dt: number, alpha: number): void {
    const { animator, doll } = this;
    const { object } = this.actor;
    if (doll && this.stage !== 'rises') {
      if (this.#sleeps) return;
      doll.frame(alpha);
      if (this.stage === 'limp') {
        object.position.copy(doll.hips).add(this.#below);
        return;
      }
      // The body stays where it is, while the person whom it belongs to is put where the clip begins.
      const share = MathUtils.smoothstep(this.#time, 0, TURNS);
      object.position.lerpVectors(this.#start, this.#feet, share);
      object.quaternion.slerpQuaternions(this.#startTurn, this.#turn, share);
      if (this.#time > TURNS + 0.05) this.#rise();
      return;
    }
    if (this.stage !== 'rises' || !this.#clip) return;
    const { clip } = this.#up;
    // The clip moves on after this, in the same frame.
    const frame = animator.isPlaying(clip) ? Math.min(this.#clip.last, animator.playing.frame + dt * this.#clip.rate * this.#up.rate) : this.#clip.last;
    this.#clip.root(frame, root);
    way.set(root.x, 0, root.z).applyQuaternion(this.#turn);
    spot.copy(this.#feet).add(way);
    if (this.#free(way)) object.position.copy(spot);
    from.copy(object.position).y += 0.9;
    if (castRay(this.#physics, from, DOWN, 2, GROUND, hit)) object.position.y = hit.point.y;
    if (frame >= this.#clip.last) this.release({ feet: object.position, heading: this.#heading });
  }

  /** Whether nothing is in the way of the last bit of the clip. */
  #free(gone: Vector3): boolean {
    const length = gone.length();
    if (length < 0.05) return true;
    head.copy(this.#feet).y += 0.6;
    return !castRay(this.#physics, head, from.copy(gone).divideScalar(length), length + 0.3, STATIC, hit);
  }

  #rise(): void {
    const { animator } = this;
    this.#drop();
    this.stage = 'rises';
    this.#time = 0;
    animator.mode = 'ground';
    animator.velocity.copy(STILL);
    animator.play(this.#up.clip, { rate: this.#up.rate, blend: this.#up.blend, hold: true });
  }

  /** The pose is the animation's again. */
  #drop(): void {
    this.doll?.dispose();
    this.doll = undefined;
    this.animator.override = undefined;
    this.animator.limp = false;
  }

  /** Gives them back to whoever moved them before. */
  release(landing: Readonly<Landing>): void {
    if (this.#sleeps || this.stage === 'lies') animators.add(this.animator, true);
    this.#drop();
    this.stage = 'done';
    this.actor.release(landing);
    this.animator.stop();
    this.animator.ease(0.3);
  }

  /** Leaves a dead body as it lies, without physics. */
  freeze(): void {
    const { doll, animator } = this;
    if (!doll || !this.dead) return;
    doll.frame(1);
    this.actor.object.position.copy(doll.hips).add(this.#below);
    animator.update(1);
    doll.dispose();
    this.doll = undefined;
    this.stage = 'lies';
    animators.remove(animator);
  }

  /** The person is gone. */
  dispose(): void {
    this.#drop();
    this.stage = 'done';
  }
}

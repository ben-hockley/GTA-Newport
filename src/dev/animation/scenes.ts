/** What the people on the review page do. Each scene moves them as the game would, so it also shows how to. */
import { MathUtils, Vector3 } from 'three/webgpu';
import type { CharacterAnimator } from '../../characters/animation/animator.ts';
import type { Ground } from '../../characters/animation/feet.ts';
import type { ClipName } from '../../characters/animation/names.ts';
import { createAppearance, PLAYER } from '../../characters/appearance/outfits.ts';
import type { Appearance } from '../../characters/appearance/assemble.ts';

const UP = new Vector3(0, 1, 0);
const move = new Vector3();
const ground: Ground = { height: 0, nx: 0, ny: 1, nz: 0 };

/** Someone who is told how fast to go, and goes there. */
export class Actor {
  readonly animator: CharacterAnimator;
  heading = 0;
  speed = 0;
  /** Metres a second, and how quickly that changes. */
  wanted = 0;
  change = 6;
  /** Metres a second to the right. */
  side = 0;
  /** Radians a second to the left. */
  turning = 0;
  time = 0;
  rising = 0;
  course = false;

  constructor(animator: CharacterAnimator) {
    this.animator = animator;
  }

  step(dt: number): void {
    const { animator } = this;
    const { object, velocity } = animator;
    this.time += dt;
    this.speed += MathUtils.clamp(this.wanted - this.speed, -this.change * dt, this.change * dt);
    this.heading += this.turning * dt;
    object.quaternion.setFromAxisAngle(UP, this.heading);
    velocity.set(this.side, 0, -this.speed).applyAxisAngle(UP, this.heading);
    animator.wantedSpeed = Math.hypot(this.wanted, this.side);
    object.position.addScaledVector(velocity, dt);
    const floor = this.course && courseAt(object.position.x, object.position.y, object.position.z, ground) ? ground.height : 0;
    if (animator.mode === 'air') {
      this.rising -= 9.81 * dt;
      object.position.y += this.rising * dt;
      if (object.position.y <= floor && this.rising < 0) {
        object.position.y = floor;
        animator.mode = 'ground';
      }
    } else if (animator.mode === 'ground') {
      if (floor < object.position.y - 0.5) {
        this.rising = 0;
        animator.mode = 'air';
      } else object.position.y = floor;
    }
    velocity.y = animator.mode === 'air' ? this.rising : 0;
    animator.update(dt);
    if (animator.moves) {
      const { x, z, turn } = animator.motion;
      object.position.add(move.set(x, 0, z).applyAxisAngle(UP, this.heading));
      this.heading += turn;
    }
  }

  jump(speed = 4): void {
    this.rising = speed;
    this.animator.mode = 'air';
    this.animator.velocity.y = speed;
  }
}

// --- A strip of ground with a slope, steps and a kerb, running along -z --------------------------

/** Metres ahead, and height. Straight lines join them. */
const PROFILE: readonly (readonly [ahead: number, height: number])[] = [
  [-60, 0], [2, 0], [5, 0.75], [6.5, 0.75], [6.501, 0.6], [6.8, 0.6], [6.801, 0.45], [7.1, 0.45], [7.101, 0.3], [7.4, 0.3], [7.401, 0.15],
  [9, 0.15], [9.001, 0], [11, 0], [11.001, 0.13], [16, 0.13], [18, -0.3], [60, -0.3],
];

export const COURSE = PROFILE;

export function courseAt(x: number, _y: number, z: number, out: Ground): boolean {
  if (Math.abs(x) > 3) return false;
  let i = 1;
  while (i < PROFILE.length - 1 && (PROFILE[i]?.[0] ?? 0) < -z) i++;
  const [from, to] = [PROFILE[i - 1] ?? [0, 0], PROFILE[i] ?? [1, 0]];
  const length = to[0] - from[0];
  const rise = length < 0.01 ? 0 : (to[1] - from[1]) / length;
  out.height = from[1] + (length < 0.01 ? to[1] - from[1] : rise * (-z - from[0]));
  const size = Math.hypot(1, rise);
  out.nx = 0;
  out.ny = 1 / size;
  out.nz = rise / size;
  return true;
}

// --- Scenes ---------------------------------------------------------------------------------------

export interface Scene {
  who?: Appearance;
  /** Seconds between the people in a row of the same person at different times, and when the first one is. */
  every: number;
  from: number;
  count: number;
  /** Sets things up before the first frame. */
  begin?: (actor: Actor) => void;
  /** Runs before every frame. */
  act?: (actor: Actor) => void;
  /** Uses the strip of slopes and steps. */
  course?: boolean;
  /** Metres between people in the row. */
  gap?: number;
  /** Held in the right hand. */
  prop?: 'pistol' | 'rifle' | 'bat' | 'phone';
}

const once = (actor: Actor, at: number, dt = 1 / 60): boolean => actor.time >= at && actor.time < at + dt;
const going = (speed: number) => (actor: Actor): void => {
  actor.speed = actor.wanted = speed;
};
const woman = createAppearance(5, 'civilian', 'female');

export const SCENES = {
  walk: { every: 0.13, from: 2, count: 9, begin: going(1.5) },
  run: { every: 0.09, from: 2, count: 9, begin: going(4) },
  sprint: { every: 0.07, from: 2, count: 9, begin: going(6), gap: 1.2 },
  woman: { who: woman, every: 0.13, from: 2, count: 9, begin: going(1.35) },
  start: { every: 0.14, from: 0.98, count: 9, act: (a) => { a.wanted = a.time > 1 ? 1.6 : 0; } },
  stop: { every: 0.12, from: 1.95, count: 9, begin: going(1.6), act: (a) => { if (a.time > 2) a.wanted = 0; } },
  turn: { every: 0.15, from: 1, count: 9, act: (a) => { if (once(a, 1)) a.animator.turn(Math.PI); } },
  reverse: { every: 0.18, from: 1.9, count: 9, begin: going(1.6), act: (a) => { if (once(a, 2)) { a.speed = a.wanted = 0; a.animator.turn(Math.PI); } if (a.time > 3) a.wanted = 1.6; } },
  jump: { every: 0.12, from: 0.95, count: 9, act: (a) => { if (once(a, 1)) a.jump(); } },
  leap: { every: 0.12, from: 1.95, count: 9, begin: going(4.5), act: (a) => { if (once(a, 2)) a.jump(); } },
  lean: { every: 0.12, from: 1.5, count: 7, begin: (a) => { going(5)(a); a.turning = 1.8; }, gap: 1.3 },
  course: { every: 0.81, from: 1.5, count: 9, begin: going(1.4), course: true },
  strafe: { every: 0.12, from: 2, count: 9, begin: (a) => { a.side = 1.5; a.animator.stance = 'pistol'; a.animator.aim.active = true; }, prop: 'pistol' },
  backwards: { every: 0.12, from: 2, count: 9, begin: (a) => { going(-1.5)(a); a.animator.stance = 'pistol'; a.animator.aim.active = true; }, prop: 'pistol' },
  aim: { every: 0, from: 1.5, count: 7, gap: 1.2, begin: (a) => { a.animator.stance = 'pistol'; a.animator.aim.active = true; }, prop: 'pistol' },
  'aim-walk': { every: 0.12, from: 2, count: 9, begin: (a) => { going(2)(a); a.animator.stance = 'pistol'; a.animator.aim.active = true; }, prop: 'pistol' },
  rifle: { every: 0.12, from: 2, count: 9, begin: (a) => { going(1.3)(a); a.animator.stance = 'rifle'; }, act: (a) => { a.animator.aim.active = a.time > 2.5; }, prop: 'rifle' },
  ready: { every: 0.12, from: 2, count: 9, begin: (a) => { going(1.5)(a); a.animator.stance = 'pistol'; }, prop: 'pistol' },
  phone: { every: 0.14, from: 2, count: 9, begin: (a) => { going(1.3)(a); a.animator.play('phone-talk', { over: 'upper' }); }, prop: 'phone' },
  look: { every: 0, from: 1.5, count: 7 },
  drive: { every: 0, from: 1.5, count: 5, gap: 1.4, begin: (a) => { a.animator.mode = 'seat'; } },
  punch: { every: 0.12, from: 1, count: 9, begin: (a) => { a.animator.stance = 'fists'; }, act: (a) => { if (once(a, 1)) a.animator.play('punch-right', { over: 'body' }); } },
  hit: { every: 0.09, from: 2, count: 9, begin: going(1.5), act: (a) => { if (once(a, 2)) a.animator.play('hit-shoulder', { over: 'added', strength: 0.5, rate: 1.5 }); } },
  clip: { every: 0, from: 0.5, count: 9, gap: 1.3 },
} as const satisfies Record<string, Scene>;

export type SceneName = keyof typeof SCENES;

/** Sets up the people of a row who differ in something other than time. */
export function vary(name: SceneName, actor: Actor, share: number, clip: ClipName, last: number): void {
  const { animator } = actor;
  if (name === 'aim') {
    animator.aim.yaw = (share - 0.5) * -2;
    animator.aim.pitch = Math.sin(share * Math.PI * 2) * 0.6;
  } else if (name === 'look') animator.lookAt = new Vector3((share - 0.5) * 6, 1 + share * 1.6, -1.5);
  else if (name === 'clip') animator.play(clip, { from: share * last, rate: 0.0001, hold: true });
}

export const PLAYER_LOOK = PLAYER;

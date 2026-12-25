/**
 * Moves one character. Say how it moves and what it is doing; it picks the clips, joins them without pops, keeps
 * the feet on the ground, and turns the head, chest and hands to where they are wanted.
 *
 * `docs/animation.md` shows how to use it.
 */
import { DetachedBindMode, Matrix4, Object3D, Quaternion, type Skeleton, SkinnedMesh, Vector3 } from 'three/webgpu';
import { addClip, type Clip, type ClipLibrary, feetAt, type Mark, rootAt, wrap } from './clips.ts';
import { Feet, type GroundProbe } from './feet.ts';
import { type Gait, type GaitName, GAITS } from './gaits.ts';
import { type Fist, fistOf, type GripName, holdRound, placeGrip, pointing } from './grip.ts';
import { Inertia } from './inertia.ts';
import type { ClipName } from './names.ts';
import {
  ALL_BONES, between, bone, clearPose, copyBones, createPose, FINGERS, finishPose, lean, MAIN_BONES, MASKS, type MaskName, multiply, normalize, type Pose, unturn,
} from './pose.ts';
import { Rig } from './rig.ts';

const [SPINE, SPINE1, SPINE2, NECK, HEAD] = [bone('Spine'), bone('Spine1'), bone('Spine2'), bone('Neck'), bone('Head')];
const arm = (side: 'Left' | 'Right') => ({ upper: bone(`${side}Arm`), lower: bone(`${side}ForeArm`), hand: bone(`${side}Hand`) });
const ARMS = [arm('Left'), arm('Right')] as const;
const PALM = bone('LeftHandMiddle1') - bone('LeftHand');
const [THIGHS_FROM, CALF] = [bone('LeftUpLeg'), bone('LeftLeg')];
const LEGS = [THIGHS_FROM, CALF, bone('RightUpLeg'), bone('RightLeg')];
const leg = (side: 'Left' | 'Right') => ({ upper: bone(`${side}UpLeg`), lower: bone(`${side}Leg`), foot: bone(`${side}Foot`) });
const LIMBS = [leg('Left'), leg('Right')] as const;
const GRAVITY = 9.81;

/** What the character is on or in. `air` is anything that falls. */
/** Feet that are far apart, as astride a motorbike, take the knees with them. */
const splay = (x: number): number => Math.sign(x) * Math.min(0.8, Math.max(0, Math.abs(x) - 0.17) * 12);

export type Mode = 'ground' | 'air' | 'swim' | 'ladder' | 'cover' | 'seat';
/** What the character holds, and so how it stands. */
export type Stance = 'none' | 'pistol' | 'rifle' | 'fists' | 'carry' | 'panic';

export interface PlayOptions {
  /** Which bones it takes over. `body` (default) is all of them; `added` puts the movement on top of any other. */
  over?: 'body' | 'added' | MaskName;
  /** 1 is the speed of the clip. */
  rate?: number;
  /** Swaps left and right. */
  mirrored?: boolean;
  /** Seconds to change over in, at the start and at the end. */
  blend?: number;
  /** Stays in the last frame until `stop`. */
  hold?: boolean;
  /** First and last frame to play, if not all. */
  from?: number;
  to?: number;
  /** For `added`: 1 is the full movement. */
  strength?: number;
}

/** Where a hand must be, in the world. */
export interface HandTarget {
  readonly position: Vector3;
  /** Which way the hand is turned. The clip decides if left out. */
  readonly rotation?: Quaternion;
  /** Closes the fingers, as if round a steering wheel. */
  readonly grip?: boolean;
  /**
   * For a fist round something: its middle is at `position`. `along` is the way from the wrist to the knuckles and
   * `thumb` the side that the thumb is on, both in the world.
   */
  readonly fist?: { readonly along: Vector3; readonly thumb: Vector3 };
}

/** Where an ankle must be, in the world. */
export type AnkleTarget = Pick<HandTarget, 'position'>;

/** Something that happened in an animation: a mark of a clip, or `end` when a clip that was played is over. */
export type MarkHandler = (mark: string, clip: string) => void;
/** A foot landed. `foot` is 0 for the left. The place is in the world, and `speed` is in m/s. */
export type StepHandler = (foot: 0 | 1, x: number, y: number, z: number, speed: number) => void;

interface Playing {
  clip: Clip;
  frame: number;
  to: number;
  rate: number;
  mirrored: boolean;
  blend: number;
  hold: boolean;
  strength: number;
  mask: MaskName;
}

type State = 'gait' | 'start' | 'stop' | 'turn' | 'leap' | 'action';

/** 0 is close: everything. 1 leaves out the ground, fingers and hands, except for riders. 2 leaves out the feet too. */
export type Detail = 0 | 1 | 2;

const smooth = (from: number, to: number, speed: number, dt: number): number => from + (to - from) * (1 - Math.exp(-speed * dt));
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const added = createPose();
/** Radians a second that a limb may turn to get out of the ground. */
const ROLLS = 9;
/** The same angle, within half a turn of another. */
const near = (angle: number, other: number): number => angle - Math.round((angle - other) / (2 * Math.PI)) * 2 * Math.PI;
const rolls = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()] as const;
const first = createPose();
const work = new Float32Array(16);
const place = new Matrix4();
const local = new Vector3();
const spin = new Quaternion();
const held = new Quaternion();
const knuckles = new Vector3();

/** How much further a rifle goes to the cheek than in the clips, in metres. */
const CHEEK = { side: -0.03, up: 0.1, ahead: 0.02 } as const;

export class CharacterAnimator {
  // --- Set these to say what the character is doing. They stay until changed. ---

  /** Metres a second in the world. The character must really move at this speed. */
  readonly velocity = new Vector3();
  /**
   * Speed that the character is changing to, in m/s, if known. It lets a stop begin with the last step instead
   * of after it.
   */
  wantedSpeed: number | undefined;
  mode: Mode = 'ground';
  stance: Stance = 'none';
  crouched = false;
  /** Has something in the right hand that is no gun, so its fingers are closed. */
  grasps = false;
  /** Raised to aim. `yaw` is to the left of ahead and `pitch` is up, in radians. */
  readonly aim = { active: false, yaw: 0, pitch: 0 };
  /** A place in the world to look at, or undefined to look ahead. */
  lookAt: Vector3 | undefined;
  /** Left and right hand. */
  readonly hands: [HandTarget | undefined, HandTarget | undefined] = [undefined, undefined];
  /** Left and right ankle, for someone in a seat, whose feet are not looked after otherwise. */
  readonly ankles: [AnkleTarget | undefined, AnkleTarget | undefined] = [undefined, undefined];
  /** Where the hips must be, in the character's own space. The clip decides if left out. */
  hips: Vector3 | undefined;
  /** On something without walls, where hands and feet that miss their place are seen from afar. */
  astride = false;
  /**
   * Where the left hand holds a rifle, in the space of the `rifle` grip, such as (0, 0.02, -0.35) for the fore-end.
   * The clip decides if left out.
   */
  support: Vector3 | undefined;
  /** Finds the ground below the feet. Without one it is flat, at the character's own height. */
  ground: GroundProbe | undefined;
  /** Changes the finished pose, such as for a ragdoll. Call `ease` when it begins and when it ends. */
  override: ((pose: Pose) => void) | undefined;
  /** The pose of `override` is where the body really is: nothing is added to it, and the feet are left alone. */
  limp = false;
  onMark: MarkHandler | undefined;
  onStep: StepHandler | undefined;
  detail: Detail = 0;

  /**
   * How far the clip moves the character this time, for whoever moves it: metres in its own space (-z is
   * ahead), and radians to the left. Turns, entering a car, rolls and falls need it.
   */
  readonly motion = { x: 0, z: 0, turn: 0 };

  readonly object: Object3D;
  readonly rig: Rig;
  readonly #clips: ClipLibrary;
  readonly #skeleton: Skeleton;
  readonly #matrices: Float32Array;
  #fresh = true;
  readonly #pose = createPose();
  readonly #inertia = new Inertia();
  readonly #feet = new Feet();
  readonly #sockets = new Map<number, Object3D>();
  readonly #grips = new Map<GripName, Object3D>();
  /** Where the character was last time. */
  readonly #was = new Vector3();
  #upright = 0;
  #reclined = 0;
  /** How far someone in a seat comes off its back to reach the wheel, from 0 to 1. */
  #stretch = 0;
  #gripping = 0;
  #calling = 0;

  #state: State = 'gait';
  #gait: GaitName = 'none';
  /** Through the cycle of two steps, from 0 to 1. The left foot lands at 0. */
  #phase = 0;
  #idle: number;
  readonly #shares: number[] = [];
  #action: Playing | undefined;
  #layer: Playing | undefined;
  #added: Playing | undefined;
  /** Metres since the walk began. */
  #travelled = 0;
  #still = 1;
  #turnScale = 1;
  #leapSpeed = 0;
  #fallSpeed = 0;
  #dip = 0;
  #dipSpeed = 0;
  #speed = 0;
  #slowing = 6;
  #ahead = 0;
  #side = 0;
  /** Which way the legs go, to the left of ahead, and whether they walk backwards. */
  #legs = 0;
  #backwards = false;
  #roll = 0;
  #tilt = 0;
  #facing = 0;
  #aimed = 0;
  #aimYaw = 0;
  #aimPitch = 0;
  #lookYaw = 0;
  #lookPitch = 0;
  #reach = [0, 0];
  /** How far each arm and leg is turned out of the ground, in radians. */
  readonly #rolled = [0, 0, 0, 0];
  readonly #tread = [0, 0];
  readonly #fists: [Fist | undefined, Fist | undefined] = [undefined, undefined];
  #down = 3;

  /** `seed` keeps people from breathing in step. */
  constructor(person: { readonly object: Object3D; readonly skeleton: Skeleton }, clips: ClipLibrary, seed = 0) {
    this.object = person.object;
    this.#skeleton = person.skeleton;
    this.#clips = clips;
    this.rig = new Rig(person.skeleton);
    this.#idle = ((seed * 0.618034) % 1) * 300;
    this.#phase = (seed * 0.381966) % 1;
    this.#matrices = new Float32Array(person.skeleton.bones.length * 16);
    // The bones are worked out here, so three need not walk through them for every person in every frame.
    person.skeleton.bones[0]?.removeFromParent();
    person.skeleton.update = () => {
      if (!this.#fresh) return;
      this.#fresh = false;
      this.#skeleton.boneMatrices?.set(this.#matrices);
      if (this.#skeleton.boneTexture) this.#skeleton.boneTexture.needsUpdate = true;
    };
    this.#facing = this.#heading();
    this.#feet.onStep = (foot, x, y, z) => {
      if (this.#speed > 0.3) this.onStep?.(foot, x, y, z, this.#speed);
    };
    this.update(0);
  }

  /** The clip that moves the whole body now, and its frame. For tests and tools. */
  get playing(): { state: string; clip: string; frame: number } {
    if (this.#action) return { state: this.#state, clip: this.#action.clip.name, frame: this.#action.frame };
    return { state: 'gait', clip: this.#gait, frame: this.#phase };
  }

  /** Whether this clip was played and is not over. */
  isPlaying(name: ClipName): boolean {
    return [this.#action, this.#layer, this.#added].some((each) => each?.clip.name === name);
  }

  /** Whether the clip decides where the character goes, through `motion`. */
  get moves(): boolean {
    return this.#state === 'turn' || this.#state === 'action';
  }

  play(name: ClipName, options: PlayOptions = {}): void {
    const { over = 'body', rate = 1, mirrored = false, blend = 0.25, hold = false, from = 0, strength = 1 } = options;
    const clip = this.#clips.get(name);
    const next: Playing = {
      clip, frame: rate < 0 ? (options.to ?? clip.last) : from, to: rate < 0 ? from : (options.to ?? clip.last), rate, mirrored, blend, hold, strength,
      mask: over === 'body' || over === 'added' ? 'upper' : over,
    };
    if (over === 'added') this.#added = next;
    else {
      this.ease(blend);
      if (over === 'body') this.#begin('action', next);
      else this.#layer = next;
    }
  }

  /** Ends what `play` began, or only what it began over some of the bones. */
  stop(over: 'all' | 'body' | 'layer' = 'all'): void {
    if (over !== 'layer' && this.#state === 'action') {
      this.ease(this.#action?.blend ?? 0.25);
      this.#toGait();
    }
    if (over !== 'body' && this.#layer) {
      this.ease(this.#layer.blend);
      this.#layer = undefined;
    }
  }

  /** Turns on the spot, by about a quarter or half of a circle. Positive is to the left. Apply `motion`. */
  turn(angle: number): void {
    const half = Math.abs(angle) > 2.3;
    const clip = this.#clips.get(half ? (angle > 0 ? 'turn-back-left' : 'turn-back-right') : angle > 0 ? 'turn-left' : 'turn-right');
    this.#turnScale = Math.abs(angle) / Math.abs(rootAt(clip, clip.last, 5));
    this.ease(0.2);
    this.#begin('turn', { clip, frame: 0, to: clip.last, rate: half ? 1.6 : 1.3, mirrored: false, blend: 0.25, hold: false, strength: 1, mask: 'upper' });
  }

  /** Makes the next pose follow from the last one without a jump. */
  ease(seconds: number): void {
    this.#inertia.request(seconds);
  }

  /** Called by itself after a jump of more than a metre. Call it after moving the character less far at once. */
  teleported(): void {
    this.#was.copy(this.object.position);
    this.#inertia.reset();
    this.#feet.reset();
    this.#facing = this.#heading();
  }

  /** An object that follows a bone. Add what a hand holds or a head wears to it. */
  socket(name: string): Object3D {
    const index = bone(name);
    let socket = this.#sockets.get(index);
    if (!socket) {
      socket = new Object3D();
      socket.matrixAutoUpdate = false;
      this.object.add(socket);
      this.#sockets.set(index, socket);
      this.#moveSockets();
    }
    return socket;
  }

  /** An object in the right hand. Add a weapon to it as it is: `GripName` says which way it must face. */
  grip(name: GripName): Object3D {
    let grip = this.#grips.get(name);
    if (!grip) {
      grip = new Object3D();
      placeGrip(grip, name, this.#skeleton, this.#clips);
      this.socket('RightHand').add(grip);
      this.#grips.set(name, grip);
    }
    return grip;
  }

  /** Call once a frame, or less often for people far away, after moving the character. */
  update(dt: number): void {
    const { position } = this.object;
    if (position.distanceTo(this.#was) > 1 + this.velocity.length() * dt * 2) this.teleported();
    this.#was.copy(position);
    this.motion.x = this.motion.z = this.motion.turn = 0;
    this.#measure(dt);
    this.#choose(dt);
    this.#advance(dt);
    this.#compose(dt);
    if (this.limp) this.#slump();
    else this.#correct(dt);
    this.rig.solve(this.#pose);
    if (!this.limp) this.#finish(dt);
    this.rig.write(this.#matrices);
    this.#fresh = true;
    this.#moveSockets();
    // Each level of detail has a mesh of its own, made when it is first needed.
    for (const child of this.object.children) {
      if (child instanceof SkinnedMesh && child.bindMode !== DetachedBindMode) child.bindMode = DetachedBindMode;
    }
  }

  /** What was shown last, for whoever goes on from there. */
  get pose(): Readonly<Pose> {
    return this.#pose;
  }

  /** Forgets every lean and bend, so that none of them is left when the body gets up. */
  #slump(): void {
    this.rig.shift.fill(0);
    this.#dip = this.#dipSpeed = this.#roll = this.#tilt = this.#upright = this.#reclined = this.#legs = this.#aimed = 0;
    this.#lookYaw = this.#lookPitch = this.#gripping = 0;
    this.#reach.fill(0);
    this.#tread.fill(0);
    this.#feet.reset();
  }

  /** The eyes, feet and hands, once the bones are in place. */
  #finish(dt: number): void {
    this.#point();
    this.#look(dt);
    if (this.mode === 'ground' || this.mode === 'cover') {
      const steady = this.#state !== 'leap' && this.detail < 2;
      if (steady) this.#feet.update(this.rig, this.object.position, this.object.quaternion, this.#down, true, this.detail === 0 ? this.ground : undefined, dt);
    } else {
      this.#feet.reset();
      if (this.mode === 'air' && this.detail < 2) this.#feet.tuck(this.rig);
    }
    if (this.detail === 0 || this.astride) this.#hold(dt);
    if (this.#action?.clip.name.startsWith('get-up')) this.#lift(dt);
    else this.#rolled.fill(0);
  }

  /** Keeps the hands and feet of someone who gets up out of the ground, while the pose blends from how they lay. */
  #lift(dt: number): void {
    const { rig } = this;
    ARMS.forEach(({ upper, lower, hand }, side) => {
      let low = 0;
      for (let index = hand; index <= hand + 15; index++) low = Math.min(low, (rig.at[index * 3 + 1] ?? 0) - 0.012);
      const h = hand * 3;
      if (low < 0) rig.reach(upper, lower, hand, rig.at[h] ?? 0, (rig.at[h + 1] ?? 0) - low, rig.at[h + 2] ?? 0, side === 0 ? -1 : 1, 1, 0.3);
      this.#raiseJoint(side, upper, lower, hand, 0.05, dt);
    });
    LIMBS.forEach(({ upper, lower, foot }, side) => {
      const f = foot * 3;
      const low = Math.min(rig.at[f + 1] ?? 0, rig.at[f + 4] ?? 0) - 0.02;
      if (low < 0) rig.reach(upper, lower, foot, rig.at[f] ?? 0, (rig.at[f + 1] ?? 0) - low, rig.at[f + 2] ?? 0, 0, 1, -0.5);
      this.#raiseJoint(side + 2, upper, lower, foot, 0.06, dt);
    });
  }

  /** Turns a limb round the line between its ends, no further than it takes for the elbow or knee to be this high. */
  #raiseJoint(limb: number, upper: number, lower: number, end: number, height: number, dt: number): void {
    const { rig } = this;
    const from = rolls[0].fromArray(rig.at, upper * 3);
    const line = rolls[1].fromArray(rig.at, end * 3).sub(from).normalize();
    const out = rolls[2].fromArray(rig.at, lower * 3).sub(from);
    const along = out.dot(line);
    out.addScaledVector(line, -along);
    // As high as it can go.
    const top = rolls[3].set(0, 1, 0).addScaledVector(line, -line.y);
    const reach = out.length() * top.length();
    const last = this.#rolled[limb] ?? 0;
    let wanted = 0;
    if (reach > 1e-3) {
      const now = Math.atan2(rolls[4].crossVectors(top, out).dot(line), top.dot(out));
      const most = Math.acos(clamp((height - from.y - line.y * along) / reach, -1, 1));
      if (Math.abs(now) > most) {
        // To whichever side it is turned already.
        const [left, right] = [near(most - now, last), near(-most - now, last)];
        wanted = Math.abs(left - last) < Math.abs(right - last) ? left : right;
      }
    }
    const turned = last + clamp(wanted - last, -ROLLS * dt, ROLLS * dt);
    this.#rolled[limb] = turned;
    if (Math.abs(turned) < 1e-3) return;
    spin.setFromAxisAngle(line, turned).toArray(work, 0);
    rig.swing(upper, work, 0);
  }

  // --- Choosing -------------------------------------------------------------------------------

  #heading(): number {
    const { y, w } = this.object.quaternion;
    return 2 * Math.atan2(y, w);
  }

  #measure(dt: number): void {
    const { velocity } = this;
    const facing = this.#heading();
    const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
    const speed = Math.hypot(velocity.x, velocity.z);
    this.#ahead = -(velocity.x * sin + velocity.z * cos);
    this.#side = velocity.x * cos - velocity.z * sin;
    if (dt > 1e-4) {
      const change = (speed - this.#speed) / dt;
      if (change < -0.5) this.#slowing = smooth(this.#slowing, clamp(-change, 1.5, 20), 20, dt);
      const turning = turnBetween(this.#facing, facing) / dt;
      const grounded = this.mode === 'ground' && this.#state === 'gait';
      const sideways = grounded ? clamp((speed * turning) / GRAVITY, -0.4, 0.4) : 0;
      this.#roll = smooth(this.#roll, sideways * 0.7, 7, dt);
      this.#tilt = smooth(this.#tilt, grounded ? clamp(change / GRAVITY, -0.5, 0.5) * 0.18 : 0, 6, dt);
    }
    this.#facing = facing;
    this.#speed = speed;
    this.#still = speed < 0.15 ? this.#still + dt : 0;
  }

  /** The set of clips for standing and moving that suits the mode and stance. */
  #wantedGait(): GaitName {
    if (this.mode === 'swim') return 'swim';
    if (this.mode === 'ladder') return 'ladder';
    if (this.mode === 'seat') return 'drive';
    if (this.mode === 'cover') {
      const gait = this.crouched ? (this.#side < 0 ? 'coverLeft' : 'coverRight') : this.#side < 0 ? 'coverTallLeft' : 'coverTallRight';
      return this.stance === 'rifle' && !this.hands[1] ? `${gait}Ready` : gait;
    }
    if (this.mode === 'air') return 'fall';
    if (this.crouched) {
      if (!this.aim.active) return this.stance === 'rifle' ? 'crouchReady' : 'crouch';
      return this.stance === 'pistol' ? 'crouchPistol' : this.stance === 'rifle' ? 'crouchRifle' : 'crouch';
    }
    if (this.stance === 'rifle') return this.aim.active ? 'rifleAim' : 'rifle';
    // A pistol hangs at the side until it is needed.
    if (this.stance === 'pistol' && !this.aim.active) return 'none';
    return this.stance;
  }

  #begin(state: State, action: Playing): void {
    this.#state = state;
    this.#action = action;
    this.#marks(action, action.frame - Math.sign(action.rate) * 0.01, action.frame);
  }

  #toGait(): void {
    this.#state = 'gait';
    this.#action = undefined;
  }

  #choose(dt: number): void {
    const wanted = this.#wantedGait();
    const walk = this.#clips.get('walk');
    const walkSpeed = walk.speed * this.rig.height;
    const going = this.wantedSpeed ?? this.#speed;

    if (this.mode === 'air') {
      this.#fallSpeed = Math.max(0, -this.velocity.y);
      if (wanted !== this.#gait) this.#leave();
      return;
    }
    if (wanted !== this.#gait) {
      const before = this.#gait;
      this.#gait = wanted;
      this.ease(wanted.startsWith('cover') && before.startsWith('cover') ? 0.2 : 0.3);
      if (before === 'fall') this.#land();
      else if (this.#state !== 'action') this.#toGait();
      return;
    }
    if (this.mode !== 'ground') return;

    const plain = wanted === 'none';
    if (this.#state === 'gait') {
      const straight = this.#ahead > this.#speed * 0.7 || this.#speed < 0.15;
      if (plain && this.#still > 0.12 && going > 0.4 && straight) this.#walkOff();
      else if (plain && this.#still === 0 && this.#speed > 0.25 && this.#speed > going + 0.2 && going < 0.2 && straight) this.#pullUp();
    } else if (this.#state === 'start' && this.#action) {
      const { frame } = this.#action;
      if (going < 0.2 && this.#speed > 0.25) this.#pullUp();
      else if (this.#speed > walkSpeed * 1.35 || (going < 0.2 && this.#still > 0) || Math.abs(this.#side) > this.#ahead + 0.2) {
        this.ease(0.25);
        this.#phase = wrapPhase((frame - this.#action.clip.last) / walk.last);
        this.#toGait();
      }
    } else if (this.#state === 'stop' && going > 0.4) {
      this.ease(0.25);
      this.#toGait();
    } else if (this.#state === 'turn' && this.#action && going > 0.4 && this.#action.frame > this.#action.clip.last * 0.8) {
      this.ease(0.3);
      this.#walkOff();
    }
    if (dt > 0 && !plain && this.#state !== 'gait' && this.#state !== 'action' && this.#state !== 'turn') {
      this.ease(0.25);
      this.#toGait();
    }
  }

  #walkOff(): void {
    this.ease(0.2);
    this.#travelled = 0;
    this.#begin('start', { clip: this.#clips.get('walk-start'), frame: 0, to: Infinity, rate: 1, mirrored: false, blend: 0.2, hold: true, strength: 1, mask: 'upper' });
  }

  /** Enters the clip of the last steps at the place where the distance left and the legs match best. */
  #pullUp(): void {
    const clip = this.#clips.get('walk-stop');
    const from = this.#stopFrame(clip);
    let best = Infinity;
    let [frame, mirrored] = [from, false];
    for (const flip of [false, true]) {
      for (let at = Math.max(0, from - 5); at <= Math.min(clip.last, from + 8); at++) {
        let cost = Math.abs(at - from) * 0.004;
        for (const leg of LEGS) cost += this.#unlike(clip, at, flip, leg);
        if (cost < best) [best, frame, mirrored] = [cost, at, flip];
      }
    }
    this.ease(0.3);
    this.#begin('stop', { clip, frame, to: Infinity, rate: 1, mirrored, blend: 0.3, hold: true, strength: 1, mask: 'upper' });
  }

  /** How differently one bone is turned in a frame of a clip and now. */
  #unlike(clip: Clip, frame: number, mirrored: boolean, index: number): number {
    // Left and right bones are the same distance apart for the whole leg.
    const from = (frame * this.#skeleton.bones.length + (mirrored ? otherLeg(index) : index)) * 4;
    const side = mirrored ? -1 : 1;
    const { turns } = this.#pose;
    const dot =
      ((clip.turns[from] ?? 0) * (turns[index * 4] ?? 0) +
        (clip.turns[from + 1] ?? 0) * side * (turns[index * 4 + 1] ?? 0) +
        (clip.turns[from + 2] ?? 0) * side * (turns[index * 4 + 2] ?? 0) +
        (clip.turns[from + 3] ?? 0) * (turns[index * 4 + 3] ?? 0)) /
      32767;
    return 1 - dot * dot;
  }

  /** The frame of the stopping clip that has as far to go as the character has. */
  #stopFrame(clip: Clip): number {
    const left = (this.#speed * this.#speed) / (2 * this.#slowing) / this.rig.height;
    const end = rootAt(clip, clip.last, 4);
    let frame = 0;
    while (frame < clip.last && rootAt(clip, frame, 4) - end > left) frame++;
    return frame;
  }

  #leave(): void {
    this.#gait = 'fall';
    if (this.#state === 'action') return;
    const up = this.velocity.y;
    if (up > 1) {
      const running = this.#ahead > 2.2;
      const clip = this.#clips.get(running ? 'running-jump' : 'jump');
      const frame = markOf(clip, 'leave');
      this.#leapSpeed = up;
      this.ease(0.18);
      this.#begin('leap', { clip, frame, to: Infinity, rate: 1, mirrored: running && this.#phase > 0.25 && this.#phase < 0.75, blend: 0.2, hold: true, strength: 1, mask: 'upper' });
    } else {
      this.ease(0.35);
      this.#toGait();
    }
  }

  #land(): void {
    const speed = this.#fallSpeed;
    this.#fallSpeed = 0;
    if (this.#state === 'action') return;
    this.#toGait();
    if (speed > 8.5) {
      this.ease(0.12);
      if (this.#ahead > 2) this.play('land-roll', { rate: 1.15, blend: 0.15 });
      else this.play('land-hard', { rate: 1.1, blend: 0.15 });
    } else {
      // The knees take it.
      this.ease(0.2);
      this.#dipSpeed = -Math.min(1.9, speed * 0.32);
    }
  }

  // --- Moving through clips -------------------------------------------------------------------

  #advance(dt: number): void {
    this.#idle += dt * 30;
    const layer = this.#layer;
    // A handler of a mark may have started something else.
    if (this.#step(layer, dt) && this.#layer === layer) {
      this.ease(layer?.blend ?? 0.25);
      this.#layer = undefined;
    }
    const extra = this.#added;
    if (this.#step(extra, dt) && this.#added === extra) this.#added = undefined;

    const action = this.#action;
    if (!action) {
      this.#walk(dt);
      return;
    }
    const { clip } = action;
    const height = this.rig.height;
    if (this.#state === 'start') {
      this.#travelled += this.#speed * dt;
      const before = action.frame;
      const [slow, fast] = [before + 18 * dt, before + 75 * dt];
      let frame = slow;
      while (frame < Math.min(fast, clip.last) && -rootAt(clip, frame, 4) * height < this.#travelled) frame += 0.25;
      action.frame = frame;
      if (frame >= clip.last) {
        this.ease(0.25);
        this.#phase = 0;
        this.#toGait();
      }
    } else if (this.#state === 'stop') {
      const before = action.frame;
      action.frame = clamp(this.#stopFrame(clip), before + 24 * dt, before + 80 * dt);
      if (action.frame >= clip.last) {
        this.ease(0.4);
        this.#toGait();
      }
    } else if (this.#state === 'leap') {
      const [leave, land] = [markOf(clip, 'leave'), markOf(clip, 'land')];
      // Rising and falling take the clip along, however high the jump is.
      const share = clamp((this.#leapSpeed - this.velocity.y) / (2 * this.#leapSpeed), 0, 1.4);
      action.frame = Math.max(action.frame, leave + share * (land - leave) * 0.94);
      if (share > 1.25) {
        this.ease(0.4);
        this.#toGait();
      }
    } else {
      const before = action.frame;
      const over = this.#step(action, dt);
      this.#carry(clip, before, action);
      if (over && this.#action === action) {
        this.ease(action.blend);
        this.#toGait();
      }
    }
    // The gait begins at once, not a frame later. A handler of a mark may also have ended the action.
    if (!this.#action) this.#walk(0);
  }

  /** Hands the clip's own movement to whoever moves the character. */
  #carry(clip: Clip, before: number, { frame, mirrored, rate }: Playing): void {
    const height = this.rig.height;
    const side = mirrored ? -1 : 1;
    let [x, z] = [rootAt(clip, frame, 3) - rootAt(clip, before, 3), rootAt(clip, frame, 4) - rootAt(clip, before, 4)];
    let turn = rootAt(clip, frame, 5) - rootAt(clip, before, 5);
    if (clip.loop && (frame - before) * rate < 0) {
      x += rootAt(clip, clip.last, 3) * Math.sign(rate);
      z += rootAt(clip, clip.last, 4) * Math.sign(rate);
      turn += rootAt(clip, clip.last, 5) * Math.sign(rate);
    }
    // The file has the way from where the clip began, but the character has turned since.
    const turned = rootAt(clip, before, 5);
    const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
    this.motion.x = (x * cos - z * sin) * height * side;
    this.motion.z = (x * sin + z * cos) * height;
    this.motion.turn = turn * side * (this.#state === 'turn' ? this.#turnScale : 1);
  }

  /** Returns whether it is over. */
  #step(playing: Playing | undefined, dt: number): boolean {
    if (!playing) return false;
    const { clip, rate, to, hold } = playing;
    const before = playing.frame;
    let frame = before + rate * clip.rate * dt;
    if (clip.loop && to === clip.last && rate > 0) {
      if (clip.last > 0) {
        if (frame >= clip.last) {
          this.#marks(playing, before, clip.last);
          frame = wrap(clip, frame);
          this.#marks(playing, -0.01, frame);
        } else this.#marks(playing, before, frame);
      }
      playing.frame = frame;
      return false;
    }
    const over = rate < 0 ? frame <= to : frame >= to;
    const already = before === to;
    if (over) frame = to;
    this.#marks(playing, before, frame);
    playing.frame = frame;
    if (over && !(hold && already)) this.onMark?.('end', clip.name);
    return over && !hold;
  }

  #marks({ clip }: Playing, before: number, now: number): void {
    if (!this.onMark || clip.marks.length === 0) return;
    for (const { name, frame } of clip.marks) if (frame > before && frame <= now) this.onMark(name, clip.name);
  }

  /** Works out how much of each clip of the gait to use, and moves through their common cycle. */
  #walk(dt: number): void {
    const { idle, moves, vertical, natural }: Gait = GAITS[this.#gait];
    const height = this.rig.height;
    const shares = this.#shares;
    shares.length = moves.length;
    shares.fill(0);
    const angle = Math.atan2(-this.#side, this.#ahead);
    const sideways = this.#gait.startsWith('cover');
    const speed = vertical ? Math.abs(this.velocity.y) : this.#speed;
    if (vertical) this.#backwards = this.velocity.y < 0;
    else if (speed > 0.2 && !sideways) this.#backwards = Math.abs(angle) > (this.#backwards ? 1.5 : 1.75);
    const legs = speed > 0.2 && !sideways && !vertical ? (this.#backwards ? turnBetween(Math.PI, angle) : angle) : 0;
    this.#legs = smooth(this.#legs, clamp(legs, -1.4, 1.4), 9, dt);
    if (moves.length === 0) return;

    const own = (i: number): number => (moves[i]?.speed ?? this.#clips.get(moves[i]?.clip ?? 'walk').speed * height);
    let top = 0;
    while (top < moves.length - 1 && speed > own(top + 1)) top++;
    if (idle === undefined || speed >= own(0)) {
      const next = Math.min(top + 1, moves.length - 1);
      const share = next === top ? 0 : clamp((speed - own(top)) / (own(next) - own(top)), 0, 1);
      shares[top] = 1 - share;
      if (next !== top) shares[next] = share;
    } else shares[0] = clamp(speed / (own(0) * 0.3), 0, 1);

    // Metres in one cycle: standing still has none.
    let [stride, seconds] = [0, 0];
    shares.forEach((share, i) => {
      const length = this.#clips.get(moves[i]?.clip ?? 'walk').seconds;
      stride += share * own(i) * length;
      seconds += share * length;
    });
    if (stride < 1e-3) return;
    const rate = natural ? Math.max(0.6, speed / own(0)) / seconds : Math.min(speed / stride, 1.7 / seconds);
    this.#phase = wrapPhase(this.#phase + rate * dt * (this.#backwards ? -1 : 1));
  }

  // --- Making the pose ------------------------------------------------------------------------

  #compose(dt: number): void {
    const pose = this.#pose;
    const ranges = this.detail === 0 ? ALL_BONES : MAIN_BONES;
    const gait: Gait = GAITS[this.#gait];
    clearPose(pose, ranges);
    if (this.#action) {
      const { clip, frame, mirrored } = this.#action;
      addClip(pose, clip, frame, 1, mirrored, ranges);
      this.#down = feetAt(clip, frame, mirrored);
    } else {
      const { idle, moves } = gait;
      let left = 1;
      let most = 0;
      this.#down = 3;
      this.#shares.forEach((share, i) => {
        const move = moves[i];
        if (share <= 0 || !move) return;
        left -= share;
        const clip = this.#clips.get(move.clip);
        const frame = this.#phase * clip.last;
        addClip(pose, clip, frame, share, false, ranges);
        if (share > most && share > 0.15) {
          most = share;
          this.#down = feetAt(clip, frame, false);
        }
      });
      if (left > 1e-3 && idle !== undefined) {
        const clip = this.#clips.get(idle);
        addClip(pose, clip, this.#idle % Math.max(1, clip.last), left, false, ranges);
      }
    }
    finishPose(pose, ranges);
    if (this.#layer) this.#over(pose, this.#layer.clip, this.#layer.frame, this.#layer.mirrored, this.#layer.mask);
    else if (!this.#action && gait.upper !== undefined) this.#over(pose, this.#clips.get(gait.upper), 0, false, 'upper');
    if (this.#added) this.#add(pose, this.#added);
    if (this.hips) this.rig.placeHips(pose, this.hips);
    this.override?.(pose);
    this.#inertia.apply(pose, dt, ranges);
  }

  /** Replaces some of the bones. The chest keeps the direction it has in the clip, whatever the hips do. */
  #over(pose: Pose, clip: Clip, frame: number, mirrored: boolean, mask: MaskName): void {
    const ranges = MASKS[mask];
    clearPose(added, ALL_BONES);
    addClip(added, clip, frame, 1, mirrored, ALL_BONES);
    finishPose(added, ALL_BONES);
    if (mask === 'upper') {
      multiply(work, 0, added.turns, 0, added.turns, SPINE * 4);
      // Half of the hips' own sway stays in the back, so that walking still shows.
      work.set(added.turns.subarray(0, 4), 4);
      lean(work, 4, pose.turns, 0, 0.35);
      multiply(work, 0, work, 4, added.turns, SPINE * 4);
      unturn(added.turns, SPINE * 4, pose.turns, 0, work, 0);
      normalize(added.turns, SPINE * 4);
    }
    copyBones(pose, added, ranges);
  }

  /** Puts a clip's movement since its first frame on top of the pose. */
  #add(pose: Pose, { clip, frame, mirrored, strength }: Playing): void {
    const ranges = MASKS.upper;
    clearPose(added, ranges);
    addClip(added, clip, frame, 1, mirrored, ranges);
    finishPose(added, ranges);
    clearPose(first, ranges);
    addClip(first, clip, 0, 1, mirrored, ranges);
    finishPose(first, ranges);
    const fade = strength * Math.min(1, (clip.last - frame) / 5);
    for (let r = 0; r < ranges.length; r += 2) {
      for (let i = (ranges[r] ?? 0) * 4; i < (ranges[r + 1] ?? 0) * 4; i += 4) {
        unturn(work, 0, first.turns, i, added.turns, i);
        work[4] = work[5] = work[6] = 0;
        work[7] = 1;
        lean(work, 4, work, 0, fade);
        multiply(pose.turns, i, pose.turns, i, work, 4);
      }
    }
  }

  // --- Corrections ----------------------------------------------------------------------------

  #correct(dt: number): void {
    const { rig } = this;
    // Landing bends the knees: a spring that pulls the hips back up.
    this.#dipSpeed += (-190 * this.#dip - 22 * this.#dipSpeed) * Math.min(dt, 1 / 30);
    this.#dip = clamp(this.#dip + this.#dipSpeed * Math.min(dt, 1 / 30), -0.35, 0.05);
    rig.shift[0] = Math.sin(this.#roll) * -rig.height * 0.6;
    // People at ease stand straighter than the clip. The feet stay down by themselves.
    const eased = this.#gait === 'none' && this.#state === 'gait' && this.#speed < 0.3 && this.detail < 2;
    this.#upright = smooth(this.#upright, eased ? 1 : 0, eased ? 4 : 9, dt);
    rig.shift[1] = this.#dip + this.#upright * UPRIGHT * rig.height;
    rig.shift[2] = 0;
    // Before the first frame there is nothing to change over from.
    const settles = this.#action?.clip.name === 'car-enter' && this.#action.frame > SETTLES;
    const reclines = this.mode === 'seat' && (this.#state === 'gait' || settles) ? 1 : 0;
    this.#reclined = dt > 0 ? smooth(this.#reclined, reclines, 7, dt) : reclines;
    if (this.#reclined > 1e-3) for (const [index, angle] of RECLINE) rig.addTurn(index, 1, 0, 0, angle * this.#reclined * (1 - this.#stretch));
    if (Math.abs(this.#roll) > 1e-3) rig.addTurn(0, 0, 0, 1, this.#roll);
    if (Math.abs(this.#tilt) > 1e-3) rig.addTurn(0, 1, 0, 0, -this.#tilt);
    if (this.#dip < -0.01) rig.addTurn(SPINE, 1, 0, 0, this.#dip * 0.9);

    const legs = this.#state === 'gait' ? this.#legs : 0;
    if (Math.abs(legs) > 1e-3) {
      rig.addTurn(0, 0, 1, 0, legs);
      for (const each of [SPINE, SPINE1, SPINE2]) rig.addTurn(each, 0, 1, 0, -legs / 3);
    }

    const { active, yaw, pitch } = this.aim;
    this.#aimed = smooth(this.#aimed, active ? 1 : 0, 14, dt);
    this.#aimYaw = active ? smooth(this.#aimYaw, clamp(yaw, -1.5, 1.5), 25, dt) : this.#aimYaw;
    this.#aimPitch = active ? smooth(this.#aimPitch, clamp(pitch, -1.2, 1.2), 25, dt) : this.#aimPitch;
    if (this.#aimed > 1e-3) {
      const [side, up] = [(this.#aimYaw * this.#aimed) / 3, (this.#aimPitch * this.#aimed) / 3];
      const [sin, cos] = [Math.sin(this.#aimYaw), Math.cos(this.#aimYaw)];
      for (const each of [SPINE, SPINE1, SPINE2]) {
        rig.addTurn(each, 0, 1, 0, side);
        rig.addTurn(each, cos, 0, -sin, up);
      }
    }
  }

  /** Brings the weapon exactly onto the line of aim, and the eyes with it, however the clip holds them. */
  #point(): void {
    const { rig } = this;
    const grip = this.stance === 'pistol' || this.stance === 'rifle' ? this.grip(this.stance) : undefined;
    if (!grip || this.#aimed < 0.01 || this.detail === 2 || this.#action || this.#layer) return;
    const flat = Math.cos(this.#aimPitch);
    const [x, y, z] = [-Math.sin(this.#aimYaw) * flat, Math.sin(this.#aimPitch), -Math.cos(this.#aimYaw) * flat];
    pointing(rig, grip, local);
    this.#swingTo(SPINE2, x, y, z, this.#aimed, 0.6);
    for (const [index, share] of EYES) {
      local.set(0, 0, -1).applyQuaternion(spin.fromArray(rig.turn, HEAD * 4));
      this.#swingTo(index, x, y, z, this.#aimed * share, 1.2);
    }
    // The eyes stay level, however the chest leans.
    local.set(1, 0, 0).applyQuaternion(spin.fromArray(rig.turn, HEAD * 4));
    this.#swingTo(HEAD, Math.cos(this.#aimYaw), 0, -Math.sin(this.#aimYaw), this.#aimed * 0.8, 0.5);
  }

  /** Turns a bone and all that hangs from it so that `local` comes to face (x, y, z), by at most `most` radians. */
  #swingTo(index: number, x: number, y: number, z: number, share: number, most: number): void {
    between(work, 0, local.x, local.y, local.z, x, y, z);
    work[4] = work[5] = work[6] = 0;
    work[7] = 1;
    const angle = 2 * Math.acos(Math.min(1, Math.abs(work[3] ?? 1)));
    lean(work, 4, work, 0, share * Math.min(1, most / Math.max(angle, 1e-4)));
    this.rig.swing(index, work, 4);
  }

  /** Turns the neck and head towards `lookAt`, as far as a neck goes. */
  #look(dt: number): void {
    const { rig, lookAt } = this;
    if (this.detail === 2 && !lookAt) return;
    let [yaw, pitch] = [0, 0];
    if (lookAt && this.#state !== 'action' && !this.aim.active) {
      spin.copy(this.object.quaternion).invert();
      local.copy(lookAt).sub(this.object.position).applyQuaternion(spin);
      const h = HEAD * 3;
      const [x, y, z] = [local.x - (rig.at[h] ?? 0), local.y - (rig.at[h + 1] ?? 0) - 0.08, local.z - (rig.at[h + 2] ?? 0)];
      yaw = Math.atan2(-x, -z);
      // Nobody can look behind themselves, and nobody tries for long.
      if (Math.abs(yaw) > 2) yaw = 0;
      else pitch = clamp(Math.atan2(y, Math.hypot(x, z)), -0.7, 0.6);
      yaw = clamp(yaw, -1.2, 1.2);
    }
    this.#lookYaw = smooth(this.#lookYaw, yaw, 7, dt);
    this.#lookPitch = smooth(this.#lookPitch, pitch, 7, dt);
    if (Math.abs(this.#lookYaw) + Math.abs(this.#lookPitch) < 0.01) return;
    const [sin, cos] = [Math.sin(this.#lookYaw), Math.cos(this.#lookYaw)];
    for (const [index, share] of LOOK) {
      rig.addTurn(index, 0, 1, 0, this.#lookYaw * share);
      rig.addTurn(index, cos, 0, -sin, this.#lookPitch * share);
      rig.place(this.#pose, index);
    }
  }

  #hold(dt: number): void {
    const { rig } = this;
    const holds = (this.stance === 'pistol' && !this.aim.active) || this.stance === 'rifle';
    this.#gripping = smooth(this.#gripping, holds && !this.#layer ? 1 : 0, 12, dt);
    if (this.#gripping > 0.5 && this.stance === 'pistol') this.#close(ARMS[1].hand);
    // Both hands are round a pistol that is aimed.
    if (this.stance === 'pistol' && this.#aimed > 0.5 && !this.#layer && !this.#action) this.#close(ARMS[0].hand, 0.7);
    if (this.grasps) this.#close(ARMS[1].hand);
    this.#listen(dt);
    LIMBS.forEach(({ upper, lower, foot }, side) => {
      const target = this.ankles[side];
      const share = smooth(this.#tread[side] ?? 0, target ? 1 : 0, 9, dt);
      this.#tread[side] = share;
      if (!target || share < 0.01) return;
      local.copy(target.position).sub(this.object.position).applyQuaternion(spin.copy(this.object.quaternion).invert());
      const f = foot * 3;
      const [x, y, z] = [rig.at[f] ?? 0, rig.at[f + 1] ?? 0, rig.at[f + 2] ?? 0];
      rig.reach(upper, lower, foot, x + (local.x - x) * share, y + (local.y - y) * share, z + (local.z - z) * share, splay(local.x), 1, -0.5);
    });
    if (this.stance === 'rifle' && !this.hands[1] && !this.#layer && !this.#action) this.#raise();
    if (this.support && this.stance === 'rifle' && !this.hands[0]) {
      this.#steady(this.support);
      if (this.#gripping > 0.5) this.#close(ARMS[0].hand, 0.65);
    }
    let short = -0.1;
    ARMS.forEach(({ upper, lower, hand }, side) => {
      const target = this.hands[side];
      const share = smooth(this.#reach[side] ?? 0, target ? 1 : 0, 12, dt);
      this.#reach[side] = share;
      if (!target || share < 0.01) return;
      spin.copy(this.object.quaternion).invert();
      local.copy(target.position).sub(this.object.position).applyQuaternion(spin);
      const { fist } = target;
      if (fist) {
        const own = (this.#fists[side] ??= fistOf(rig, side));
        holdRound(own, fist.along, fist.thumb, held).premultiply(spin);
        local.sub(knuckles.copy(own.middle).applyQuaternion(held));
      }
      const u = upper * 3;
      const far = Math.hypot(local.x - (rig.at[u] ?? 0), local.y - (rig.at[u + 1] ?? 0), local.z - (rig.at[u + 2] ?? 0));
      short = Math.max(short, far - (rig.length(lower) + rig.length(hand)) * 0.98);
      const h = hand * 3;
      const [x, y, z] = [rig.at[h] ?? 0, rig.at[h + 1] ?? 0, rig.at[h + 2] ?? 0];
      rig.reach(upper, lower, hand, x + (local.x - x) * share, y + (local.y - y) * share, z + (local.z - z) * share, side === 0 ? -0.5 : 0.5, -1, 0.5);
      if (target.rotation) held.multiplyQuaternions(spin, target.rotation);
      else if (!fist) {
        if (target.grip) this.#close(hand);
        return;
      }
      held.toArray(work, 0);
      for (let k = 0; k < 4; k++) work[4 + k] = rig.turn[hand * 4 + k] ?? 0;
      work[8] = work[9] = work[10] = 0;
      work[11] = 1;
      // From how the hand is to how it should be.
      work[12] = -(work[4] ?? 0);
      work[13] = -(work[5] ?? 0);
      work[14] = -(work[6] ?? 0);
      work[15] = work[7] ?? 1;
      multiply(work, 12, work, 0, work, 12);
      lean(work, 8, work, 12, share);
      rig.swing(hand, work, 8);
      if (target.grip) this.#close(hand);
    });
    // Those with short arms lean towards what they hold, until they can.
    this.#stretch = this.mode === 'seat' ? clamp(this.#stretch + short * 60 * Math.min(dt, 1 / 30), 0, 1) : 0;
  }

  /** Brings a phone to the ear: heads are not all where the clip's was. */
  #listen(dt: number): void {
    const { rig } = this;
    const caller = [this.#layer, this.#action].find((each) => each?.clip.name === 'phone-talk');
    this.#calling = smooth(this.#calling, caller ? 1 : 0, 8, dt);
    if (!caller || this.#calling < 0.01) return;
    const side = caller.mirrored ? -1 : 1;
    const { upper, lower, hand } = ARMS[caller.mirrored ? 0 : 1];
    const [h, m, e] = [hand * 3, (hand + PALM) * 3, HEAD * 3];
    local.set(EAR.x * side, EAR.y, EAR.z).applyQuaternion(spin.fromArray(rig.turn, HEAD * 4));
    const [x, y, z] = [rig.at[h] ?? 0, rig.at[h + 1] ?? 0, rig.at[h + 2] ?? 0];
    const [tx, ty, tz] = [0, 1, 2].map((k) => (rig.at[e + k] ?? 0) + local.getComponent(k) - ((rig.at[m + k] ?? 0) - (rig.at[h + k] ?? 0)) * 0.85) as [number, number, number];
    const share = this.#calling;
    rig.reach(upper, lower, hand, x + (tx - x) * share, y + (ty - y) * share, z + (tz - z) * share, side * 0.5, -1, 0);
    this.#close(hand, 0.35);
  }

  /** Brings a rifle that is aimed up to the cheek: the clips hold it at the armpit. */
  #raise(): void {
    const share = this.#aimed;
    if (share < 0.01) return;
    const { rig } = this;
    const { upper, lower, hand } = ARMS[1];
    const h = hand * 3;
    const [sin, cos] = [Math.sin(this.#aimYaw), Math.cos(this.#aimYaw)];
    const { side, up, ahead } = CHEEK;
    rig.reach(upper, lower, hand, (rig.at[h] ?? 0) + (cos * side - sin * ahead) * share, (rig.at[h + 1] ?? 0) + up * share, (rig.at[h + 2] ?? 0) - (sin * side + cos * ahead) * share, 0.8, -1, 0.3);
  }

  /** Puts the left hand on the rifle that the right one holds. */
  #steady(support: Vector3): void {
    const { rig } = this;
    const { upper, lower, hand } = ARMS[0];
    const grip = this.grip('rifle');
    const r = ARMS[1].hand * 3;
    local.copy(support).applyQuaternion(grip.quaternion).add(grip.position).applyQuaternion(spin.fromArray(rig.turn, ARMS[1].hand * 4));
    // The wrist is a palm's length behind what the hand holds.
    const [h, m] = [hand * 3, (hand + PALM) * 3];
    const [x, y, z] = [0, 1, 2].map((k) => (rig.at[r + k] ?? 0) + local.getComponent(k) - ((rig.at[m + k] ?? 0) - (rig.at[h + k] ?? 0)) * 0.85) as [number, number, number];
    const share = this.#gripping;
    const [fx, fy, fz] = [rig.at[h] ?? 0, rig.at[h + 1] ?? 0, rig.at[h + 2] ?? 0];
    rig.reach(upper, lower, hand, fx + (x - fx) * share, fy + (y - fy) * share, fz + (z - fz) * share, -0.5, -1, 0.5);
  }

  /** Closes the fingers of a hand as they are on the wheel in the driving clip. */
  #close(hand: number, share = 1): void {
    const clip = this.#clips.get('drive');
    clearPose(added, FINGERS);
    addClip(added, clip, 0, share, false, FINGERS);
    if (share < 1) for (let i = 3; i < added.turns.length; i += 4) added.turns[i] = (added.turns[i] ?? 0) + 1 - share;
    finishPose(added, FINGERS);
    for (let index = hand + 1; index <= hand + 15; index++) this.rig.place(added, index);
  }

  #moveSockets(): void {
    if (this.#sockets.size === 0) return;
    const { at, turn } = this.rig;
    for (const [index, socket] of this.#sockets) {
      local.set(at[index * 3] ?? 0, at[index * 3 + 1] ?? 0, at[index * 3 + 2] ?? 0);
      spin.fromArray(turn, index * 4);
      place.compose(local, spin, UNIT);
      socket.matrix.copy(place);
      socket.matrixWorldNeedsUpdate = true;
    }
  }
}

const UNIT = new Vector3(1, 1, 1);
/** In hips' heights. */
const UPRIGHT = 0.026;
/**
 * Radians by which each bone of someone who sits leans back, on top of what the bones below it do. The clip's driver
 * bends over the wheel; this puts the back against a seat that leans 20 degrees, with the head up and level.
 */
const RECLINE = [[SPINE, 0.1], [SPINE1, 0.21], [SPINE2, 0.14], [NECK, -0.24], [HEAD, -0.31]] as const;
/** The frame of `car-enter` at which they begin to lean back: the door is on its way shut. */
const SETTLES = 120;
/** The palm of a hand that holds a phone, from the joint of the head. Metres. */
const EAR = new Vector3(0.115, 0.065, -0.035);
const EYES = [[NECK, 0.4], [HEAD, 1]] as const;
const LOOK = [[NECK, 0.35], [HEAD, 0.65]] as const;
const wrapPhase = (phase: number): number => phase - Math.floor(phase);
const otherLeg = (index: number): number => (index < SPINE && index >= 5 ? index - 4 : index + 4);
const markOf = (clip: Clip, name: Mark['name']): number => clip.marks.find((mark) => mark.name === name)?.frame ?? 0;

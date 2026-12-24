/** Shows what the motor does: which clip belongs to it, and where the person must be drawn for that clip to fit. */
import { MathUtils, Vector3 } from 'three/webgpu';
import type { CharacterAnimator } from '../animation/animator.ts';
import { DRAUGHT, type Motor, turnBetween } from './motor.ts';
import type { Script } from './script.ts';

/** The feet in the ladder clip are this far above its origin. */
const LADDER_CLIP = 0.97;
/** Swimmers lie this far above the origin of their clip. Someone who treads water has it at the surface. */
const SWIM_CLIP = 0.78;
/** Metres a second at which the swimming clip has taken over from treading water. */
const SWIMMING = 0.33;
/** Frames of the `vault` clip: the hands go to the wall, the feet are on top, and the feet land. */
const VAULT = { reach: 8, hands: 11, top: 25, land: 38 } as const;
const FRAMES = 30;
/** Further round than this the head does not follow the camera, in radians. */
const LOOK = 1.2;

export class PlayerPose {
  /** Metres from the feet up to where the person is drawn. */
  offset = 0;
  readonly #motor: Motor;
  readonly #animator: CharacterAnimator;
  readonly #lookAt = new Vector3();
  #stage: 'none' | 'rising' | 'over' | 'standing' = 'none';
  #kneel = 0;

  constructor(motor: Motor, animator: CharacterAnimator) {
    this.#motor = motor;
    this.#animator = animator;
  }

  /** Call when a scripted movement begins. */
  begin(script: Script): void {
    const { kind } = script;
    if (kind === 'vault') {
      this.#animator.mode = 'air';
      this.#animator.play('vault', { from: VAULT.reach, to: VAULT.land + 6, rate: (VAULT.land - VAULT.reach) / FRAMES / script.duration, blend: 0.12 });
      this.#stage = 'over';
    } else if (kind === 'climb') {
      this.#animator.mode = 'air';
      if (script.rise > 0.08) {
        this.#animator.play('climb-up', { from: 4, rate: 1.4, blend: 0.12 });
        this.#stage = 'rising';
      } else this.#mount(script);
    }
  }

  end(): void {
    if (this.#stage === 'over' || this.#stage === 'rising') {
      this.#animator.stop('body');
      this.#animator.ease(0.25);
    }
    this.#stage = 'none';
  }

  #mount(script: Script): void {
    const seconds = (script.duration - script.rise) / 2;
    this.#animator.play('vault', { from: VAULT.hands, to: VAULT.top, rate: (VAULT.top - VAULT.hands) / FRAMES / seconds, hold: true, blend: 0.14 });
    this.#stage = 'over';
  }

  /** After each fixed step. */
  step(dt: number): void {
    const { mode, script, body, velocity } = this.#motor;
    if (mode === 'script' && (script.kind === 'vault' || script.kind === 'climb')) {
      this.offset = script.drawnHeight() - body.position.y;
      return;
    }
    let goal = 0;
    if (mode === 'ladder') goal = -LADDER_CLIP;
    else if (mode === 'script') goal = (script.kind === 'ladderTop') === script.time < script.duration * 0.4 ? -LADDER_CLIP : 0;
    else if (mode === 'swim') goal = DRAUGHT - SWIM_CLIP * Math.min(1, Math.hypot(velocity.x, velocity.z) / SWIMMING);
    this.offset += (goal - this.offset) * (1 - Math.exp(-dt * 11));
    if (Math.abs(this.offset - goal) < 0.002) this.offset = goal;
  }

  /** Once a frame, before the animation. `yaw` is where the camera looks. */
  update(dt: number, yaw: number, pitch: number): void {
    const [motor, animator] = [this.#motor, this.#animator];
    const { mode, script, velocity } = motor;
    animator.velocity.copy(velocity);
    animator.wantedSpeed = motor.wanted;
    animator.crouched = motor.crouched;
    this.#kneel = Math.max(0, this.#kneel - dt);
    if (mode === 'script') {
      animator.velocity.set(0, 0, 0);
      animator.wantedSpeed = 0;
      if (script.kind === 'climb') this.#climb(script);
      else if (script.kind !== 'vault') {
        const onLadder = (script.kind === 'ladderTop') === script.time < script.duration * 0.45;
        animator.mode = onLadder ? 'ladder' : 'ground';
        if (onLadder) animator.velocity.y = velocity.y;
      }
    } else {
      animator.mode = mode;
      // On the ground, going up a step is not a jump.
      if (mode === 'ground') animator.velocity.y = 0;
      if (this.#kneel > 0) animator.crouched = true;
      // Whoever wants to get on after a hard landing does not have to wait for the end of the clip.
      if (!motor.stunned && mode === 'ground' && motor.wanted > 0.3 && (animator.isPlaying('land-hard') || animator.isPlaying('land-roll'))) {
        animator.stop('body');
        animator.ease(0.35);
      }
    }
    const off = turnBetween(motor.heading, yaw);
    const looks = (mode === 'ground' || mode === 'swim') && Math.abs(off) < LOOK && !motor.stunned;
    animator.lookAt = looks ? this.#lookAt.copy(animator.object.position).add(this.#ahead(yaw, pitch)) : undefined;
  }

  #climb(script: Script): void {
    const animator = this.#animator;
    if (this.#stage === 'rising' && script.time >= script.rise) this.#mount(script);
    if (this.#stage === 'over' && script.time >= (script.rise + script.duration) / 2) {
      // On the edge with bent knees, and up from there.
      animator.stop('body');
      animator.ease(0.32);
      animator.mode = 'ground';
      this.#stage = 'standing';
      this.#kneel = 0.12;
    }
    if (this.#stage === 'standing') animator.crouched = true;
  }

  #ahead(yaw: number, pitch: number): Vector3 {
    const level = Math.cos(pitch) * 8;
    return ahead.set(-Math.sin(yaw) * level, 1.6 + MathUtils.clamp(Math.sin(pitch) * 8, -3, 4), -Math.cos(yaw) * level);
  }
}
const ahead = new Vector3();

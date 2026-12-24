/** Shows what the motor does: which clip belongs to it, and where the person must be drawn for that clip to fit. */
import { MathUtils, Vector3 } from 'three/webgpu';
import type { CharacterAnimator } from '../animation/animator.ts';
import type { Pose } from '../animation/pose.ts';
import { DRAUGHT, type Motor, turnBetween } from './motor.ts';
import { FEET_ABOVE, FOOTING, READY, type Script } from './script.ts';

/** The feet in the ladder clip are this far above its origin. */
const LADDER_CLIP = 0.97;
/** Swimmers lie this far above the origin of their clip. Someone who treads water has it at the surface. */
const SWIM_CLIP = 0.78;
/** Metres a second at which the swimming clip has taken over from treading water. */
const SWIMMING = 0.33;
/** Frames of the `vault` clip: the hands go to the wall, the feet are on top, and the feet land. */
const VAULT = { reach: 8, hands: 11, top: 22, land: 38 } as const;
const FRAMES = 30;
/** Further round than this the head does not follow the camera, in radians. */
const LOOK = 1.2;
/** Metres that someone who goes up a wall is kept away from it. */
const CLEAR_TOES = 0.1;
/** Climbers take hold of the edge this far to each side, in metres. */
const HOLD = 0.24;
/** Seconds into a climb at which the hands go to the edge, and seconds in which they come away from it. */
const [GRAB, LET_GO] = [0.08, 0.3];
/** Where the hands of someone who stands up from a crouch are, in metres to the side, up and ahead. */
const [BESIDE, KNEES, AHEAD] = [0.27, 0.62, 0.2];

export class PlayerPose {
  /** Metres from the feet up to where the person is drawn. */
  offset = 0;
  readonly #motor: Motor;
  readonly #animator: CharacterAnimator;
  readonly #lookAt = new Vector3();
  #stage: 'none' | 'rising' | 'over' | 'standing' = 'none';
  #kneel = 0;
  /** Metres that the person is drawn higher and the clip lower, see `#climb`. */
  #lift = 0;
  readonly #lower = (pose: Pose): void => {
    pose.hips[1] = (pose.hips[1] ?? 0) - this.#lift / this.#animator.rig.height;
  };
  readonly #holds = [{ position: new Vector3() }, { position: new Vector3() }] as const;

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
    this.#animator.override = undefined;
    this.#animator.hands[0] = this.#animator.hands[1] = undefined;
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
      animator.mode = mode === 'ground' && motor.braced ? 'cover' : mode;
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
    const looks = (mode === 'ground' || mode === 'swim') && Math.abs(off) < LOOK && !motor.stunned && !motor.braced;
    animator.lookAt = looks ? this.#lookAt.copy(animator.object.position).add(this.#ahead(yaw, pitch)) : undefined;
  }

  #climb(script: Script): void {
    const animator = this.#animator;
    if (this.#stage === 'rising' && script.time >= script.rise) this.#mount(script);
    const { position } = animator.object;
    // The climbing clip pushes with toes that would be in the wall.
    const back = CLEAR_TOES * Math.min(1, script.time / 0.05) * MathUtils.clamp(1 - (script.time - script.rise) / 0.15, 0, 1);
    position.x += Math.sin(script.heading) * back;
    position.z += Math.cos(script.heading) * back;
    // The clip has the feet on the ledge far above its origin, and standing up has them at zero. The place that the
    // person is drawn at moves up to the ledge before that, and the hips go down as much, so that nothing shows.
    if (this.#stage === 'over') {
      this.#lift = FEET_ABOVE * MathUtils.clamp((script.time - script.mounted + READY) / (READY - 0.04), 0, 1);
      position.y += this.#lift;
      animator.override = this.#lower;
    }
    if (this.#stage === 'over' && script.time >= script.mounted) {
      // On the edge with bent knees, and up from there.
      animator.stop('body');
      animator.ease(0.32);
      animator.mode = 'ground';
      this.#stage = 'standing';
      this.#kneel = 0.12;
      animator.override = undefined;
    }
    if (this.#stage === 'standing') {
      animator.crouched = true;
      position.y = script.to.y;
    }
    if (script.time >= GRAB && !script.low) this.#holdOn(script);
  }

  /** Both hands on the edge, until the feet are up. */
  #holdOn(script: Script): void {
    const { heading, to, top } = script;
    const [aheadX, aheadZ] = [-Math.sin(heading), -Math.cos(heading)];
    const { position } = this.#animator.object;
    const away = MathUtils.smoothstep(script.time, script.mounted, script.mounted + LET_GO);
    this.#holds.forEach((hold, i) => {
      const side = i === 0 ? -1 : 1;
      hold.position.set(to.x - aheadX * FOOTING - aheadZ * side * HOLD, top + 0.02, to.z - aheadZ * FOOTING + aheadX * side * HOLD);
      free.set(position.x + aheadX * AHEAD - aheadZ * side * BESIDE, position.y + KNEES, position.z + aheadZ * AHEAD + aheadX * side * BESIDE);
      hold.position.lerp(free, away);
      this.#animator.hands[i] = away < 1 ? hold : undefined;
    });
  }

  #ahead(yaw: number, pitch: number): Vector3 {
    const level = Math.cos(pitch) * 8;
    return ahead.set(-Math.sin(yaw) * level, 1.6 + MathUtils.clamp(Math.sin(pitch) * 8, -3, 4), -Math.cos(yaw) * level);
  }
}
const ahead = new Vector3();
const free = new Vector3();

import { readFileSync } from 'node:fs';
import { Group, Quaternion, Vector3 } from 'three/webgpu';
import { CharacterAnimator } from '../../../src/characters/animation/animator.ts';
import { ClipLibrary, unpack } from '../../../src/characters/animation/clips.ts';
import { bone } from '../../../src/characters/animation/pose.ts';
import type { KitName } from '../../../src/characters/appearance/kit.ts';
import { createSkeleton } from '../../../src/characters/appearance/skeleton.ts';

const read = (name: string): ArrayBuffer => {
  const data = readFileSync(new URL(`../../../assets/animation/${name}.bin`, import.meta.url));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
};
export const clips = new ClipLibrary(['mixamo', 'quaternius'].flatMap((name) => unpack(read(name))));

export const STEP = 1 / 60;
const UP = new Vector3(0, 1, 0);

/** A character who moves as told, as the player or a pedestrian would be moved. */
export class Walker {
  readonly object = new Group();
  readonly animator: CharacterAnimator;
  heading = 0;

  /** `soles` is how thick those of the shoes are, which lift their wearer. */
  constructor(kit: KitName = 'male', body = 0, seed = 0, soles = 0) {
    const skeleton = createSkeleton(kit, body);
    const [hips] = skeleton.bones;
    if (hips) hips.position.y += soles;
    if (hips) this.object.add(hips);
    this.animator = new CharacterAnimator({ object: this.object, skeleton }, clips, seed);
  }

  /** One frame at this speed, straight ahead unless `side` says otherwise. */
  step(speed: number, side = 0, dt = STEP): void {
    const { animator, object } = this;
    object.quaternion.setFromAxisAngle(UP, this.heading);
    animator.velocity.set(side, animator.velocity.y, -speed).applyAxisAngle(UP, this.heading);
    object.position.addScaledVector(animator.velocity, dt);
    animator.update(dt);
    if (animator.moves) {
      const { x, z, turn } = animator.motion;
      object.position.add(new Vector3(x, 0, z).applyAxisAngle(UP, this.heading));
      this.heading += turn;
    }
  }

  run(seconds: number, speed: number, each?: () => void): void {
    for (let t = 0; t < seconds; t += STEP) {
      this.step(speed);
      each?.();
    }
  }

  /** Where a point fixed to a bone is in the world. */
  at(name: string, offset = new Vector3()): Vector3 {
    const { rig } = this.animator;
    const index = bone(name);
    return offset
      .clone()
      .applyQuaternion(new Quaternion().fromArray(rig.turn, index * 4))
      .add(new Vector3().fromArray(rig.at, index * 3))
      .applyQuaternion(this.object.quaternion)
      .add(this.object.position);
  }

  /** The ball and the heel of a foot, on the sole. */
  soles(side: 'Left' | 'Right'): { ball: Vector3; heel: Vector3 } {
    const { rig } = this.animator;
    const foot = bone(`${side}Foot`);
    const ball = bone(`${side}ToeBase`);
    const turn = new Quaternion().fromArray(rig.turn, foot * 4);
    const place = (index: number, offset: Vector3): Vector3 =>
      offset.applyQuaternion(turn).add(new Vector3().fromArray(rig.at, index * 3)).applyQuaternion(this.object.quaternion).add(this.object.position);
    return { ball: place(ball, new Vector3(0, -rig.rest(ball), 0)), heel: place(foot, new Vector3(0, -rig.rest(foot), 0.05)) };
  }
}

/**
 * How far a foot slides in each step, in metres: the furthest that the heel or the ball gets from where it
 * touched the ground, for as long as it bears weight. Judged from the pose alone, not from what the clip says.
 */
export class SlideMeter {
  readonly slides: number[] = [];
  readonly #walker: Walker;
  readonly #open = new Map<string, { from: Vector3; most: number; frames: number }>();
  /** Metres above the ground at which a part of the sole counts as touching it. */
  readonly #touch: number;

  constructor(walker: Walker, touch = 0.012) {
    this.#walker = walker;
    this.#touch = touch;
  }

  look(ground = 0): void {
    for (const side of ['Left', 'Right'] as const) {
      const { ball, heel } = this.#walker.soles(side);
      const parts = { ball, heel };
      const lower = ball.y < heel.y ? 'ball' : 'heel';
      for (const part of ['ball', 'heel'] as const) {
        const key = `${side} ${part}`;
        const open = this.#open.get(key);
        const at = parts[part];
        // While both touch, only the one that bears more weight has to stay put.
        if (at.y - ground < this.#touch && (part === lower || Math.abs(ball.y - heel.y) < 0.006)) {
          if (!open) this.#open.set(key, { from: at.clone(), most: 0, frames: 1 });
          else {
            open.most = Math.max(open.most, Math.hypot(at.x - open.from.x, at.z - open.from.z));
            open.frames++;
          }
        } else if (open) {
          if (open.frames > 3) this.slides.push(open.most);
          this.#open.delete(key);
        }
      }
    }
  }
}

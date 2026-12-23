/** The shared skeleton. At rest no bone is turned, so a pose is only a rotation per bone. */
import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from 'three/webgpu';
import poseData from '../../../assets/characters/poses.json' with { type: 'json' };
import { BONES, KITS, type KitName, PARENTS } from './kit.ts';

export interface Pose {
  /** How far the hips move, in units of their height. */
  hips: readonly number[];
  /** One quaternion per bone, relative to its parent. */
  turns: readonly number[];
}

export type PoseName = keyof typeof poseData.poses;
/** Key poses for reviews, tests and the far crowd. Each is one frame, or evenly spaced frames of a cycle. */
export const POSES: Readonly<Record<PoseName, Pose[]>> = poseData.poses;
/** For moving clips over: the game's bone for each bone of Quaternius' animation library. */
export const QUATERNIUS: Readonly<Record<string, string>> = poseData.quaternius;
export const HIPS = BONES.indexOf('Hips');

export function createSkeleton(kit: KitName, body: number): Skeleton {
  const joints = KITS[kit].joints[body];
  if (!joints) throw new Error(`the ${kit} kit has no body ${String(body)}`);
  const at = (i: number): Vector3 => new Vector3(...(joints[i] ?? [0, 0, 0]));
  const bones = BONES.map((name, i) => {
    const bone = new Bone();
    bone.name = name;
    const parent = PARENTS[i] ?? -1;
    bone.position.copy(at(i));
    if (parent >= 0) bone.position.sub(at(parent));
    return bone;
  });
  bones.forEach((bone, i) => bones[PARENTS[i] ?? -1]?.add(bone));
  return new Skeleton(
    bones,
    joints.map((_, i) => {
      const { x, y, z } = at(i);
      return new Matrix4().makeTranslation(-x, -y, -z);
    }),
  );
}

const from = new Quaternion();
const to = new Quaternion();

/** Puts a skeleton in a pose, or part of the way from one pose to another. */
export function applyPose(skeleton: Skeleton, rest: Vector3, pose: Pose, next: Pose = pose, share = 0): void {
  skeleton.bones.forEach((bone, i) => {
    from.fromArray(pose.turns, i * 4);
    if (share > 0) from.slerp(to.fromArray(next.turns, i * 4), share);
    bone.quaternion.copy(from);
  });
  const hips = skeleton.bones[HIPS];
  if (!hips) return;
  const move = (axis: number): number => {
    const [a, b] = [pose.hips[axis] ?? 0, next.hips[axis] ?? 0];
    return (a + (b - a) * share) * rest.y;
  };
  hips.position.set(rest.x + move(0), rest.y + move(1), rest.z + move(2));
}

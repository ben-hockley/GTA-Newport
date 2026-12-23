/** How things lie in the right hand. */
import { Object3D, Quaternion, type Skeleton, Vector3 } from 'three/webgpu';
import { addClip, type ClipLibrary } from './clips.ts';
import type { ClipName } from './names.ts';
import { ALL_BONES, bone, clearPose, createPose, finishPose } from './pose.ts';
import { Rig } from './rig.ts';

/**
 * `pistol` and `rifle` lie so that -z is the barrel and +y is up when the character aims. In `palm`, -z goes
 * along the fingers and +y comes out at the thumb, which suits a phone, a bat or a cup.
 */
export type GripName = 'pistol' | 'rifle' | 'palm';

const AIMED = { pistol: 'pistol-idle', rifle: 'rifle-aim' } as const satisfies Record<string, ClipName>;
const [HAND, MIDDLE, INDEX, PINKY] = [bone('RightHand'), bone('RightHandMiddle1'), bone('RightHandIndex1'), bone('RightHandPinky1')];
/** Metres from the bones of the hand to the middle of what it holds. */
const DEPTH = 0.035;

/** Places an object relative to the right hand. The origin is in the middle of the fist. */
export function placeGrip(object: Object3D, name: GripName, skeleton: Skeleton, clips: ClipLibrary): void {
  const { joints, turn, solve } = createHand(skeleton, name === 'palm' ? undefined : AIMED[name], clips);
  const at = (index: number): Vector3 => new Vector3().fromArray(joints, index * 3).sub(new Vector3().fromArray(joints, HAND * 3));
  const along = at(MIDDLE).normalize();
  const thumb = at(INDEX).sub(at(PINKY)).normalize();
  const palm = thumb.clone().cross(along).normalize();
  thumb.crossVectors(along, palm).normalize();
  object.position.copy(at(MIDDLE)).multiplyScalar(0.85).addScaledVector(palm, DEPTH);
  if (solve) object.quaternion.fromArray(turn, HAND * 4).invert();
  else object.quaternion.setFromRotationMatrix(object.matrix.makeBasis(palm.negate(), thumb, along.negate()));
  object.updateMatrix();
}

function createHand(skeleton: Skeleton, clip: ClipName | undefined, clips: ClipLibrary): { joints: Float32Array; turn: Float32Array; solve: boolean } {
  const rig = new Rig(skeleton);
  if (clip) {
    const pose = createPose();
    clearPose(pose, ALL_BONES);
    addClip(pose, clips.get(clip), 0, 1, false, ALL_BONES);
    finishPose(pose, ALL_BONES);
    rig.solve(pose);
  }
  return { joints: rig.joints, turn: rig.turn, solve: clip !== undefined };
}

/** Which way a thing held by the hand points, in the character's space. */
export function pointing(rig: Rig, grip: Object3D, out: Vector3): Vector3 {
  return out.set(0, 0, -1).applyQuaternion(grip.quaternion).applyQuaternion(spin.fromArray(rig.turn, HAND * 4));
}

const spin = new Quaternion();

/** Moves a pose from a source skeleton onto the game's. `docs/characters.md` explains the steps. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Quaternion, Vector3 } from 'three';
import { ROOT } from '../assets/manifest.ts';
import type { Figure } from './source.ts';

export interface Rest {
  bones: string[];
  parents: number[];
  /** Of the average man, in metres. */
  joints: Vector3[];
}

export function readRest(): Rest {
  const { bones, parents, kits } = JSON.parse(readFileSync(path.join(ROOT, 'assets/characters/kit.json'), 'utf8')) as {
    bones: string[];
    parents: number[];
    kits: { male: { joints: [number, number, number][][] } };
  };
  return { bones, parents, joints: (kits.male.joints[0] ?? []).map((at) => new Vector3(...at)) };
}

export interface Frame {
  /** In units of the hips' height, from where they rest. */
  hips: Vector3;
  /** Relative to the parent. */
  turns: Quaternion[];
}

/** Bones that keep the character's own posture, instead of being turned to point as the source's do. */
const KEEP = /^(Hips|Spine|Neck|Head$|.*Shoulder|.*Foot|.*Toe)/;
/** Sources face +z and the game faces -z. */
const HALF_TURN = new Quaternion(0, 1, 0, 0);
const BACK = HALF_TURN.clone().invert();

function get(figure: Figure, name: string): { at: Vector3; turn: Quaternion } {
  const found = figure.get(name);
  if (!found) throw new Error(`the source has no ${name}`);
  return found;
}

export function retarget(source: Figure, sourceRest: Figure, rest: Rest): Frame {
  const { bones, parents, joints } = rest;
  /** How far the source's bone is turned from its rest, in the game's axes. */
  const turned = (name: string): Quaternion =>
    get(source, name).turn.clone().multiply(get(sourceRest, name).turn.clone().invert()).premultiply(HALF_TURN).multiply(BACK);

  const worlds: Quaternion[] = [];
  const turns = bones.map((name, i) => {
    const turn = turned(name);
    if (!KEEP.test(name)) {
      const child = parents.findIndex((parent, j) => parent === i && (!name.endsWith('Hand') || bones[j]?.includes('Middle')));
      const next = bones[child];
      const [here, there] = [joints[i], joints[child]];
      if (next !== undefined && here && there) {
        const wanted = get(sourceRest, next).at.clone().sub(get(sourceRest, name).at).applyQuaternion(HALF_TURN).normalize();
        turn.multiply(new Quaternion().setFromUnitVectors(there.clone().sub(here).normalize(), wanted));
      } else {
        // A fingertip has nothing to point at, so it follows the joint before it.
        const before = parents[i] ?? 0;
        const own = worlds[before];
        if (own) turn.multiply(turned(bones[before] ?? '').invert().multiply(own));
      }
    }
    worlds.push(turn);
    const parent = worlds[parents[i] ?? -1];
    return (parent ? parent.clone().invert().multiply(turn) : turn.clone()).normalize();
  });
  const still = get(sourceRest, 'Hips').at;
  return { hips: get(source, 'Hips').at.clone().sub(still).applyQuaternion(HALF_TURN).divideScalar(still.y), turns };
}

/** Where every bone is, in metres, on the average man. */
export function place(frame: Frame, { parents, joints }: Rest): { at: Vector3[]; turn: Quaternion[] } {
  const at: Vector3[] = [];
  const turn: Quaternion[] = [];
  joints.forEach((joint, i) => {
    const parent = parents[i] ?? -1;
    const [above, from, own] = [turn[parent], at[parent], frame.turns[i] ?? new Quaternion()];
    const origin = joints[parent];
    if (above && from && origin) {
      turn.push(above.clone().multiply(own));
      at.push(joint.clone().sub(origin).applyQuaternion(above).add(from));
    } else {
      turn.push(own.clone());
      at.push(joint.clone().addScaledVector(frame.hips, joint.y));
    }
  });
  return { at, turn };
}

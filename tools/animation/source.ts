/** Reads clips from Mixamo's FBX files and Quaternius' GLB files as world rotations and positions per bone. */
import { readFileSync } from 'node:fs';
import type { Animation, AnimationSampler, Document, Node } from '@gltf-transform/core';
import { AnimationMixer, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import poses from '../../assets/characters/poses.json' with { type: 'json' };
import { createIo } from '../assets/model.ts';

/** Where a bone is and how it is turned, in the source's own space. */
export interface Placed {
  at: Vector3;
  turn: Quaternion;
}
/** By the game's bone names. */
export type Figure = ReadonlyMap<string, Placed>;

export interface SourceClip {
  seconds: number;
  /** The pose in which the skeleton was built. */
  rest: Figure;
  /** Seconds from the start. */
  at(time: number): Figure;
}

function placed(matrix: Matrix4): Placed {
  const [at, turn] = [new Vector3(), new Quaternion()];
  matrix.decompose(at, turn, new Vector3());
  return { at, turn };
}

export function readMixamo(file: string): SourceClip {
  const data = readFileSync(file);
  const root = new FBXLoader().parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  const bones = new Map<string, Object3D>();
  root.traverse((object) => {
    if (object.name.startsWith('mixamorig')) bones.set(object.name.replace(/^mixamorig:?/, ''), object);
  });
  const read = (): Figure => {
    root.updateMatrixWorld(true);
    return new Map([...bones].map(([name, bone]) => [name, placed(bone.matrixWorld)]));
  };
  const rest = read();
  // Some files hold a second, empty take.
  const clip = root.animations.toSorted((a, b) => b.tracks.length - a.tracks.length)[0];
  if (!clip) throw new Error(`${file} has no animation`);
  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).play();
  return {
    seconds: clip.duration,
    rest,
    at(time) {
      // The mixer would wrap round to the start at the very end.
      mixer.setTime(Math.min(Math.max(time, 0), clip.duration - 1e-5));
      return read();
    },
  };
}

const QUATERNIUS = poses.quaternius as Readonly<Record<string, string>>;

function valueAt(sampler: AnimationSampler, time: number): number[] {
  const input = (sampler.getInput()?.getArray() as Float32Array | null | undefined) ?? new Float32Array(1);
  const output = sampler.getOutput();
  if (!output) throw new Error('an animation has no values');
  let next = 0;
  while (next < input.length - 1 && (input[next] ?? 0) < time) next++;
  const before = Math.max(0, next - 1);
  const [t0, t1] = [input[before] ?? 0, input[next] ?? 0];
  const share = t1 > t0 ? Math.min(1, Math.max(0, (time - t0) / (t1 - t0))) : 0;
  const a: number[] = output.getElement(before, []);
  const b: number[] = output.getElement(next, []);
  if (a.length === 4) return new Quaternion().fromArray(a).slerp(new Quaternion().fromArray(b), share).toArray();
  return a.map((value, i) => value + ((b[i] ?? 0) - value) * share);
}

function worldAt(animation: Animation, time: number): (node: Node) => Matrix4 {
  const moved = new Map<Node, Partial<Record<string, number[]>>>();
  for (const channel of animation.listChannels()) {
    const [node, sampler] = [channel.getTargetNode(), channel.getSampler()];
    if (!node || !sampler) continue;
    moved.set(node, { ...moved.get(node), [channel.getTargetPath() ?? '']: valueAt(sampler, time) });
  }
  const done = new Map<Node, Matrix4>();
  const world = (node: Node): Matrix4 => {
    const known = done.get(node);
    if (known) return known;
    const values = moved.get(node);
    const matrix = new Matrix4().compose(
      new Vector3().fromArray(values?.translation ?? node.getTranslation()),
      new Quaternion().fromArray(values?.rotation ?? node.getRotation()),
      new Vector3().fromArray(values?.scale ?? node.getScale()),
    );
    const parent = node.getParentNode();
    if (parent) matrix.premultiply(world(parent));
    done.set(node, matrix);
    return matrix;
  };
  return world;
}

export async function readLibrary(file: string): Promise<Document> {
  return (await createIo()).read(file);
}

export function readQuaternius(library: Document, name: string): SourceClip {
  const animation = library.getRoot().listAnimations().find((each) => each.getName() === name);
  const skin = library.getRoot().listSkins()[0];
  if (!animation || !skin) throw new Error(`the library has no ${name}`);
  const joints = skin.listJoints().flatMap((joint, i) => {
    const bone = QUATERNIUS[joint.getName()];
    return bone === undefined ? [] : [{ joint, bone, i }];
  });
  const inverses = skin.getInverseBindMatrices();
  return {
    seconds: Math.max(...animation.listSamplers().map((sampler) => sampler.getInput()?.getMax([])[0] ?? 0)),
    rest: new Map(joints.map(({ bone, i }) => [bone, placed(new Matrix4().fromArray(inverses?.getElement(i, []) ?? []).invert())])),
    at(time) {
      const world = worldAt(animation, time);
      return new Map(joints.map(({ joint, bone }) => [bone, placed(world(joint))]));
    },
  };
}

/**
 * node tools/blender/characters/poses.ts <UAL1_Standard.glb> <UAL2_Standard.glb>
 *
 * Samples key poses from Quaternius' Universal Animation Library (CC0) onto the game's skeleton and writes
 * assets/characters/poses.json. The review page, the tests and the far crowd use them. Real animation (#20)
 * can move whole clips over in the same way: see `docs/characters.md`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Animation, AnimationSampler, Document, Node } from '@gltf-transform/core';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { ROOT } from '../../assets/manifest.ts';
import { createIo } from '../../assets/model.ts';

const OUT = path.join(ROOT, 'assets/characters');

interface Clip {
  library: 0 | 1;
  clip: string;
  /** How many frames to take, evenly over the clip's length. */
  frames?: number;
  /** Where to start, as a share of the length. */
  start?: number;
  /** Straightens the legs, because the library's people stand as if they were about to fight. */
  legs?: number;
  /** Straightens the back, which the library bends for the same reason. */
  back?: number;
  /** Opens the fists. */
  hands?: number;
}

const calm = { legs: 0.85, back: 0.7, hands: 0.6 };
const CLIPS: Record<string, Clip> = {
  idle: { library: 0, clip: 'Idle_Loop', ...calm },
  walk: { library: 0, clip: 'Walk_Loop', frames: 8, back: 0.55, hands: 0.6 },
  run: { library: 0, clip: 'Jog_Fwd_Loop', frames: 8, back: 0.35, hands: 0.2 },
  sit: { library: 0, clip: 'Sitting_Idle_Loop', back: 0.5, hands: 0.6 },
  drive: { library: 0, clip: 'Driving_Loop' },
  aim: { library: 0, clip: 'Pistol_Aim_Neutral' },
  talk: { library: 0, clip: 'Idle_Talking_Loop', start: 0.4, ...calm },
  phone: { library: 1, clip: 'Idle_TalkingPhone_Loop', start: 0.3, ...calm, hands: 0 },
  folded: { library: 1, clip: 'Idle_FoldArms_Loop', start: 0.3, ...calm, hands: 0.2 },
};
/** Radians below level that people look, whatever their back does. */
const GAZE = 0.05;

/** The game's bone for each bone of the library. */
export const QUATERNIUS: Record<string, string> = Object.fromEntries([
  ['pelvis', 'Hips'],
  ['spine_01', 'Spine'],
  ['spine_02', 'Spine1'],
  ['spine_03', 'Spine2'],
  ['neck_01', 'Neck'],
  ['Head', 'Head'],
  ...(['Left', 'Right'] as const).flatMap((side) => {
    const s = side === 'Left' ? 'l' : 'r';
    return [
      [`clavicle_${s}`, `${side}Shoulder`],
      [`upperarm_${s}`, `${side}Arm`],
      [`lowerarm_${s}`, `${side}ForeArm`],
      [`hand_${s}`, `${side}Hand`],
      [`thigh_${s}`, `${side}UpLeg`],
      [`calf_${s}`, `${side}Leg`],
      [`foot_${s}`, `${side}Foot`],
      [`ball_${s}`, `${side}ToeBase`],
      ...['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((finger) =>
        [1, 2, 3].map((n) => [`${finger.toLowerCase()}_0${String(n)}_${s}`, `${side}Hand${finger}${String(n)}`]),
      ),
    ];
  }),
]) as Record<string, string>;

/** Bones that keep the character's own posture, instead of being turned to point as the source's do. */
const KEEP = /^(Hips|Spine|Neck|Head$|.*Shoulder|.*Foot|.*Toe)/;
/** The library faces +z and the game faces -z. */
const HALF_TURN = new Quaternion(0, 1, 0, 0);

interface Rest {
  bones: string[];
  parents: number[];
  joints: Vector3[];
}

function readRest(): Rest {
  const { bones, parents, kits } = JSON.parse(readFileSync(path.join(OUT, 'kit.json'), 'utf8')) as {
    bones: string[];
    parents: number[];
    kits: { male: { joints: [number, number, number][][] } };
  };
  return { bones, parents, joints: (kits.male.joints[0] ?? []).map((at) => new Vector3(...at)) };
}

function valueAt(sampler: AnimationSampler, time: number): number[] {
  const input = [...((sampler.getInput()?.getArray() as Float32Array | null | undefined) ?? [])];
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

/** World matrices of all nodes at a moment of a clip. */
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

const turnOf = (matrix: Matrix4): Quaternion => {
  const turn = new Quaternion();
  matrix.decompose(new Vector3(), turn, new Vector3());
  return turn;
};
const placeOf = (matrix: Matrix4): Vector3 => new Vector3().setFromMatrixPosition(matrix);

/** Every bone's local rotation, and how far the hips move in units of their height. */
function retarget(document: Document, clip: string, share: number, rest: Rest): { hips: number[]; turns: number[] } {
  const root = document.getRoot();
  const animation = root.listAnimations().find((each) => each.getName() === clip);
  const skin = root.listSkins()[0];
  if (!animation || !skin) throw new Error(`no clip ${clip}`);
  const length = Math.max(...animation.listSamplers().map((sampler) => sampler.getInput()?.getMax([])[0] ?? 0));
  const world = worldAt(animation, length * share);

  const bind = new Map<string, Matrix4>();
  const posed = new Map<string, Matrix4>();
  skin.listJoints().forEach((joint, i) => {
    const name = QUATERNIUS[joint.getName()];
    if (!name) return;
    const inverse = skin.getInverseBindMatrices()?.getElement(i, []) ?? [];
    bind.set(name, new Matrix4().fromArray(inverse).invert());
    posed.set(name, world(joint));
  });

  const worlds: Quaternion[] = [];
  const turns: number[] = [];
  rest.bones.forEach((name, i) => {
    const [from, to] = [bind.get(name), posed.get(name)];
    if (!from || !to) throw new Error(`the library has no ${name}`);
    const turn = turnOf(to).multiply(turnOf(from).invert());
    turn.premultiply(HALF_TURN).multiply(HALF_TURN.clone().invert());
    const child = rest.parents.findIndex((parent, j) => parent === i && (!name.endsWith('Hand') || rest.bones[j]?.includes('Middle')));
    const next = bind.get(rest.bones[child] ?? '');
    const [here, there] = [rest.joints[i], rest.joints[child]];
    if (!KEEP.test(name) && next && here && there) {
      const wanted = placeOf(next).sub(placeOf(from)).applyQuaternion(HALF_TURN).normalize();
      turn.multiply(new Quaternion().setFromUnitVectors(there.clone().sub(here).normalize(), wanted));
    } else if (!KEEP.test(name)) {
      // A fingertip has nothing to point at, so it follows the joint before it.
      const before = rest.parents[i] ?? 0;
      const own = worlds[before];
      const source = bind.get(rest.bones[before] ?? '');
      const sourcePosed = posed.get(rest.bones[before] ?? '');
      if (own && source && sourcePosed) {
        const parentTurn = turnOf(sourcePosed).multiply(turnOf(source).invert());
        parentTurn.premultiply(HALF_TURN).multiply(HALF_TURN.clone().invert());
        turn.multiply(parentTurn.invert().multiply(own));
      }
    }
    worlds.push(turn);
    const parent = worlds[rest.parents[i] ?? -1];
    turns.push(...(parent ? parent.clone().invert().multiply(turn) : turn.clone()).normalize().toArray());
  });

  const [from, to] = [bind.get('Hips'), posed.get('Hips')];
  if (!from || !to) throw new Error('the library has no hips');
  const height = placeOf(from).y;
  const hips = placeOf(to).sub(placeOf(from)).applyQuaternion(HALF_TURN).divideScalar(height);
  return { hips: hips.toArray(), turns };
}

/** Adjusts a pose in place, moving some bones part of the way back to standing straight. */
function relax(turns: number[], straight: readonly number[], { legs = 0, back = 0, hands = 0 }: Clip, rest: Rest): void {
  const worlds: Quaternion[] = [];
  rest.bones.forEach((bone, i) => {
    const turn = new Quaternion().fromArray(turns, i * 4);
    const parent = worlds[rest.parents[i] ?? -1];
    if (/Leg|Foot|Toe|Hips/.test(bone)) turn.slerp(new Quaternion().fromArray(straight, i * 4), legs);
    else if (/Spine|Neck/.test(bone)) turn.slerp(new Quaternion(), back);
    else if (/Hand./.test(bone)) turn.slerp(new Quaternion(), hands);
    const world = parent ? parent.clone().multiply(turn) : turn.clone();
    if (bone === 'Head') {
      const ahead = new Vector3(0, 0, -1).applyQuaternion(world);
      const level = new Vector3(ahead.x, 0, ahead.z).normalize().multiplyScalar(Math.cos(GAZE)).setY(-Math.sin(GAZE));
      world.premultiply(new Quaternion().setFromUnitVectors(ahead, level));
      if (parent) turn.copy(parent).invert().multiply(world);
    }
    worlds.push(world);
    turn.normalize().toArray(turns, i * 4);
  });
}

const round = (value: number): number => Math.round(value * 1e4) / 1e4;

if (import.meta.main) {
  const files = process.argv.slice(2);
  if (files.length !== 2) throw new Error('give the paths of UAL1_Standard.glb and UAL2_Standard.glb');
  const io = await createIo();
  const libraries = await Promise.all(files.map(async (file) => io.read(file)));
  const rest = readRest();
  const poses = Object.fromEntries(
    Object.entries(CLIPS).map(([name, clip]) => {
      const document = libraries[clip.library];
      if (!document) throw new Error('missing library');
      const straight = retarget(document, 'A_TPose', 0, rest).turns;
      const { frames = 1, start = 0, legs = 0 } = clip;
      return [
        name,
        Array.from({ length: frames }, (_, i) => {
          const { hips, turns } = retarget(document, clip.clip, start + i / frames, rest);
          relax(turns, straight, clip, rest);
          return { hips: hips.map((value) => round(value * (1 - legs))), turns: turns.map(round) };
        }),
      ];
    }),
  );
  writeFileSync(path.join(OUT, 'poses.json'), `${JSON.stringify({ quaternius: QUATERNIUS, poses })}\n`);
}

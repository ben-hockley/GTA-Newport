/**
 * node tools/landmarks/figures.ts
 *
 * Poses the game's own people for the statues in the centre and writes them, without colours or bones, to
 * tools/blender/landmarks/figures.json. `chartists.py` and `morgan.py` cast them in bronze. Run it again
 * after a change to `assets/characters/` or to the poses here.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type Bone, Quaternion, type Skeleton, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createServer } from 'vite';
import type { Appearance } from '../../src/characters/appearance/assemble.ts';
import type { KitLevel } from '../../src/characters/appearance/kit.ts';
import type { Pose, PoseName } from '../../src/characters/appearance/skeleton.ts';
import { ROOT } from '../assets/manifest.ts';

const OUT = path.join(ROOT, 'tools/blender/landmarks/figures.json');

type Direction = readonly [number, number, number];

interface Figure {
  kit: 'male' | 'female';
  body: string;
  face: string;
  worn: readonly string[];
  pose: PoseName;
  frame?: number;
  /** Bones to point somewhere, from the shoulder outwards. The person faces -z and their right is +x. */
  aims: readonly (readonly [bone: string, child: string, direction: Direction])[];
  /** Hands closed round something. */
  grip?: readonly ('Left' | 'Right')[];
}

const arm = (side: 'Left' | 'Right', upper: Direction, lower: Direction): Figure['aims'] => [
  [`${side}Arm`, `${side}ForeArm`, upper],
  [`${side}ForeArm`, `${side}Hand`, lower],
  [`${side}Hand`, `${side}HandMiddle1`, lower],
];

const FIGURES: Readonly<Record<string, Figure>> = {
  // Holds the Charter up for everyone to see.
  leader: {
    kit: 'male', body: 'average', face: 'gareth', worn: ['suit-jacket', 'trousers', 'boots', 'swept'], pose: 'walk', frame: 0,
    aims: [...arm('Right', [0.45, 0.8, -0.4], [0.05, 0.95, -0.3]), ...arm('Left', [-0.45, -0.8, 0.1], [-0.25, -0.5, -0.8]), ['Neck', 'Head', [0.05, 0.95, -0.12]]],
    grip: ['Right'],
  },
  // Carries a pike in both hands.
  miner: {
    kit: 'male', body: 'stocky', face: 'terry', worn: ['field-jacket', 'work-trousers', 'boots', 'flat-cap'], pose: 'walk', frame: 4,
    aims: [...arm('Right', [0.35, -0.8, 0.15], [-0.25, 0.15, -0.95]), ...arm('Left', [-0.1, -0.55, -0.8], [0.35, 0.65, -0.65])],
    grip: ['Left', 'Right'],
  },
  // Lights the way.
  woman: {
    kit: 'female', body: 'average', face: 'sian', worn: ['blouse', 'cardigan', 'skirt', 'boots', 'bun'], pose: 'walk', frame: 2,
    aims: [...arm('Left', [-0.35, -0.3, -0.85], [0.05, 0.5, -0.85]), ...arm('Right', [0.25, -0.9, -0.1], [-0.55, 0.2, -0.75])],
    grip: ['Left'],
  },
  // Holds the pole of the banner.
  bearer: {
    kit: 'male', body: 'athletic', face: 'imran', worn: ['shirt', 'trousers', 'boots', 'short'], pose: 'walk', frame: 6,
    aims: [...arm('Right', [0.3, -0.5, -0.8], [-0.35, 0.85, -0.35]), ...arm('Left', [-0.15, -0.95, -0.25], [0.45, 0.1, -0.9]), ['Neck', 'Head', [0, 0.95, -0.05]]],
    grip: ['Left', 'Right'],
  },
  morgan: {
    kit: 'male', body: 'heavy', face: 'dai', worn: ['suit-jacket', 'trousers', 'oxfords', 'swept'], pose: 'sit',
    aims: [...arm('Right', [0.35, -0.85, -0.15], [-0.1, -0.12, -0.95]), ...arm('Left', [-0.3, -0.9, -0.2], [0.35, -0.1, -0.9])],
    grip: ['Right'],
  },
};
const JOINTS = ['Hips', 'Neck', 'Head', 'LeftHandMiddle1', 'RightHandMiddle1', 'LeftFoot', 'RightFoot'] as const;

const server = await createServer({ root: ROOT, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = async <T>(file: string): Promise<T> => (await server.ssrLoadModule(`/src/characters/appearance/${file}.ts`)) as T;
const { assemble } = await load<typeof import('../../src/characters/appearance/assemble.ts')>('assemble');
const { BONES, KITS, levelsOf } = await load<typeof import('../../src/characters/appearance/kit.ts')>('kit');
const { applyPose, createSkeleton, HIPS, POSES } = await load<typeof import('../../src/characters/appearance/skeleton.ts')>('skeleton');

async function readKit(name: Figure['kit']): Promise<KitLevel[]> {
  const data = Uint8Array.from(readFileSync(path.join(ROOT, `assets/characters/${name}.glb`)));
  return levelsOf((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '')).scene);
}

function boneOf(skeleton: Skeleton, name: string): Bone {
  const bone = skeleton.bones[BONES.indexOf(name)];
  if (!bone) throw new Error(`no bone ${name}`);
  return bone;
}

const placeOf = (bone: Bone): Vector3 => bone.getWorldPosition(new Vector3());

function posed(figure: Figure): Skeleton {
  const skeleton = createSkeleton(figure.kit, KITS[figure.kit].bodies.indexOf(figure.body));
  const root = boneOf(skeleton, 'Hips');
  const pose = POSES[figure.pose][figure.frame ?? 0] as Pose;
  const fists = POSES.aim[0] as Pose;
  const turns = [...pose.turns];
  BONES.forEach((name, i) => {
    if (figure.grip?.some((side) => name.startsWith(`${side}Hand`) && name !== `${side}Hand`)) {
      for (let k = 0; k < 4; k++) turns[i * 4 + k] = fists.turns[i * 4 + k] ?? 0;
    }
  });
  applyPose(skeleton, skeleton.bones[HIPS]?.position.clone() ?? new Vector3(), { hips: pose.hips, turns });
  root.updateMatrixWorld(true);
  for (const [name, child, direction] of figure.aims) {
    const bone = boneOf(skeleton, name);
    const now = placeOf(boneOf(skeleton, child)).sub(placeOf(bone)).normalize();
    const turn = new Quaternion().setFromUnitVectors(now, new Vector3(...direction).normalize());
    const parent = bone.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
    bone.quaternion.copy(parent.invert().multiply(turn).multiply(bone.getWorldQuaternion(new Quaternion())));
    root.updateMatrixWorld(true);
  }
  skeleton.update();
  return skeleton;
}

const round = (value: number): number => Math.round(value * 1000);

/** Millimetres, with corners that lie in the same place joined so that the bronze is smooth. */
function cast(level: KitLevel, person: Appearance, skeleton: Skeleton, floor: number): { points: number[]; faces: number[] } {
  const { position, skinIndex, skinWeight, index } = assemble(level, person);
  const points: number[] = [];
  const known = new Map<string, number>();
  const at = Array.from({ length: position.length / 3 }, (_, i) => {
    const rest = new Vector3().fromArray(position, i * 3);
    const sum = new Vector3();
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const weight = skinWeight[i * 4 + j] ?? 0;
      const bone = skeleton.bones[skinIndex[i * 4 + j] ?? 0];
      const back = skeleton.boneInverses[skinIndex[i * 4 + j] ?? 0];
      if (weight === 0 || !bone || !back) continue;
      sum.addScaledVector(rest.clone().applyMatrix4(back).applyMatrix4(bone.matrixWorld), weight);
      total += weight;
    }
    const place = [round(sum.x / total), round(sum.y / total - floor), round(sum.z / total)];
    const key = place.join(' ');
    let number = known.get(key);
    if (number === undefined) {
      number = known.size;
      known.set(key, number);
      points.push(...place);
    }
    return number;
  });
  const faces: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [at[index[i] ?? 0], at[index[i + 1] ?? 0], at[index[i + 2] ?? 0]];
    if (a !== b && b !== c && c !== a) faces.push(a, b, c);
  }
  return { points, faces };
}

const pack = (values: ArrayBufferView): string => Buffer.from(values.buffer, values.byteOffset, values.byteLength).toString('base64');

const result: Record<string, unknown> = {};
for (const [name, figure] of Object.entries(FIGURES)) {
  const kit = KITS[figure.kit];
  const levels = await readKit(figure.kit);
  const person: Appearance = {
    kit: figure.kit,
    body: kit.bodies.indexOf(figure.body),
    face: kit.faces.findIndex((face) => face.name === figure.face),
    hair: 0, eyes: 0,
    worn: figure.worn.map((piece) => ({ piece, look: Object.keys(kit.pieces[piece]?.looks ?? {})[0] ?? 'plain', colors: [0, 0] })),
  };
  const skeleton = posed(figure);
  const [first] = levels;
  if (!first) throw new Error('the kit is empty');
  const lowest = Math.min(...cast(first, person, skeleton, 0).points.filter((_, i) => i % 3 === 1)) / 1000;
  const cut = levels.map((level) => cast(level, person, skeleton, lowest));
  result[name] = {
    joints: Object.fromEntries(JOINTS.map((joint) => [joint, placeOf(boneOf(skeleton, joint)).sub(new Vector3(0, lowest, 0)).toArray().map((value) => round(value) / 1000)])),
    levels: cut.map(({ points, faces }) => ({ points: pack(Int16Array.from(points)), faces: pack(Uint16Array.from(faces)) })),
  };
  console.log(name, cut.map(({ faces }) => faces.length / 3).join(' '));
}
writeFileSync(OUT, `${JSON.stringify(result, undefined, 1)}\n`);
await server.close();

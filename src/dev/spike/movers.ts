/** Moving cars and walking people. */
import { attribute } from 'three/tsl';
import {
  Bone,
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  MeshStandardNodeMaterial,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
} from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, placeCars, placePeople, seeded } from './city.ts';
import { night } from './buildings.ts';

/** Sets the same value on every vertex. */
function fill(geometry: BufferGeometry, name: string, value: readonly number[]): BufferGeometry {
  const { count } = geometry.getAttribute('position');
  const data = new Float32Array(count * value.length);
  for (let i = 0; i < data.length; i++) data[i] = value[i % value.length] ?? 0;
  return geometry.setAttribute(name, new BufferAttribute(data, value.length));
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  // Some of three's shapes have an index and some do not.
  return mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));
}

function createCar(): BufferGeometry {
  const part = (geometry: BufferGeometry, colour: number, glow = [0, 0, 0]): BufferGeometry =>
    fill(fill(geometry, 'color', new Color(colour).toArray()), 'glow', glow);
  const [paint, glass, black] = [0xffffff, 0x0b0e10, 0x0a0a0a];
  const parts = [
    part(new RoundedBoxGeometry(1.78, 0.62, 4.3, 2, 0.2).translate(0, 0.62, 0), paint),
    part(new RoundedBoxGeometry(1.52, 0.62, 2.3, 2, 0.24).translate(0, 1.1, 0.25), glass),
    part(new RoundedBoxGeometry(1.36, 0.12, 1.5, 2, 0.05).translate(0, 1.4, 0.3), paint),
  ];
  for (const x of [-0.6, 0.6]) {
    parts.push(part(new BoxGeometry(0.36, 0.14, 0.06).translate(x, 0.72, -2.14), 0xffffff, [9, 8.4, 7]));
    parts.push(part(new BoxGeometry(0.36, 0.14, 0.06).translate(x, 0.76, 2.14), 0x700808, [4, 0.1, 0.05]));
    for (const z of [-1.35, 1.35]) {
      const wheel = new CylinderGeometry(0.33, 0.33, 0.24, 20).rotateZ(Math.PI / 2);
      parts.push(part(wheel.translate(x * 1.32, 0.33, z), black));
    }
  }
  return merge(parts);
}

const PAINTS = [0xb9bcc0, 0x1a1c20, 0x7d1419, 0x1d3557, 0xe4e4e0, 0x4f565c, 0x2f4a3a] as const;

export interface Movers {
  group: Group;
  /** `seconds` since the start. */
  update(seconds: number): void;
}

export function createCars(count: number): Movers {
  const cars = placeCars(count, seeded(2));
  const material = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1 });
  material.emissiveNode = attribute<'vec3'>('glow', 'vec3').mul(night);
  const mesh = new InstancedMesh(createCar(), material, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // The city is all around the camera, so culling them as one never helps.
  mesh.frustumCulled = false;
  const random = seeded(5);
  cars.forEach((_, i) => {
    mesh.setColorAt(i, new Color(PAINTS[Math.floor(random() * PAINTS.length)]));
  });
  const group = new Group();
  group.add(mesh);
  const matrix = new Matrix4();
  return {
    group,
    update(seconds) {
      cars.forEach((car, i) => {
        matrix.makeRotationY(car.speed > 0 ? Math.PI : 0).setPosition(car.x, 0, along(car, seconds));
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

interface Joint {
  name: string;
  parent: string | undefined;
  at: [x: number, y: number, z: number];
}

/** Positions are relative to the parent. */
const JOINTS: readonly Joint[] = [
  { name: 'hips', parent: undefined, at: [0, 0.95, 0] },
  { name: 'spine', parent: 'hips', at: [0, 0.12, 0] },
  { name: 'chest', parent: 'spine', at: [0, 0.2, 0] },
  { name: 'neck', parent: 'chest', at: [0, 0.26, 0] },
  { name: 'head', parent: 'neck', at: [0, 0.09, 0] },
  ...['L', 'R'].flatMap((side, i): Joint[] => {
    const s = i === 0 ? -1 : 1;
    return [
      { name: `shoulder${side}`, parent: 'chest', at: [s * 0.08, 0.2, 0] },
      { name: `arm${side}`, parent: `shoulder${side}`, at: [s * 0.13, 0, 0] },
      { name: `forearm${side}`, parent: `arm${side}`, at: [0, -0.28, 0] },
      { name: `hand${side}`, parent: `forearm${side}`, at: [0, -0.26, 0] },
      { name: `thigh${side}`, parent: 'hips', at: [s * 0.1, -0.02, 0] },
      { name: `shin${side}`, parent: `thigh${side}`, at: [0, -0.44, 0] },
      { name: `foot${side}`, parent: `shin${side}`, at: [0, -0.43, 0] },
    ];
  }),
];

const jointIndex = (name: string): number => JOINTS.findIndex((joint) => joint.name === name);

/** In the resting pose, from the ground. */
function restingPlace(name: string | undefined): [number, number, number] {
  const joint = JOINTS.find((entry) => entry.name === name);
  if (!joint) return [0, 0, 0];
  const [x, y, z] = restingPlace(joint.parent);
  return [x + joint.at[0], y + joint.at[1], z + joint.at[2]];
}

const SKIN = 0xb98a6e;
const TROUSERS = 0x23262d;

function createPerson(coat: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (joint: string, colour: number, shape: BufferGeometry, down = 0, forward = 0): void => {
    const [x, y, z] = restingPlace(joint);
    shape.translate(x, y - down, z - forward);
    fill(shape, 'color', new Color(colour).toArray());
    fill(shape, 'skinWeight', [1, 0, 0, 0]);
    const { count } = shape.getAttribute('position');
    const index = new Uint16Array(count * 4);
    for (let i = 0; i < count; i++) index[i * 4] = jointIndex(joint);
    parts.push(shape.setAttribute('skinIndex', new BufferAttribute(index, 4)));
  };
  const limb = (radius: number, length: number): BufferGeometry => new CapsuleGeometry(radius, length, 6, 14);
  add('hips', TROUSERS, limb(0.135, 0.08).scale(1.15, 1, 0.85));
  add('spine', coat, limb(0.14, 0.14).scale(1.15, 1, 0.85), -0.06);
  add('chest', coat, limb(0.155, 0.12).scale(1.2, 1, 0.85), -0.08);
  add('neck', SKIN, limb(0.05, 0.08));
  add('head', SKIN, new SphereGeometry(0.105, 24, 18).scale(0.9, 1.2, 1), -0.09);
  add('head', 0x2a1d14, new SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, 0, 1.6).scale(0.95, 1.2, 1.05), -0.1, -0.012);
  for (const side of ['L', 'R']) {
    add(`shoulder${side}`, coat, limb(0.075, 0.02));
    add(`arm${side}`, coat, limb(0.055, 0.24), 0.14);
    add(`forearm${side}`, coat, limb(0.045, 0.22), 0.13);
    add(`hand${side}`, SKIN, limb(0.035, 0.07), 0.06);
    add(`thigh${side}`, TROUSERS, limb(0.08, 0.36), 0.22);
    add(`shin${side}`, TROUSERS, limb(0.06, 0.36), 0.21);
    add(`foot${side}`, 0x111111, limb(0.045, 0.14).rotateX(Math.PI / 2), 0.02, 0.05);
  }
  return merge(parts);
}

const COATS = [0x2f3b4a, 0x6b3a2e, 0x3f4a36, 0x55565a] as const;

interface Walker {
  mesh: SkinnedMesh;
  bones: Bone[];
  /** Where in the step this person starts, so that they do not march. */
  phase: number;
}

export function createPeople(count: number): Movers {
  const random = seeded(3);
  const people = placePeople(count, random);
  const shapes = COATS.map(createPerson);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const group = new Group();
  const walkers = people.map((_, i): Walker => {
    const bones = JOINTS.map(({ at }) => {
      const bone = new Bone();
      bone.position.set(...at);
      return bone;
    });
    JOINTS.forEach(({ parent }, j) => {
      const bone = bones[j];
      if (parent !== undefined && bone) bones[jointIndex(parent)]?.add(bone);
    });
    const mesh = new SkinnedMesh(shapes[i % shapes.length], material);
    const [root] = bones;
    if (root) mesh.add(root);
    mesh.bind(new Skeleton(bones));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, bones, phase: random() * Math.PI * 2 };
  });

  const [spine, chest] = [jointIndex('spine'), jointIndex('chest')];
  const sides = ['L', 'R'].map((side) => ({
    arm: jointIndex(`arm${side}`),
    forearm: jointIndex(`forearm${side}`),
    thigh: jointIndex(`thigh${side}`),
    shin: jointIndex(`shin${side}`),
    foot: jointIndex(`foot${side}`),
  }));
  const bend = (bone: Bone | undefined, angle: number): void => {
    if (bone) bone.rotation.x = angle;
  };
  return {
    group,
    update(seconds) {
      people.forEach((person, i) => {
        const walker = walkers[i];
        if (!walker) return;
        const { mesh, bones, phase } = walker;
        mesh.position.set(person.x, 0.12, along(person, seconds));
        mesh.rotation.y = person.speed > 0 ? Math.PI : 0;
        const step = phase + seconds * Math.abs(person.speed) * 4.2;
        bend(bones[spine], -0.04);
        const twist = bones[chest];
        if (twist) twist.rotation.y = Math.sin(step) * 0.08;
        sides.forEach((side, s) => {
          // Forwards is -z, and a positive turn about x swings a hanging limb forwards.
          const swing = Math.sin(step + s * Math.PI);
          const lift = Math.max(Math.cos(step + s * Math.PI), 0);
          bend(bones[side.thigh], swing * 0.45);
          bend(bones[side.shin], -0.1 - lift * 0.8);
          bend(bones[side.foot], lift * 0.25);
          bend(bones[side.arm], -swing * 0.4);
          bend(bones[side.forearm], 0.3);
        });
      });
    },
  };
}

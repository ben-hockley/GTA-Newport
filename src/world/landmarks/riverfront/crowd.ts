/** The people in the stands on a match night: thousands of plain figures in the home colours, in two draw calls. */
import { attribute, positionLocal, sin, time, vec3 } from 'three/tsl';
import { BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedMesh, MeshStandardNodeMaterial, Object3D } from 'three/webgpu';
import { Random } from '../../buildings/random.ts';
import type { Spectator } from './ground.ts';

type Box = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skin: number];

const SITTING: readonly Box[] = [
  [-0.21, 0.21, 0.42, 1.0, -0.2, 0.06, 0],
  [-0.09, 0.09, 1.04, 1.28, -0.13, 0.08, 1],
  [-0.17, 0.17, 0.42, 0.56, 0.06, 0.42, 0.25],
  [-0.15, 0.15, 0, 0.42, 0.3, 0.42, 0.25],
];
const STANDING: readonly Box[] = [
  [-0.22, 0.22, 0.85, 1.46, -0.13, 0.12, 0],
  [-0.09, 0.09, 1.5, 1.75, -0.1, 0.11, 1],
  [-0.16, 0.16, 0, 0.85, -0.1, 0.1, 0.25],
];
const SHIRTS = ['#d98f1a', '#d98f1a', '#1c1c1f', '#1c1c1f', '#2a2f3a', '#7c2a26', '#4b5058', '#b9b4a6', '#2d3d57'] as const;
const SKINS = ['#c79a7f', '#d3a98d', '#8a5f45', '#5b3d2c'] as const;

/** Sides that nobody can see, such as soles, are left out. */
function figure(boxes: readonly Box[]): BufferGeometry {
  const [position, normal, skin, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (const [x0, x1, y0, y1, z0, z1, own] of boxes) {
    const side = (corners: readonly (readonly [number, number, number])[], facing: readonly [number, number, number]): void => {
      const first = position.length / 3;
      for (const corner of corners) {
        position.push(...corner);
        normal.push(...facing);
        skin.push(own);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    side([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
    side([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]);
    side([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]);
    side([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    side([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normal), 3));
  geometry.setAttribute('skin', new BufferAttribute(Float32Array.from(skin), 1));
  geometry.setIndex(index);
  return geometry;
}

export class MatchCrowd {
  /** In the metres of the ground. */
  readonly object = new Group();
  readonly #material = new MeshStandardNodeMaterial({ name: 'match-crowd', roughness: 0.9 });
  readonly #meshes: { mesh: InstancedMesh; all: number }[] = [];

  constructor(people: readonly Spectator[], seed: number) {
    const random = new Random(seed);
    const skin = attribute<'float'>('skin', 'float');
    const [shirt, tone, mood] = [attribute<'vec3'>('shirt', 'vec3'), attribute<'vec3'>('tone', 'vec3'), attribute<'vec2'>('mood', 'vec2')];
    // Trousers are darker than what is worn above them.
    const clothes = skin.greaterThan(0.1).select(vec3(0.03, 0.035, 0.05), shirt);
    this.#material.colorNode = skin.greaterThan(0.5).select(tone, clothes);
    // Most only shift about. A few in each stand cannot keep still.
    this.#material.positionNode = positionLocal.add(vec3(0, sin(time.mul(mood.y).add(mood.x)).mul(0.5).add(0.5).mul(mood.y.mul(0.012)), 0));
    this.object.name = 'match crowd';
    const at = new Object3D();
    const colour = new Color();
    for (const [standing, boxes] of [[false, SITTING], [true, STANDING]] as const) {
      const own = people.filter((person) => person.standing === standing);
      const geometry = figure(boxes);
      const mesh = new InstancedMesh(geometry, this.#material, own.length);
      const values = { shirt: new Float32Array(own.length * 3), tone: new Float32Array(own.length * 3), mood: new Float32Array(own.length * 2) };
      own.forEach(({ x, y, z, turn }, i) => {
        at.position.set(x, y, z);
        at.rotation.y = turn + random.between(-0.25, 0.25);
        at.scale.setScalar(random.between(0.88, 1.06));
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
        colour.set(random.pick(SHIRTS)).toArray(values.shirt, i * 3);
        colour.set(random.pick(SKINS)).toArray(values.tone, i * 3);
        values.mood.set([random.between(0, 6.28), random.chance(0.12) ? random.between(7, 11) : random.between(0.6, 1.6)], i * 2);
      });
      geometry.setAttribute('shirt', new InstancedBufferAttribute(values.shirt, 3));
      geometry.setAttribute('tone', new InstancedBufferAttribute(values.tone, 3));
      geometry.setAttribute('mood', new InstancedBufferAttribute(values.mood, 2));
      mesh.name = standing ? 'match crowd standing' : 'match crowd seated';
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.object.add(mesh);
      this.#meshes.push({ mesh, all: own.length });
    }
    this.fill(0);
  }

  /** Shows this share of a full ground. */
  fill(share: number): void {
    for (const { mesh, all } of this.#meshes) mesh.count = Math.round(all * Math.min(1, Math.max(0, share)));
    this.object.visible = share > 0;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.#material.dispose();
    for (const { mesh } of this.#meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}

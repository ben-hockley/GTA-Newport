/** The static world: buildings drawn in one of three ways, streets and lamp posts. */
import { attribute, float, mix, normalMap, normalView, texture, uniform, uv, vec3 } from 'three/tsl';
import {
  BatchedMesh,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardNodeMaterial,
  NormalRGPacking,
  PointLight,
  Vector3,
} from 'three/webgpu';
import { HOUSE_DEPTH, placeLamps, seeded, STREET_PITCH, type Place } from './city.ts';
import type { Options } from './options.ts';
import { createTextures, TEXTURE_METRES, type Pattern, type TextureSet } from './textures.ts';

/** 1 at night, 0 by day. */
export const night = uniform(1);

type Point = [x: number, y: number, z: number];

/** What a face is made of. A lit window glows at night. */
const WALL = 0;
const GLASS = 1;
const LIT_GLASS = 2;
const LAMP = 3;

/** Collects rectangles into one geometry. Texture coordinates follow the size in metres. */
class Faces {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #uv: number[] = [];
  readonly #tint: number[] = [];
  readonly #kind: number[] = [];
  readonly #index: number[] = [];
  tint: Point = [1, 1, 1];

  /** From corner `at` along `right` and `up`, seen from the side where `right` points right. */
  add(at: Point, right: Point, up: Point, kind = WALL): void {
    this.#shape(at, right, up, [[0, 0], [1, 0], [1, 1], [0, 1]], kind);
  }

  /** The triangle under a roof, with its point above the middle. */
  gable(at: Point, right: Point, rise: number): void {
    this.#shape(at, right, [0, rise, 0], [[0, 0], [1, 0], [0.5, 1]], WALL);
  }

  /** `corners` are shares of `right` and `up`, anticlockwise. */
  #shape(at: Point, right: Point, up: Point, corners: readonly (readonly [number, number])[], kind: number): void {
    const r = new Vector3(...right);
    const u = new Vector3(...up);
    const n = new Vector3().crossVectors(r, u).normalize();
    const [rUnit, uUnit] = [r.clone().normalize(), u.clone().normalize()];
    const first = this.#position.length / 3;
    for (const [i, j] of corners) {
      const p = new Vector3(...at).addScaledVector(r, i).addScaledVector(u, j);
      this.#position.push(p.x, p.y, p.z);
      this.#normal.push(n.x, n.y, n.z);
      this.#uv.push(p.dot(rUnit) / TEXTURE_METRES, p.dot(uUnit) / TEXTURE_METRES);
      this.#tint.push(...this.tint);
      this.#kind.push(kind);
    }
    for (let i = 2; i < corners.length; i++) this.#index.push(first, first + i - 1, first + i);
  }

  /** All six sides, from the lowest corner. */
  box([x, y, z]: Point, [w, h, d]: Point, kind = WALL): void {
    this.add([x + w, y, z], [-w, 0, 0], [0, h, 0], kind);
    this.add([x, y, z + d], [w, 0, 0], [0, h, 0], kind);
    this.add([x, y, z], [0, 0, d], [0, h, 0], kind);
    this.add([x + w, y, z + d], [0, 0, -d], [0, h, 0], kind);
    this.add([x, y + h, z + d], [w, 0, 0], [0, 0, -d], kind);
    this.add([x, y, z], [w, 0, 0], [0, 0, d], kind);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.#position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.#normal, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.#uv, 2));
    geometry.setAttribute('tint', new Float32BufferAttribute(this.#tint, 3));
    geometry.setAttribute('kind', new Float32BufferAttribute(this.#kind, 1));
    geometry.setIndex(this.#index);
    return geometry;
  }
}

const FLOOR = 3.1;
const WIDTH = 12;
const TRIM: Point = [1.15, 1.13, 1.08];
const SLATE: Point = [0.42, 0.44, 0.48];

/** One bay of the front or back wall: a recessed window with a frame, a bar and a sill. */
function bay(faces: Faces, wall: Point, x: number, y: number, w: number, lit: boolean, tint: Point): void {
  // The front faces -z, so to its viewer the right is -x. `s` turns the same shape for the back.
  const s = wall[2] < 0 ? 1 : -1;
  const [wide, tall, sill, deep] = [1.15, 1.7, 0.75, 0.16];
  const side = (w - wide) / 2;
  const at = (a: number, b: number, c = 0): Point => [s * (WIDTH / 2 - x - a), y + b, wall[2] + s * c];
  const right = (length: number): Point => [-s * length, 0, 0];
  const inward = (length: number): Point => [0, 0, s * length];
  const top = FLOOR - sill - tall;

  faces.tint = tint;
  faces.add(at(0, 0), right(w), [0, sill, 0]);
  faces.add(at(0, sill + tall), right(w), [0, top, 0]);
  faces.add(at(0, sill), right(side), [0, tall, 0]);
  faces.add(at(side + wide, sill), right(side), [0, tall, 0]);
  faces.tint = TRIM;
  faces.add(at(side, sill), inward(deep), [0, tall, 0]);
  faces.add(at(side + wide, sill, deep), inward(-deep), [0, tall, 0]);
  faces.add(at(side, sill), right(wide), inward(deep));
  faces.add(at(side, sill + tall, deep), right(wide), inward(-deep));
  faces.add(at(side, sill, deep), right(wide), [0, tall, 0], lit ? LIT_GLASS : GLASS);

  // The bar and the frame lie just in front of the glass.
  const strip = (a: number, b: number, across: number, high: number): void => {
    faces.add(at(a, b, deep - 0.03), right(across), [0, high, 0]);
  };
  strip(side, sill + tall / 2 - 0.03, wide, 0.06);
  strip(side, sill, 0.06, tall);
  strip(side + wide - 0.06, sill, 0.06, tall);
  // The front and top of the sill. Its other sides hardly show.
  faces.add(at(side - 0.1, sill - 0.12, -0.1), right(wide + 0.2), [0, 0.12, 0]);
  faces.add(at(side - 0.1, sill, -0.1), right(wide + 0.2), inward(0.1));
}

function createHouse(random: () => number): BufferGeometry {
  const faces = new Faces();
  const floors = 2 + Math.floor(random() * 4);
  const bays = 3 + Math.floor(random() * 2);
  const height = floors * FLOOR;
  const [hw, hd] = [WIDTH / 2, HOUSE_DEPTH / 2];
  const light = 0.78 + random() * 0.3;
  const tint: Point = [light * (0.95 + random() * 0.1), light, light * (0.88 + random() * 0.12)];
  for (const z of [-hd, hd]) {
    for (let floor = 0; floor < floors; floor++) {
      for (let i = 0; i < bays; i++) {
        bay(faces, [0, 0, z], (i * WIDTH) / bays, floor * FLOOR, WIDTH / bays, random() < 0.3, tint);
      }
    }
  }
  faces.tint = tint;
  faces.add([-hw, 0, -hd], [0, 0, HOUSE_DEPTH], [0, height, 0]);
  faces.add([hw, 0, hd], [0, 0, -HOUSE_DEPTH], [0, height, 0]);
  faces.tint = SLATE;
  if (floors <= 3) {
    // A slate roof with a chimney at each end.
    const [rise, over] = [3.2, 0.35];
    const slope = rise / hd;
    const eave = height - over * slope;
    faces.add([hw, eave, -hd - over], [-WIDTH, 0, 0], [0, rise + over * slope, hd + over]);
    faces.add([-hw, eave, hd + over], [WIDTH, 0, 0], [0, rise + over * slope, -hd - over]);
    faces.tint = tint;
    faces.gable([-hw, height, -hd], [0, 0, HOUSE_DEPTH], rise);
    faces.gable([hw, height, hd], [0, 0, -HOUSE_DEPTH], rise);
    for (const x of [-hw, hw - 0.9]) faces.box([x, height + rise - 0.9, -0.45], [0.9, 2.1, 0.9]);
  } else {
    faces.add([-hw, height, hd], [WIDTH, 0, 0], [0, 0, -HOUSE_DEPTH]);
    faces.tint = TRIM;
    for (const z of [-hd - 0.15, hd - 0.15]) faces.box([-hw, height, z], [WIDTH, 0.7, 0.3]);
    for (const x of [-hw, hw - 0.3]) faces.box([x, height, -hd], [0.3, 0.7, HOUSE_DEPTH]);
    faces.box([-2, height, -1.5], [4, 1.8, 3]);
  }
  return faces.build();
}

/** A tiling material. Windows and lamps are part of it, so that a building is one draw call. */
function createMaterial({ colour, normal, orm }: TextureSet): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial();
  const kind = attribute<'float'>('kind', 'float');
  const glass = kind.greaterThan(0.5).select(float(1), float(0));
  const lit = kind.greaterThan(1.5).select(float(1), float(0));
  const lamp = kind.greaterThan(2.5).select(float(1), float(0));
  const packed = texture(orm, uv());
  const bumps = normalMap(texture(normal, uv()));
  bumps.unpackNormalMode = NormalRGPacking;
  const wall = texture(colour, uv()).rgb.mul(attribute<'vec3'>('tint', 'vec3'));
  material.colorNode = mix(wall, vec3(0.03, 0.04, 0.05), glass);
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
  material.normalNode = mix(bumps, normalView, glass).normalize();
  material.roughnessNode = mix(packed.g, 0.08, glass);
  material.metalnessNode = float(0);
  material.aoNode = mix(packed.r, 1, glass);
  material.emissiveNode = vec3(1, 0.62, 0.3).mul(lit).mul(lamp.mul(12).add(0.9)).mul(night);
  return material;
}

const matrixOf = ({ x, z, turn }: Place): Matrix4 => new Matrix4().makeRotationY(turn).setPosition(x, 0, z);

const SHAPES_PER_MATERIAL = 8;

function addBuildings(
  group: Group,
  places: readonly Place[],
  materials: readonly MeshStandardNodeMaterial[],
  how: Options['world'],
): void {
  const random = seeded(4);
  materials.forEach((material, m) => {
    const shapes = Array.from({ length: SHAPES_PER_MATERIAL }, () => createHouse(random));
    // Grouped by shape, so that `BatchedMesh` can merge neighbours of the same shape.
    const byShape = shapes.map((_, s) => {
      return places.filter((_, i) => i % materials.length === m && (i * 7 + (i >> 4)) % shapes.length === s);
    });
    if (how === 'batched') {
      const count = byShape.reduce((sum, { length }) => sum + length, 0);
      const vertices = shapes.reduce((sum, shape) => sum + shape.getAttribute('position').count, 0);
      const indices = shapes.reduce((sum, shape) => sum + (shape.getIndex()?.count ?? 0), 0);
      const mesh = new BatchedMesh(count, vertices, indices, material);
      mesh.sortObjects = false;
      shapes.forEach((shape, s) => {
        const id = mesh.addGeometry(shape);
        for (const place of byShape[s] ?? []) mesh.setMatrixAt(mesh.addInstance(id), matrixOf(place));
      });
      group.add(mesh);
      return;
    }
    shapes.forEach((shape, s) => {
      const own = byShape[s] ?? [];
      if (how === 'instanced') {
        const mesh = new InstancedMesh(shape, material, own.length);
        own.forEach((place, i) => {
          mesh.setMatrixAt(i, matrixOf(place));
        });
        group.add(mesh);
        return;
      }
      for (const place of own) {
        const mesh = new Mesh(shape, material);
        mesh.position.set(place.x, 0, place.z);
        mesh.rotation.y = place.turn;
        group.add(mesh);
      }
    });
  });
}

function createPavements(): BufferGeometry {
  const faces = new Faces();
  for (let street = -16; street <= 16; street++) {
    for (let block = -6; block <= 8; block++) {
      for (const side of [-1, 1]) {
        const x = street * STREET_PITCH + (side === 1 ? 4 : -6);
        faces.tint = [0.72, 0.72, 0.72];
        faces.box([x, 0, block * 96 + 6], [2, 0.12, 84]);
      }
    }
  }
  return faces.build();
}

function createLamp(): BufferGeometry {
  const faces = new Faces();
  faces.tint = [0.35, 0.37, 0.38];
  faces.box([-0.09, 0, -0.09], [0.18, 1.2, 0.18]);
  faces.box([-0.05, 1.2, -0.05], [0.1, 4.9, 0.1]);
  faces.box([-0.04, 6, -1.5], [0.08, 0.08, 1.5]);
  faces.box([-0.14, 5.98, -1.9], [0.28, 0.14, 0.6]);
  faces.box([-0.1, 5.94, -1.85], [0.2, 0.04, 0.5], LAMP);
  return faces.build();
}

export interface StaticWorld {
  group: Group;
  /** The light of the street lamps. */
  lights: Group;
}

export function createStaticWorld(options: Options, places: readonly Place[]): StaticWorld {
  const set = (pattern: Pattern): MeshStandardNodeMaterial => createMaterial(createTextures(pattern));
  const [brick, stone, render, asphalt] = [set('brick'), set('stone'), set('render'), set('asphalt')];
  const group = new Group();
  addBuildings(group, places, [brick, stone, render], options.world);

  const faces = new Faces();
  faces.add([-1000, 0, 1000], [2000, 0, 0], [0, 0, -2000]);
  group.add(new Mesh(faces.build(), asphalt), new Mesh(createPavements(), render));

  const lamps = placeLamps(200);
  const posts = new InstancedMesh(createLamp(), render, lamps.length);
  const lights = new Group();
  lamps.forEach((lamp, i) => {
    posts.setMatrixAt(i, matrixOf(lamp));
    const light = new PointLight(0xffb878, 90, 20);
    light.position.set(0, 5.7, -1.6).applyMatrix4(matrixOf(lamp));
    lights.add(light);
  });
  group.add(posts);

  for (const mesh of group.children) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  for (const parent of [group, lights]) {
    // Nothing here moves.
    parent.traverse((object) => {
      object.updateMatrix();
      object.matrixAutoUpdate = false;
    });
  }
  return { group, lights };
}

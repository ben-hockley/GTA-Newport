/** Draws all cars of all trains, with one or two draw calls for each kind. */
import { type BufferGeometry, Frustum, Group, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, Object3D, type PerspectiveCamera, Sphere, Vector3 } from 'three/webgpu';
import { bogie, type CarKind, DOOR, doorLeaf, DOORS, MODELS } from './cars.ts';
import { geometryOf, type RailLooks } from './kit.ts';
import type { Builder } from './builder.ts';
import type { Car } from './pose.ts';

/** Metres from which trains are not drawn, and from which their shadows are not. */
const SEEN = 1500;
const SHADOWS = 160;
/** Metres from which wheels and doors are not: from there a car looks shut without them. */
const SMALL = { bogies: 350, leaves: 900 } as const;
/** Closer than this they are drawn behind the camera too, for their shadows. */
const AROUND = 70;
const RADIUS = 13;

class Copies {
  readonly meshes: InstancedMesh[];
  readonly #state: InstancedBufferAttribute;
  #count = 0;
  #shadow = false;

  constructor(builder: Builder, count: number, looks: RailLooks, name: string) {
    this.#state = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.meshes = [...builder.layers].map(([layer, shape]) => {
      const geometry: BufferGeometry = geometryOf(shape);
      const material: Material = layer === 'glass' ? looks.glass : looks.train;
      if (layer !== 'glass') geometry.setAttribute('state', this.#state);
      const mesh = new InstancedMesh(geometry, material, count);
      mesh.name = `${name} ${layer}`;
      mesh.frustumCulled = false;
      mesh.receiveShadow = layer !== 'glass';
      if (layer === 'glass') mesh.renderOrder = 7;
      return mesh;
    });
  }

  /** Begins a frame. Only what is added after this is drawn. */
  begin(): void {
    this.#count = 0;
    this.#shadow = false;
  }

  add(matrix: Matrix4, shadow: boolean, head = 0, tail = 0, door = 0): void {
    const state = this.#state;
    if (this.#count >= state.count) return;
    const i = this.#count++;
    for (const mesh of this.meshes) mesh.setMatrixAt(i, matrix);
    this.#shadow ||= shadow;
    if (state.getX(i) === head && state.getY(i) === tail && state.getZ(i) === door) return;
    state.setXYZ(i, head, tail, door);
    state.needsUpdate = true;
  }

  end(): void {
    for (const mesh of this.meshes) {
      mesh.count = this.#count;
      mesh.visible = this.#count > 0;
      mesh.castShadow = this.#shadow && mesh.receiveShadow;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}

/** What is to be drawn of one car. */
export interface Drawn {
  readonly car: Car;
  /** 0 or 1. */
  head: number;
  tail: number;
  /** From 0 to 1, and the side that they are on: 1 is the right one. */
  doors: number;
  side: number;
}

export class Fleet {
  readonly object = new Group();
  readonly #kinds: Map<CarKind, Copies>;
  readonly #all: Copies[];
  readonly #bogies: Copies;
  readonly #leaves: Copies;
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();
  readonly #sphere = new Sphere(new Vector3(), RADIUS);
  readonly #spot = new Object3D();
  readonly #leaf = new Object3D();

  constructor(counts: Readonly<Record<CarKind, number>>, looks: RailLooks) {
    this.object.name = 'trains';
    let all = 0;
    this.#kinds = new Map((Object.keys(counts) as CarKind[]).map((kind) => {
      all += counts[kind];
      return [kind, new Copies(MODELS[kind](), counts[kind], looks, kind)];
    }));
    this.#all = [...this.#kinds.values()];
    this.#bogies = new Copies(bogie(), all * 2, looks, 'bogies');
    // A leaf looks the same from its other side, so one model serves all.
    this.#leaves = new Copies(doorLeaf(1, 1), (counts.cab + counts.coach) * DOORS.length * 4, looks, 'doors');
    this.#all.push(this.#bogies, this.#leaves);
    for (const { meshes } of this.#all) this.object.add(...meshes);
  }

  update(cars: Iterable<Drawn>, camera: PerspectiveCamera, alpha: number): void {
    const eye = camera.position;
    camera.updateMatrixWorld();
    this.#frustum.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    for (const copies of this.#all) copies.begin();
    const spot = this.#spot;
    for (const { car, head, tail, doors, side } of cars) {
      car.place.apply(spot, alpha);
      const away = spot.position.distanceTo(eye);
      this.#sphere.center.copy(spot.position);
      if (away > SEEN || (away > AROUND && !this.#frustum.intersectsSphere(this.#sphere))) continue;
      const shadow = away < SHADOWS;
      spot.updateMatrix();
      this.#kinds.get(car.kind)?.add(spot.matrix, shadow, head, tail, doors > 0 ? 1 : 0);
      if (away < SMALL.leaves && (car.kind === 'cab' || car.kind === 'coach')) this.#hang(spot, doors, side);
      if (away > SMALL.bogies) continue;
      for (const bogie of car.bogies) {
        bogie.apply(this.#leaf, alpha);
        this.#leaf.updateMatrix();
        this.#bogies.add(this.#leaf.matrix, shadow);
      }
    }
    for (const copies of this.#all) copies.end();
  }

  /** The two leaves of a door slide apart, outside the car. */
  #hang(car: Object3D, doors: number, open: number): void {
    const leaf = this.#leaf;
    for (const side of [-1, 1]) {
      const wide = side === open ? doors * doors * (3 - 2 * doors) : 0;
      for (const z of DOORS) {
        for (const half of [0, 1]) {
          // The model is the rear half of a door on the right. Turned round, it is the front half of one on the left.
          const back = half === 1;
          leaf.position.set(side * Math.min(0.055, wide * 0.4), 0, z + (back ? 1 : -1) * wide * (DOOR - 0.05) + (back === (side > 0) ? 0 : (side > 0 ? -1 : 1) * DOOR));
          leaf.rotation.set(0, side > 0 ? 0 : Math.PI, 0);
          leaf.updateMatrix();
          leaf.matrix.premultiply(car.matrix);
          this.#leaves.add(leaf.matrix, false);
        }
      }
    }
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const copies of this.#all) copies.dispose();
  }
}

/** How many of each kind two trains of any sort need, one each way, and those that wait in the sidings. */
export const COUNTS: Readonly<Record<CarKind, number>> = { cab: 4, coach: 4, loco: 2, hopper: 15, box1: 5, box2: 5, box3: 3 };


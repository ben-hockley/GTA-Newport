/** Draws all cars of all trains, with one or two draw calls for each kind. */
import { type BufferGeometry, Frustum, Group, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, Object3D, type PerspectiveCamera, Sphere, Vector3 } from 'three/webgpu';
import { bogie, type CarKind, DOOR, doorLeaf, DOORS, MODELS } from './cars.ts';
import { geometryOf, type RailLooks } from './kit.ts';
import type { Builder } from './builder.ts';
import type { Car } from './pose.ts';

const HIDDEN = new Matrix4().makeScale(0, 0, 0);
/** Metres from which trains are not drawn, and from which their shadows are not. */
const SEEN = 1500;
const SHADOWS = 160;
/** Closer than this they are drawn behind the camera too, for their shadows. */
const AROUND = 70;
const RADIUS = 13;

class Copies {
  readonly meshes: InstancedMesh[];
  readonly #state: InstancedBufferAttribute;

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
      for (let i = 0; i < count; i++) mesh.setMatrixAt(i, HIDDEN);
      return mesh;
    });
  }

  set(i: number, matrix: Matrix4): void {
    for (const mesh of this.meshes) mesh.setMatrixAt(i, matrix);
  }

  light(i: number, head: number, tail: number, door: number): void {
    const state = this.#state;
    if (state.getX(i) === head && state.getY(i) === tail && state.getZ(i) === door) return;
    state.setXYZ(i, head, tail, door);
    state.needsUpdate = true;
  }

  show(visible: boolean, shadow: boolean): void {
    for (const mesh of this.meshes) {
      mesh.visible = visible;
      mesh.castShadow = shadow && mesh.receiveShadow;
      if (visible) mesh.instanceMatrix.needsUpdate = true;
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
  readonly #bogies: Copies;
  readonly #leaves: Copies;
  readonly #free: Map<CarKind, number[]>;
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();
  readonly #sphere = new Sphere(new Vector3(), RADIUS);
  readonly #spot = new Object3D();
  readonly #leaf = new Object3D();
  readonly #first = new Map<CarKind, number>();

  constructor(counts: Readonly<Record<CarKind, number>>, looks: RailLooks) {
    this.object.name = 'trains';
    let all = 0;
    this.#kinds = new Map((Object.keys(counts) as CarKind[]).map((kind) => {
      this.#first.set(kind, all);
      all += counts[kind];
      return [kind, new Copies(MODELS[kind](), counts[kind], looks, kind)];
    }));
    this.#free = new Map((Object.keys(counts) as CarKind[]).map((kind) => [kind, Array.from({ length: counts[kind] }, (_, i) => counts[kind] - 1 - i)]));
    this.#bogies = new Copies(bogie(), all * 2, looks, 'bogies');
    // A leaf looks the same from its other side, so one model serves all.
    this.#leaves = new Copies(doorLeaf(1, 1), (counts.cab + counts.coach) * DOORS.length * 4, looks, 'doors');
    for (const { meshes } of [...this.#kinds.values(), this.#bogies, this.#leaves]) this.object.add(...meshes);
  }

  take(kind: CarKind): number {
    const copy = this.#free.get(kind)?.pop();
    if (copy === undefined) throw new Error(`There are not enough cars of the kind ${kind}`);
    return copy;
  }

  release({ kind, copy }: Car): void {
    this.#free.get(kind)?.push(copy);
    this.#kinds.get(kind)?.set(copy, HIDDEN);
    const first = ((this.#first.get(kind) ?? 0) + copy) * 2;
    this.#bogies.set(first, HIDDEN);
    this.#bogies.set(first + 1, HIDDEN);
    const leaf = this.#leafOf(kind, copy);
    if (leaf >= 0) for (let i = 0; i < DOORS.length * 4; i++) this.#leaves.set(leaf + i, HIDDEN);
  }

  #leafOf(kind: CarKind, copy: number): number {
    if (kind !== 'cab' && kind !== 'coach') return -1;
    return (kind === 'cab' ? copy : copy + (this.#first.get('coach') ?? 0)) * DOORS.length * 4;
  }

  update(cars: Iterable<Drawn>, camera: PerspectiveCamera, alpha: number): void {
    const eye = camera.position;
    camera.updateMatrixWorld();
    this.#frustum.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    let [bogies, leaves, close] = [false, false, false];
    this.#shown.clear();
    this.#shadowed.clear();
    const spot = this.#spot;
    for (const { car, head, tail, doors, side } of cars) {
      car.place.apply(spot, alpha);
      const away = spot.position.distanceTo(eye);
      this.#sphere.center.copy(spot.position);
      const seen = away < SEEN && (away < AROUND || this.#frustum.intersectsSphere(this.#sphere));
      const copies = this.#kinds.get(car.kind);
      if (!copies) continue;
      spot.updateMatrix();
      copies.set(car.copy, spot.matrix);
      copies.light(car.copy, head, tail, doors > 0 ? 1 : 0);
      if (seen) this.#shown.add(car.kind);
      if (away < SHADOWS) this.#shadowed.add(car.kind);
      const near = away < 350;
      bogies ||= seen && near;
      close ||= away < SHADOWS;
      const first = ((this.#first.get(car.kind) ?? 0) + car.copy) * 2;
      const leaf = this.#leafOf(car.kind, car.copy);
      if (leaf >= 0) {
        leaves ||= seen;
        this.#hang(leaf, spot, doors, side);
      }
      car.bogies.forEach((bogie, i) => {
        bogie.apply(this.#leaf, alpha);
        this.#leaf.updateMatrix();
        this.#bogies.set(first + i, this.#leaf.matrix);
      });
    }
    for (const [kind, copies] of this.#kinds) copies.show(this.#shown.has(kind), this.#shadowed.has(kind));
    this.#bogies.show(bogies, close);
    this.#leaves.show(leaves, false);
  }

  readonly #shown = new Set<CarKind>();
  readonly #shadowed = new Set<CarKind>();

  /** The two leaves of a door slide apart, outside the car. */
  #hang(first: number, car: Object3D, doors: number, open: number): void {
    const leaf = this.#leaf;
    let i = first;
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
          this.#leaves.set(i++, leaf.matrix);
        }
      }
    }
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const copies of [...this.#kinds.values(), this.#bogies, this.#leaves]) copies.dispose();
  }
}

/** How many of each kind two trains of any sort need, one each way, and those that wait in the sidings. */
export const COUNTS: Readonly<Record<CarKind, number>> = { cab: 4, coach: 4, loco: 2, hopper: 15, box1: 5, box2: 5, box3: 3 };


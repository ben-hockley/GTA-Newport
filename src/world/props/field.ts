/**
 * Where every prop stands, and which of them to draw. Runs without a graphics card.
 *
 * Each prop has a slot: its row in the arrays below and on the graphics card. Slots are handed out in
 * groups, so that a district or a chunk can take its props away again.
 */
import type { PerspectiveCamera } from 'three/webgpu';
import { Color, Frustum, MathUtils, Matrix4, Sphere, Vector3 } from 'three/webgpu';
import { bounds as map } from '../../../tools/map/geometry.ts';
import { footprintOf, PROP_LIST, type PropName, propNumber } from './catalogue.ts';
import { DETAILS, LAYERS, type PropMeshes, rangeAt } from './library.ts';
import { hash } from './random.ts';

export interface Placement {
  prop: PropName;
  x: number;
  z: number;
  /** Height of its foot. The ground's height if left out. */
  y?: number;
  /** Turn about the y axis in radians. At 0 the front faces -z. */
  turn: number;
  scale?: number;
  /** One of the prop's own colours, picked by position, if left out. */
  tint?: string;
}

/** Props added together, to remove together. */
export type PropGroup = readonly number[];

export const OBJECT_FLOATS = 12;
const CELL = 32;
const COLUMNS = Math.ceil((map.maxX - map.minX) / CELL) + 2;
const ROWS = Math.ceil((map.maxZ - map.minZ) / CELL) + 2;

const column = (x: number): number => MathUtils.clamp(Math.floor((x - map.minX) / CELL) + 1, 0, COLUMNS - 1);
const row = (z: number): number => MathUtils.clamp(Math.floor((z - map.minZ) / CELL) + 1, 0, ROWS - 1);

interface Cell {
  slots: number[];
  readonly sphere: Sphere;
  low: number;
  high: number;
  /** Distance beyond which nothing in the cell is drawn. */
  range: number;
}

/** Receives what to draw. `near` props cast shadows. */
export interface DrawList {
  add(layer: number, near: boolean, slot: number, firstCluster: number, clusters: number): void;
}

/** Shadows of things further away than this are lost in the haze. */
const SHADOW_RANGE = 70;
/** Things this close are kept even behind the camera, because their shadows can fall into view. */
const KEEP_RANGE = 24;

export class PropField {
  readonly capacity: number;
  /** Position and scale, rotation, tint and state. The same layout as on the graphics card. */
  readonly objects: Float32Array<ArrayBuffer>;
  readonly props: Uint16Array;
  /** Slots whose row changed since the renderer last looked. */
  readonly changed: number[] = [];
  readonly #hidden: Uint8Array;
  readonly #cellOf: Int32Array;
  readonly #free: number[] = [];
  #used = 0;
  readonly #cells = new Map<number, Cell>();
  readonly #ranges: Uint32Array;
  /** Per prop: radius, height of its middle, and where each detail ends. */
  readonly #sizes: Float32Array;
  readonly #groundAt: (x: number, z: number) => number;
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();
  readonly #sphere = new Sphere();
  readonly #color = new Color();
  readonly stats = { visible: 0, considered: 0 };

  constructor(meshes: PropMeshes, groundAt: (x: number, z: number) => number, capacity = 40_000) {
    this.capacity = capacity;
    this.objects = new Float32Array(capacity * OBJECT_FLOATS);
    this.props = new Uint16Array(capacity);
    this.#hidden = new Uint8Array(capacity);
    this.#cellOf = new Int32Array(capacity).fill(-1);
    this.#ranges = meshes.ranges;
    this.#groundAt = groundAt;
    this.#sizes = new Float32Array(PROP_LIST.length * 5);
    PROP_LIST.forEach(({ range }, i) => {
      const [x0 = 0, y0 = 0, z0 = 0, x1 = 0, y1 = 0, z1 = 0] = meshes.bounds.subarray(i * 6, i * 6 + 6);
      const radius = Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1), (y1 - y0) / 2);
      // A tree far away is one flat picture, which would show if it came any closer.
      const picture = meshes.triangles[i * DETAILS.length + 2] === 2 && radius > 3;
      const far = range ?? MathUtils.clamp(radius * 95, 45, 230);
      this.#sizes.set(
        [radius, (y0 + y1) / 2, picture ? 26 : 7 + radius * 6.5, picture ? 85 : 16 + radius * 19, far],
        i * 5,
      );
    });
  }

  get count(): number {
    return this.#used - this.#free.length;
  }

  add(placements: readonly Placement[]): PropGroup {
    return placements.map((placement) => this.#place(placement));
  }

  remove(group: PropGroup): void {
    for (const slot of group) {
      const cell = this.#cells.get(this.#cellOf[slot] ?? -1);
      const at = cell?.slots.indexOf(slot) ?? -1;
      if (!cell || at < 0) continue;
      cell.slots.splice(at, 1);
      this.#cellOf[slot] = -1;
      this.#free.push(slot);
    }
  }

  #place({ prop, x, z, y, turn, scale = 1, tint }: Placement): number {
    const slot = this.#free.pop() ?? this.#used++;
    if (slot >= this.capacity) throw new Error(`No room for more than ${String(this.capacity)} props`);
    const number = propNumber(prop);
    this.props[slot] = number;
    this.#hidden[slot] = 0;
    // Follows from the place, so that a prop looks the same however it was loaded.
    const luck = (hash(`${prop} ${x.toFixed(2)} ${z.toFixed(2)}`) % 997) / 997;
    const tints = PROP_LIST[number]?.tints;
    this.#color.set(tint ?? tints?.[Math.floor(luck * tints.length)] ?? '#ffffff');
    const foot = y ?? this.#groundAt(x, z);
    this.objects.set(
      [x, foot, z, scale, 0, Math.sin(turn / 2), 0, Math.cos(turn / 2), this.#color.r, this.#color.g, this.#color.b, luck * 0.98],
      slot * OBJECT_FLOATS,
    );
    this.changed.push(slot);

    const key = row(z) * COLUMNS + column(x);
    let cell = this.#cells.get(key);
    if (!cell) {
      cell = { slots: [], sphere: new Sphere(), low: Infinity, high: -Infinity, range: 0 };
      this.#cells.set(key, cell);
    }
    cell.slots.push(slot);
    this.#cellOf[slot] = key;
    const [radius = 0, middle = 0, , , far = 0] = this.#sizes.subarray(number * 5, number * 5 + 5);
    cell.low = Math.min(cell.low, foot + (middle - radius) * scale);
    cell.high = Math.max(cell.high, foot + (middle + radius) * scale);
    cell.range = Math.max(cell.range, far);
    cell.sphere.center.set(map.minX + (column(x) - 0.5) * CELL, (cell.low + cell.high) / 2, map.minZ + (row(z) - 0.5) * CELL);
    // Things in the outermost cells may stand well outside the map.
    const outside = Math.max(map.minX - x, x - map.maxX, map.minZ - z, z - map.maxZ, 0);
    cell.sphere.radius = Math.max(cell.sphere.radius, Math.hypot(CELL * 0.75, (cell.high - cell.low) / 2) + 6 + outside);
    return slot;
  }

  /** Takes a prop out of the picture without giving up its slot. */
  hide(slot: number, hidden: boolean): void {
    this.#hidden[slot] = hidden ? 1 : 0;
  }

  isHidden(slot: number): boolean {
    return this.#hidden[slot] === 1;
  }

  /** Moves a prop that stays near its own cell, such as a bin that was knocked over. */
  move(slot: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number): void {
    const at = slot * OBJECT_FLOATS;
    const { objects } = this;
    objects[at] = x;
    objects[at + 1] = y;
    objects[at + 2] = z;
    objects[at + 4] = qx;
    objects[at + 5] = qy;
    objects[at + 6] = qz;
    objects[at + 7] = qw;
    this.changed.push(slot);
    const cell = this.#cells.get(this.#cellOf[slot] ?? -1);
    if (cell) cell.sphere.radius = Math.max(cell.sphere.radius, Math.hypot(x - cell.sphere.center.x, y - cell.sphere.center.y, z - cell.sphere.center.z) + 5);
  }

  /** Traffic lights: 0 red, 1 red and amber, 2 green, 3 amber. */
  setState(slot: number, state: 0 | 1 | 2 | 3): void {
    const at = slot * OBJECT_FLOATS + 11;
    const luck = (this.objects[at] ?? 0) % 1;
    if (this.objects[at] === luck + state) return;
    this.objects[at] = luck + state;
    this.changed.push(slot);
  }

  /** Calls `visit` for each prop within `radius` of a place, to the nearest cell. */
  each(x: number, z: number, radius: number, visit: (slot: number) => void): void {
    const [c0, c1, r0, r1] = [column(x - radius), column(x + radius), row(z - radius), row(z + radius)];
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cell = this.#cells.get(r * COLUMNS + c);
        if (!cell) continue;
        for (const slot of cell.slots) visit(slot);
      }
    }
  }

  /** Lists what the camera sees. `quality` stretches every distance. Allocates nothing. */
  collect(camera: PerspectiveCamera, quality: number, list: DrawList): void {
    const { stats } = this;
    stats.visible = 0;
    stats.considered = 0;
    camera.updateMatrixWorld();
    this.#frustum.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const eye = camera.position;
    // A narrow lens shows distant things as large as close ones.
    const zoom = (quality * 0.577) / Math.tan((camera.fov * MathUtils.DEG2RAD) / 2);
    for (const cell of this.#cells.values()) {
      if (cell.slots.length === 0) continue;
      const away = eye.distanceTo(cell.sphere.center) - cell.sphere.radius;
      if (away > cell.range * zoom) continue;
      if (away > KEEP_RANGE && !this.#frustum.intersectsSphere(cell.sphere)) continue;
      this.#collectCell(cell, eye, zoom, list);
    }
  }

  #collectCell(cell: Cell, eye: Vector3, zoom: number, list: DrawList): void {
    const sizes = this.#sizes;
    const { objects, stats } = this;
    // An index loop: this runs for thousands of props per frame.
    for (let i = 0; i < cell.slots.length; i++) {
      const slot = cell.slots[i] ?? 0;
      if (this.#hidden[slot] === 1) continue;
      stats.considered++;
      const at = slot * OBJECT_FLOATS;
      const size = (this.props[slot] ?? 0) * 5;
      const scale = objects[at + 3] ?? 1;
      const sphere = this.#sphere;
      sphere.center.set(objects[at] ?? 0, (objects[at + 1] ?? 0) + (sizes[size + 1] ?? 0) * scale, objects[at + 2] ?? 0);
      sphere.radius = (sizes[size] ?? 0) * scale;
      const distance = eye.distanceTo(sphere.center);
      const seen = distance / (zoom * scale);
      if (seen > (sizes[size + 4] ?? 0)) continue;
      if (distance > KEEP_RANGE && !this.#frustum.intersectsSphere(sphere)) continue;
      const detail = seen < (sizes[size + 2] ?? 0) ? 0 : seen < (sizes[size + 3] ?? 0) ? 1 : 2;
      const near = distance < SHADOW_RANGE;
      stats.visible++;
      for (let layer = 0; layer < LAYERS.length; layer++) {
        const range = rangeAt(this.props[slot] ?? 0, detail, layer);
        const clusters = this.#ranges[range + 1] ?? 0;
        if (clusters > 0) list.add(layer, near, slot, this.#ranges[range] ?? 0, clusters);
      }
    }
  }
}

/** Radius of the ground a prop needs, by name. */
export const footprint = (prop: PropName): number => footprintOf(PROP_LIST[propNumber(prop)] ?? { build: () => undefined, solid: [] });

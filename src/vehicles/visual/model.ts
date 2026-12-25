/// <reference types="vite/client" />
/** Reads the files that `tools/blender/vehicles/` makes. */
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Box3, BufferAttribute, BufferGeometry, Mesh, type Object3D, Vector3 } from 'three/webgpu';
import { HANDLING } from '../physics/handling.ts';
import { BUMPERS, LOOKS, LOOSE, type Look, type ModelName, MODELS, type Pane, PANES } from './catalogue.ts';

/** What a triangle is made of. The same order as `SLOTS` in `tools/blender/vehicles/parts.py`. */
export const SLOTS = [
  'paint', 'trim', 'rubber', 'chrome', 'alloy', 'steel', 'tyre', 'under', 'cloth', 'dash', 'lining', 'reflector',
  'red', 'amber', 'clear', 'plate-front', 'plate-rear', 'badge', 'disc', 'window', 'gauge', 'cap', 'vinyl',
  'white', 'cream', 'black', 'gold', 'wood', 'strip-blue', 'strip-yellow', 'strip-green', 'strip-red', 'beacon',
  'sign-white', 'sign-blue', 'sign-yellow', 'sign-paint', 'sign-band', 'sign-lit', 'led',
  'glass', 'lens',
  // Not in the files: the shade on the road below, from `shadeOf`.
  'shade',
] as const;
export type Slot = (typeof SLOTS)[number];

/** Slots from here on are seen through. */
const SEE_THROUGH = SLOTS.indexOf('glass');
const FAR_SLOTS: ReadonlyMap<number, number> = new Map([[SEE_THROUGH, SLOTS.indexOf('window')], [SLOTS.indexOf('lens'), SLOTS.indexOf('clear')]]);
export const LEVELS = 4;
/** The closest levels of detail have doors and lids of their own. */
export const OPENING_LEVELS = 2;

/** One part, or one part's glass. Either may be missing. */
export interface Piece {
  readonly solid: BufferGeometry | undefined;
  readonly glass: BufferGeometry | undefined;
}

/** The parts of one level of detail by name. `whole` is the body with everything on it closed. */
export type Level = ReadonlyMap<string, Piece>;

interface Arrays {
  position: Float32Array;
  normal: Int16Array;
  uv: Float32Array;
  /** Slot, lamp, light that reaches it, and the number of its window for glass, or else that of its part: 0, or 1 + its place in `LOOSE`. */
  data: Uint8Array;
  index: Uint32Array;
}

const [LENS, UNDER, LINING] = [SLOTS.indexOf('lens'), SLOTS.indexOf('under'), SLOTS.indexOf('lining')];

/** Which window glass at this place belongs to. */
function paneOf(part: string, facing: Readonly<Vector3>, at: Readonly<Vector3>): Pane {
  if (part === 'boot' || part.startsWith('door-back')) return 'rear';
  const side = at.x < 0 ? 'left' : 'right';
  if (part.startsWith('door-front')) return `front-${side}`;
  if (part.startsWith('door-') || Math.abs(facing.x) > 0.6) return `rear-${side}`;
  return at.z < 0 ? 'windscreen' : 'rear';
}

/** Glass gets its place in its window as texture coordinates, from -1 to 1 both ways. */
function frameGlass({ position, uv, data }: Arrays): void {
  for (let pane = 0; pane < PANES.length; pane++) {
    const own: number[] = [];
    for (let i = 0; i < data.length / 4; i++) if (data[i * 4] === SEE_THROUGH && data[i * 4 + 3] === pane) own.push(i);
    const across = pane < 2 ? 0 : 2;
    [across, 1].forEach((axis, k) => {
      const places = own.map((i) => position[i * 3 + axis] ?? 0);
      const [low, high] = [places.reduce((a, b) => Math.min(a, b), Infinity), places.reduce((a, b) => Math.max(a, b), -Infinity)];
      own.forEach((i, n) => { uv[i * 2 + k] = (((places[n] ?? 0) - low) / Math.max(0.01, high - low)) * 2 - 1; });
    });
  }
}

function within(outline: readonly (readonly [number, number])[], z: number, y: number): boolean {
  let inside = false;
  outline.forEach(([az, ay], i) => {
    const [bz, by] = outline[(i + 1) % outline.length] ?? [az, ay];
    if (ay > y !== by > y && z < ((bz - az) * (y - ay)) / (by - ay) + az) inside = !inside;
  });
  return inside;
}

/** Takes the bumpers out of the body, which the files have in one piece. */
function takeBumpers(body: Arrays, { bumpers }: Look): Map<string, Arrays> {
  const taken = new Map<string, Arrays>();
  const kept: number[] = [];
  const own = BUMPERS.map((): number[] => []);
  for (let i = 0; i < body.index.length; i += 3) {
    const corners = body.index.subarray(i, i + 3);
    let [y, z] = [0, 0];
    for (const corner of corners) {
      y += (body.position[corner * 3 + 1] ?? 0) / 3;
      z += (body.position[corner * 3 + 2] ?? 0) / 3;
    }
    const slot = body.data[(corners[0] ?? 0) * 4];
    const which = slot === UNDER || slot === LINING ? -1 : BUMPERS.findIndex((name) => within(bumpers[name] ?? [], z, y));
    (own[which] ?? kept).push(...corners);
  }
  BUMPERS.forEach((name, i) => {
    const data = body.data.slice();
    for (let at = 0; at < data.length; at += 4) if ((data[at] ?? 0) < SEE_THROUGH) data[at + 3] = LOOSE.indexOf(name) + 1;
    taken.set(name, { ...body, data, index: Uint32Array.from(own[i] ?? []) });
  });
  taken.set('body', { ...body, index: Uint32Array.from(kept) });
  return taken;
}

/** What is behind the bumpers: a steel beam, and darkness. */
function beams({ bumpers }: Look): Arrays {
  const [position, normal, data, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  const box = (slot: Slot, [x, low, high]: readonly [number, number, number], [from, to]: readonly [number, number]): void => {
    const [middle, half] = [[0, (low + high) / 2, (from + to) / 2], [x, (high - low) / 2, Math.abs(to - from) / 2]];
    for (let axis = 0; axis < 3; axis++) {
      for (const side of [-1, 1]) {
        const start = position.length / 3;
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          const point = middle.slice();
          point[axis] = (point[axis] ?? 0) + side * (half[axis] ?? 0);
          point[u] = (point[u] ?? 0) + a * side * (half[u] ?? 0);
          point[v] = (point[v] ?? 0) + b * (half[v] ?? 0);
          position.push(...point);
          normal.push(...[0, 1, 2].map((k) => (k === axis ? side * 32767 : 0)), 0);
          data.push(SLOTS.indexOf(slot), 0, slot === 'steel' ? 120 : 20, 0);
        }
        index.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
    }
  };
  for (const name of BUMPERS) {
    const outline = bumpers[name];
    if (!outline) continue;
    const top = Math.max(...outline.map(([, y]) => y));
    const end = name === 'bumper-front' ? -1 : 1;
    // The outlines go past the car, by about as much as this.
    const edge = end * (Math.max(...outline.map(([z]) => Math.abs(z))) - (name === 'bumper-front' ? 0.44 : 0.42));
    box('steel', [0.62, top - 0.24, top - 0.12], [edge - end * 0.16, edge - end * 0.23]);
    box('under', [0.66, 0.2, top - 0.02], [edge - end * 0.26, edge - end * 0.3]);
  }
  return { position: Float32Array.from(position), normal: Int16Array.from(normal), uv: new Float32Array((position.length / 3) * 2), data: Uint8Array.from(data), index: Uint32Array.from(index) };
}

function decode(mesh: Mesh, level: number, part: string): Arrays {
  const { geometry, matrixWorld } = mesh;
  const [from, normals, uvs, data] = [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.getAttribute('uv'), geometry.getAttribute('_data')];
  const order = geometry.getIndex();
  if (!order) throw new Error(`${mesh.name} has no index`);
  const count = from.count;
  const result: Arrays = { position: new Float32Array(count * 3), normal: new Int16Array(count * 4), uv: new Float32Array(count * 2), data: new Uint8Array(count * 4), index: Uint32Array.from(order.array) };
  const [at, place] = [new Vector3(), new Vector3()];
  const number = LOOSE.findIndex((name) => name === part) + 1;
  for (let i = 0; i < count; i++) {
    place.copy(at.fromBufferAttribute(from, i).applyMatrix4(matrixWorld)).toArray(result.position, i * 3);
    at.fromBufferAttribute(normals, i).normalize().multiplyScalar(32767);
    result.normal.set([Math.round(at.x), Math.round(at.y), Math.round(at.z)], i * 4);
    result.uv.set([uvs.getX(i), uvs.getY(i)], i * 2);
    const slot = data.getX(i);
    // Far away there is nothing behind the glass to be seen.
    result.data.set([level < OPENING_LEVELS ? slot : (FAR_SLOTS.get(slot) ?? slot), data.getY(i), data.getZ(i), slot === SEE_THROUGH && level < OPENING_LEVELS ? PANES.indexOf(paneOf(part, at.divideScalar(32767), place)) : slot === LENS ? 0 : number], i * 4);
  }
  frameGlass(result);
  return result;
}

/** Joins the triangles that are seen through, or those that are not. */
function join(parts: readonly Arrays[], seeThrough: boolean): BufferGeometry | undefined {
  const kept = parts.map((part) => {
    const index: number[] = [];
    for (let i = 0; i < part.index.length; i += 3) {
      const [a = 0, b = 0, c = 0] = part.index.subarray(i, i + 3);
      if ((part.data[a * 4] ?? 0) >= SEE_THROUGH === seeThrough) index.push(a, b, c);
    }
    // Only the vertices that are still used.
    const renamed = new Map<number, number>();
    for (const corner of index) if (!renamed.has(corner)) renamed.set(corner, renamed.size);
    return { part, index, renamed };
  });
  const vertices = kept.reduce((sum, { renamed }) => sum + renamed.size, 0);
  if (vertices === 0) return undefined;
  const all: Arrays = {
    position: new Float32Array(vertices * 3), normal: new Int16Array(vertices * 4), uv: new Float32Array(vertices * 2), data: new Uint8Array(vertices * 4),
    index: new Uint32Array(kept.reduce((sum, { index }) => sum + index.length, 0)),
  };
  let [start, k] = [0, 0];
  for (const { part, index, renamed } of kept) {
    for (const [from, to] of renamed) {
      const at = start + to;
      all.position.set(part.position.subarray(from * 3, from * 3 + 3), at * 3);
      all.normal.set(part.normal.subarray(from * 4, from * 4 + 4), at * 4);
      all.uv.set(part.uv.subarray(from * 2, from * 2 + 2), at * 2);
      all.data.set(part.data.subarray(from * 4, from * 4 + 4), at * 4);
    }
    for (const corner of index) all.index[k++] = start + (renamed.get(corner) ?? 0);
    start += renamed.size;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(all.position, 3));
  geometry.setAttribute('normal', new BufferAttribute(all.normal, 4, true));
  geometry.setAttribute('uv', new BufferAttribute(all.uv, 2));
  geometry.setAttribute('data', new BufferAttribute(all.data, 4, true));
  geometry.setIndex(new BufferAttribute(all.index, 1));
  return geometry;
}

const piece = (parts: readonly Arrays[]): Piece => ({ solid: join(parts, false), glass: join(parts, true) });

/** The four wheels in their places on the car. The model is a right one, so those on the left face the other way. */
function wheelsOf(wheel: Arrays, model: ModelName): Arrays[] {
  const handling = HANDLING.get(model);
  if (!handling) return [];
  const { track, wheelbase, wheelRadius, bike } = handling;
  return (bike ? [1] : [-1, 1]).flatMap((side) => [-1, 1].map((end): Arrays => {
    const [position, normal] = [wheel.position.slice(), wheel.normal.slice()];
    for (let i = 0; i < position.length; i += 3) {
      position[i] = side * ((position[i] ?? 0) + (bike ? 0 : end < 0 ? track.front : track.rear) / 2);
      position[i + 1] = (position[i + 1] ?? 0) + wheelRadius;
      position[i + 2] = side * (position[i + 2] ?? 0) + (end * wheelbase) / 2;
    }
    for (let i = 0; i < normal.length; i += 4) {
      normal[i] = side * (normal[i] ?? 0);
      normal[i + 2] = side * (normal[i + 2] ?? 0);
    }
    return { ...wheel, position, normal };
  }));
}

/** Turns a loaded file into geometry that all parts of a batch can share. */
export function readModel(scene: Object3D, model: ModelName): Level[] {
  const look = LOOKS[model];
  scene.updateMatrixWorld(true);
  return Array.from({ length: LEVELS }, (_, level) => {
    const node = scene.getObjectByName(`LOD${String(level)}`);
    if (!node) throw new Error(`The model has no LOD${String(level)}`);
    const parts = new Map<string, Arrays>();
    for (const child of node.children) {
      child.traverse((object) => {
        const name = String(child.userData.name ?? child.name);
        if (object instanceof Mesh) parts.set(name, decode(object as Mesh, level, name));
      });
    }
    const body = parts.get('body');
    if (body) for (const [name, arrays] of takeBumpers(body, look)) parts.set(name, arrays);
    const pieces = new Map<string, Piece>();
    const closed = [...parts].filter(([name]) => name !== 'wheel' && name !== 'steer');
    const whole = piece(closed.map(([, arrays]) => arrays));
    if (whole.solid) pieces.set('shade', { solid: undefined, glass: shadeOf(whole.solid) });
    // From far away nobody sees wheels turn. As parts of the body they take no draw calls of their own.
    const wheel = parts.get('wheel');
    const far = level >= OPENING_LEVELS && wheel;
    pieces.set('whole', far ? piece([...closed.map(([, arrays]) => arrays), ...wheelsOf(wheel, model)]) : whole);
    for (const [name, arrays] of parts) if (level < OPENING_LEVELS) pieces.set(name, piece(name === 'body' ? [arrays, beams(look)] : [arrays]));
    return pieces;
  });
}

/** A flat sheet that darkens the road under a car. Its `uv` is metres inwards from the car's edge, across and along. */
export function shadeOf(whole: BufferGeometry): BufferGeometry {
  whole.computeBoundingBox();
  const { min, max } = whole.boundingBox ?? new Box3();
  // Mirrors stick out, but throw no shade to speak of.
  const [half, spread, steps] = [Math.min(-min.x, max.x) - 0.12, 0.34, 6];
  const [position, uv]: [number[], number[]] = [[], []];
  const index: number[] = [];
  const along = (t: number, low: number, high: number): number => low - spread + (high - low + spread * 2) * t;
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      const [x, z] = [along(i / steps, -half, half), along(j / steps, min.z, max.z)];
      position.push(x, 0, z);
      uv.push(half - Math.abs(x), Math.min(z - min.z, max.z - z));
      const k = i * (steps + 1) + j;
      if (i < steps && j < steps) index.push(k, k + 1, k + steps + 1, k + 1, k + steps + 2, k + steps + 1);
    }
  }
  const count = position.length / 3;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(Int16Array.from({ length: count * 4 }, (_, i) => (i % 4 === 1 ? 32767 : 0)), 4, true));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('data', new BufferAttribute(Uint8Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? SLOTS.indexOf('shade') : i % 4 === 2 ? 255 : 0)), 4, true));
  geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return geometry;
}

const URLS = import.meta.glob<string>('../../../assets/vehicles/*.glb', { eager: true, query: '?url', import: 'default' });

export async function loadModels(): Promise<ReadonlyMap<ModelName, readonly Level[]>> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return new Map(await Promise.all(MODELS.map(async (name) => {
    const url = URLS[`../../../assets/vehicles/${name}.glb`];
    if (url === undefined) throw new Error(`There is no assets/vehicles/${name}.glb`);
    return [name, readModel((await loader.loadAsync(url)).scene, name)] as const;
  })));
}

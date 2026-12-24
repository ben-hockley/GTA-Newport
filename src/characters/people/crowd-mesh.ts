/**
 * Everyone who is not right in front of the camera, in one mesh and so in one draw call, plus one for each shadow
 * map. Each person has their own part of the vertices, and the shader moves it with the bones of that person. The list
 * of triangles names the parts of those who are drawn.
 */
import { attribute, cross, Fn, normalLocal, positionGeometry, storage, vec3, vec4 } from 'three/tsl';
import { BufferAttribute, BufferGeometry, type Camera, DynamicDrawUsage, Frustum, Matrix4, Mesh, type MeshPhysicalNodeMaterial, type Node, Sphere, StorageBufferAttribute, Vector3 } from 'three/webgpu';
import type { PersonGeometry } from '../appearance/assemble.ts';
import { BONES } from '../appearance/kit.ts';
import type { Person, SharedMesh } from '../appearance/person.ts';
import { Pool } from './pool.ts';

/** Most people at once. */
export const PEOPLE = 160;
/** Most people at the middle level of detail. The rest have the coarsest. */
const CLOSER = 44;
/** Vertices kept for one person at each level. A test compares them with what people have. */
export const VERTICES = { 1: 3100, 2: 900 } as const;
const TOTAL = PEOPLE * VERTICES[2] + CLOSER * VERTICES[1];
const INDICES = PEOPLE * 900 * 3 + CLOSER * 3700 * 3;
/** Three rows of a matrix for each bone. */
const BONE_FLOATS = BONES.length * 12;
/** Position, turn, and how far they have moved since the last frame. */
const PLACE_FLOATS = 12;
/** Metres around the camera in which people off screen are drawn, because their shadows may be on it. */
const BESIDE = 16;

type Name = 'position' | 'normal' | 'uv' | 'skinIndex' | 'skinWeight' | 'tintA' | 'tintB';

interface Part {
  first: number;
  /** In the pool of its level. */
  place: number;
  index: Uint32Array;
}

class Member {
  readonly person: Person;
  readonly slot: number;
  readonly parts: (Part | undefined)[] = [];
  level = 0;
  drawn = false;
  /** Where they were in the last frame. */
  readonly before = new Vector3(Infinity);

  constructor(person: Person, slot: number) {
    this.person = person;
    this.slot = slot;
  }
}

const view = new Matrix4();
const frustum = new Frustum();
const ball = new Sphere(new Vector3(), 1.5);

type V3 = Node<'vec3'>;
type V4 = Node<'vec4'>;

export class CrowdMesh implements SharedMesh {
  readonly mesh: Mesh;
  readonly #slots = new Pool(PEOPLE);
  readonly #places = { 1: new Pool(CLOSER), 2: new Pool(PEOPLE) };
  readonly #members = new Map<Person, Member>();
  readonly #geometry = new BufferGeometry();
  readonly #attributes: Readonly<Record<Name, BufferAttribute>>;
  readonly #who = new BufferAttribute(new Uint32Array(TOTAL), 1);
  readonly #index = new BufferAttribute(new Uint32Array(INDICES), 1).setUsage(DynamicDrawUsage);
  readonly #bones = new StorageBufferAttribute(new Float32Array(PEOPLE * BONE_FLOATS), 4);
  readonly #at = new StorageBufferAttribute(new Float32Array(PEOPLE * PLACE_FLOATS), 4);
  #changed = true;

  /** `createMaterial` gets the position and the displacement since the last frame. */
  constructor(createMaterial: (position: V3, moved: V3) => MeshPhysicalNodeMaterial) {
    const made = (array: Float32Array | Int8Array | Uint8Array, size: number, normalized = false): BufferAttribute => new BufferAttribute(array, size, normalized);
    this.#attributes = {
      position: made(new Float32Array(TOTAL * 3), 3),
      normal: made(new Int8Array(TOTAL * 4), 4, true),
      uv: made(new Float32Array(TOTAL * 2), 2),
      skinIndex: made(new Uint8Array(TOTAL * 4), 4),
      skinWeight: made(new Uint8Array(TOTAL * 4), 4, true),
      tintA: made(new Uint8Array(TOTAL * 4), 4, true),
      tintB: made(new Uint8Array(TOTAL * 4), 4, true),
    };
    for (const [name, each] of Object.entries(this.#attributes)) this.#geometry.setAttribute(name, each);
    this.#geometry.setAttribute('who', this.#who);
    this.#geometry.setIndex(this.#index);
    this.#geometry.setDrawRange(0, 0);
    const { position, moved } = skin(this.#bones, this.#at);
    this.mesh = new Mesh(this.#geometry, createMaterial(position, moved));
    this.mesh.name = 'crowd';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }

  /** How many people have a place here. */
  get size(): number {
    return this.#members.size;
  }

  /** Triangles in the latest frame. */
  get triangles(): number {
    return this.#geometry.drawRange.count / 3;
  }

  show(person: Person, level: number, build: (level: number) => PersonGeometry): boolean {
    let member = this.#members.get(person);
    if (level === 0) {
      if (member) this.#set(member, 0);
      return false;
    }
    if (!member) {
      const slot = this.#slots.take();
      if (slot === undefined) return false;
      member = new Member(person, slot);
      this.#members.set(person, member);
    }
    if (level === 1 && !member.parts[1] && !this.#put(member, 1, build)) level = 2;
    if (level === 2 && !member.parts[2]) this.#put(member, 2, build);
    // The better level's room is scarce.
    if (level === 2) this.#drop(member, 1);
    this.#set(member, level);
    return true;
  }

  forget(person: Person): void {
    const member = this.#members.get(person);
    if (!member) return;
    this.#drop(member, 1);
    this.#drop(member, 2);
    this.#slots.give(member.slot);
    this.#members.delete(person);
    this.#changed = true;
  }

  #set(member: Member, level: number): void {
    if (member.level === level) return;
    member.level = level;
    this.#changed = true;
  }

  #drop(member: Member, level: 1 | 2): void {
    const part = member.parts[level];
    if (!part) return;
    this.#places[level].give(part.place);
    member.parts[level] = undefined;
  }

  #put(member: Member, level: 1 | 2, build: (level: number) => PersonGeometry): boolean {
    const place = this.#places[level].take();
    if (place === undefined) return false;
    const data = build(level);
    const count = data.position.length / 3;
    const room = VERTICES[level];
    if (count > room) throw new Error(`someone has ${String(count)} vertices at level ${String(level)}, and there is room for ${String(room)}`);
    const first = level === 2 ? place * room : PEOPLE * VERTICES[2] + place * room;
    for (const [name, each] of Object.entries(this.#attributes)) {
      const from = data[name as Name];
      each.array.set(from, first * each.itemSize);
      each.addUpdateRange(first * each.itemSize, from.length);
      each.needsUpdate = true;
    }
    this.#who.array.fill(member.slot, first, first + count);
    this.#who.addUpdateRange(first, count);
    this.#who.needsUpdate = true;
    member.parts[level] = { first, place, index: data.index };
    return true;
  }

  /** Once a frame, after everyone has been animated. */
  update(camera: Camera): void {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view, camera.coordinateSystem, camera.reversedDepth);
    const at = this.#at.array as Float32Array;
    for (const member of this.#members.values()) {
      const { object } = member.person;
      const { position, quaternion } = object;
      ball.center.copy(position).y += 0.9;
      const drawn = member.level > 0 && object.visible && (camera.position.distanceToSquared(position) < BESIDE * BESIDE || frustum.intersectsSphere(ball));
      if (drawn !== member.drawn) {
        member.drawn = drawn;
        this.#changed = true;
      }
      const { before } = member;
      if (!drawn) {
        before.copy(position);
        continue;
      }
      // Whoever has just been put somewhere has not flown there.
      if (before.distanceToSquared(position) > 1) before.copy(position);
      const p = member.slot * PLACE_FLOATS;
      at[p] = position.x;
      at[p + 1] = position.y;
      at[p + 2] = position.z;
      at[p + 4] = quaternion.x;
      at[p + 5] = quaternion.y;
      at[p + 6] = quaternion.z;
      at[p + 7] = quaternion.w;
      at[p + 8] = position.x - before.x;
      at[p + 9] = position.y - before.y;
      at[p + 10] = position.z - before.z;
      before.copy(position);
      this.#at.addUpdateRange(p, PLACE_FLOATS);
      this.#at.needsUpdate = true;
      this.#pose(member);
    }
    if (this.#changed) this.#list();
  }

  #pose({ slot, person: { skeleton } }: Member): void {
    // Copies the pose if there is a new one.
    skeleton.update();
    const from = skeleton.boneMatrices;
    if (!from) return;
    const to = this.#bones.array as Float32Array;
    const start = slot * BONE_FLOATS;
    for (let bone = 0; bone < BONES.length; bone++) {
      const [i, o] = [bone * 16, start + bone * 12];
      for (let row = 0; row < 3; row++) {
        to[o + row * 4] = from[i + row] ?? 0;
        to[o + row * 4 + 1] = from[i + 4 + row] ?? 0;
        to[o + row * 4 + 2] = from[i + 8 + row] ?? 0;
        to[o + row * 4 + 3] = from[i + 12 + row] ?? 0;
      }
    }
    this.#bones.addUpdateRange(start, BONE_FLOATS);
    this.#bones.needsUpdate = true;
  }

  /** Writes the triangles of everyone who is drawn. */
  #list(): void {
    this.#changed = false;
    const to = this.#index.array;
    let count = 0;
    for (const { drawn, level, parts } of this.#members.values()) {
      const part = drawn ? parts[level] : undefined;
      if (!part) continue;
      const { index, first } = part;
      for (let i = 0; i < index.length; i++) to[count++] = (index[i] ?? 0) + first;
    }
    this.#geometry.setDrawRange(0, count);
    this.mesh.visible = count > 0;
    if (count === 0) return;
    this.#index.clearUpdateRanges();
    this.#index.addUpdateRange(0, count);
    this.#index.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.#geometry.dispose();
    (this.mesh.material as MeshPhysicalNodeMaterial).dispose();
  }
}

const turned = (q: V4, p: V3): V3 => p.add(cross(q.xyz, cross(q.xyz, p).add(p.mul(q.w))).mul(2)) as V3;

/** The place of a vertex in the world. Working it out turns the normal as well. */
function skin(bones: StorageBufferAttribute, places: StorageBufferAttribute): { position: V3; moved: V3 } {
  const boneRows = storage(bones, 'vec4').toReadOnly();
  const placeRows = storage(places, 'vec4').toReadOnly();
  const who = attribute<'uint'>('who', 'uint');
  const joints = attribute<'uvec4'>('skinIndex', 'uvec4');
  const weights = attribute<'vec4'>('skinWeight', 'vec4');
  const place = (row: number): V4 => placeRows.element(who.mul(3).add(row)) as unknown as V4;
  const position = Fn(() => {
    const row = (n: number): V4 => {
      const of = (joint: Node<'uint'>, weight: Node<'float'>): V4 => (boneRows.element(who.mul(BONES.length).add(joint).mul(3).add(n)) as unknown as V4).mul(weight) as V4;
      return of(joints.x, weights.x).add(of(joints.y, weights.y)).add(of(joints.z, weights.z)).add(of(joints.w, weights.w)).toVar() as unknown as V4;
    };
    const rows = [row(0), row(1), row(2)] as const;
    const by = (v: V4): V3 => vec3(rows[0].dot(v), rows[1].dot(v), rows[2].dot(v)) as V3;
    const turn = place(1).toVar() as unknown as V4;
    normalLocal.assign(turned(turn, by(vec4(normalLocal, 0) as V4)));
    return turned(turn, by(vec4(positionGeometry, 1) as V4)).add(place(0).xyz);
  })() as unknown as V3;
  return { position, moved: place(2).xyz as V3 };
}

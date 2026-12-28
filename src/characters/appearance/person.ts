/** People in the scene: one skeleton, and one mesh per level of detail. */
import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  Group,
  type MeshPhysicalNodeMaterial,
  type Node,
  PerspectiveCamera,
  type Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type WebGPURenderer,
} from 'three/webgpu';
import { type Appearance, assemble, type PersonGeometry } from './assemble.ts';
import { type Kits, LEVELS, loadKits } from './kit.ts';
import { createPersonMaterial, personSurface, type Surface } from './material.ts';
import { applyPose, createSkeleton, HIPS, type Pose } from './skeleton.ts';
import { type CharacterTextures, loadCharacterTextures } from './textures.ts';

/** Metres from the camera, at a 50° view, beyond which the next level takes over. */
export const LEVEL_DISTANCE = [9, 26] as const;
/** Beyond this, use an impostor. */
export const IMPOSTOR_DISTANCE = 60;
const REFERENCE_VIEW = Math.tan((25 * Math.PI) / 180);

function toGeometry(from: PersonGeometry): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(from.position, 3));
  geometry.setAttribute('normal', new BufferAttribute(from.normal, 4, true));
  geometry.setAttribute('uv', new BufferAttribute(from.uv, 2));
  geometry.setAttribute('skinIndex', new BufferAttribute(from.skinIndex, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(from.skinWeight, 4, true));
  geometry.setAttribute('tintA', new BufferAttribute(from.tintA, 4, true));
  geometry.setAttribute('tintB', new BufferAttribute(from.tintB, 4, true));
  geometry.setIndex(new BufferAttribute(from.index, 1));
  return geometry;
}

/** Draws many people at once: `src/characters/people/crowd-mesh.ts`. */
export interface SharedMesh {
  /** Shows someone at a level of detail. Returns false if they have to be drawn by themselves. */
  show(person: Person, level: number, build: (level: number) => PersonGeometry): boolean;
  forget(person: Person): void;
}

export class Person {
  /** Put this where the person stands, turned so that -z is forward. */
  readonly object = new Group();
  appearance: Appearance;
  readonly skeleton: Skeleton;
  #build!: (level: number) => PersonGeometry;
  readonly #material: MeshPhysicalNodeMaterial;
  readonly #meshes: (SkinnedMesh | undefined)[] = [];
  readonly #hips = new Vector3();
  #lift = 0;
  #level = -1;
  readonly #shared: SharedMesh | undefined;

  constructor(appearance: Appearance, build: (level: number) => PersonGeometry, material: MeshPhysicalNodeMaterial, level = 0, shared?: SharedMesh) {
    this.appearance = appearance;
    this.#shared = shared;
    this.#use(build);
    this.#material = material;
    this.skeleton = createSkeleton(appearance.kit, appearance.body);
    const root = this.skeleton.bones[HIPS];
    if (!root) throw new Error('the skeleton has no hips');
    this.object.add(root);
    this.#hips.copy(root.position);
    this.setLevel(level);
    this.#hips.y += this.#lift;
    root.position.copy(this.#hips);
  }

  #use(build: (level: number) => PersonGeometry): void {
    this.#build = (wanted) => {
      const data = build(wanted);
      // Soles have a thickness, so shoes lift their wearer.
      if (this.#level < 0) this.#lift = -data.floor;
      return data;
    };
  }

  /** Other clothes on the same body. `PeopleFactory.dress` calls it. */
  change(appearance: Appearance, build: (level: number) => PersonGeometry): void {
    const [level, lift] = [this.#level, this.#lift];
    this.#shared?.forget(this);
    for (const mesh of this.#meshes) {
      mesh?.geometry.dispose();
      mesh?.removeFromParent();
    }
    this.#meshes.length = 0;
    this.appearance = appearance;
    this.#use(build);
    this.#level = -1;
    this.setLevel(level);
    this.#hips.y += this.#lift - lift;
  }

  get level(): number {
    return this.#level;
  }

  /** 0 is the most detailed. Builds the mesh the first time a level is asked for. */
  setLevel(level: number): void {
    if (level === this.#level) return;
    let mesh = this.#meshes[level];
    const shown = this.#meshes[this.#level];
    if (this.#shared?.show(this, level, this.#build)) {
      if (shown) this.object.remove(shown);
      this.#level = level;
      return;
    }
    if (!mesh) {
      const data = this.#build(level);
      mesh = new SkinnedMesh(toGeometry(data), this.#material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.bind(this.skeleton, mesh.matrixWorld);
      // Working the bounds out from the pose would cost more than drawing someone just off screen.
      mesh.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.35);
      this.#meshes[level] = mesh;
    }
    if (shown) this.object.remove(shown);
    this.object.add(mesh);
    this.#level = level;
  }

  /** Chooses the level by how large the person is on screen. */
  updateLevel(camera: Camera): void {
    const view = Math.tan(((camera instanceof PerspectiveCamera ? camera.fov : 50) * Math.PI) / 360) / REFERENCE_VIEW;
    const distance = camera.position.distanceTo(this.object.position) * view;
    const found = LEVEL_DISTANCE.findIndex((limit) => distance < limit);
    this.setLevel(found < 0 ? LEVELS - 1 : found);
  }

  /** Takes a pose, or a mix of two. */
  pose(pose: Pose, next?: Pose, share?: number): void {
    applyPose(this.skeleton, this.#hips, pose, next, share);
  }

  /** Drawn triangles at the current level. */
  get triangles(): number {
    return (this.#meshes[this.#level]?.geometry.getIndex()?.count ?? 0) / 3;
  }

  dispose(): void {
    this.#shared?.forget(this);
    for (const mesh of this.#meshes) mesh?.geometry.dispose();
    this.skeleton.dispose();
    this.object.removeFromParent();
  }
}

let common: Promise<PeopleFactory> | undefined;

/** Makes people. Load one and keep it, because it holds the kits, textures and materials. */
export class PeopleFactory {
  readonly kits: Kits;
  /** What the crowd's texture layers say about each point. */
  readonly crowdSurface: Surface;
  /** Makes the material for a mesh of many people. */
  readonly createCrowdMaterial: (position: Node<'vec3'>, moved: Node<'vec3'>) => MeshPhysicalNodeMaterial;
  readonly #materials: Record<'crowd' | 'player', MeshPhysicalNodeMaterial>;

  constructor(kits: Kits, materials: Record<'crowd' | 'player', MeshPhysicalNodeMaterial>, crowd: CharacterTextures) {
    this.kits = kits;
    this.crowdSurface = personSurface(crowd);
    this.createCrowdMaterial = (position, moved) => createPersonMaterial(crowd, { position, moved });
    this.#materials = materials;
  }

  static async load(renderer: WebGPURenderer): Promise<PeopleFactory> {
    const [kits, crowd, player] = await Promise.all([
      loadKits(),
      loadCharacterTextures(renderer, 'crowd'),
      loadCharacterTextures(renderer, 'player'),
    ]);
    return new PeopleFactory(kits, { crowd: createPersonMaterial(crowd), player: createPersonMaterial(player) }, crowd);
  }

  /** The one that the game uses, whoever asks first. */
  static shared(renderer: WebGPURenderer): Promise<PeopleFactory> {
    common ??= PeopleFactory.load(renderer);
    return common;
  }

  #builder(appearance: Appearance): (level: number) => PersonGeometry {
    const levels = this.kits[appearance.kit];
    return (level) => {
      const pieces = levels[level];
      if (!pieces) throw new Error(`no level ${String(level)}`);
      return assemble(pieces, appearance);
    };
  }

  /** Changes what someone wears. Their kit and body stay as they are. */
  dress(person: Person, worn: Appearance['worn']): void {
    const appearance = { ...person.appearance, worn };
    person.change(appearance, this.#builder(appearance));
  }

  /** `level` is the first level of detail to build. With `shared`, all but the finest are drawn there. */
  create(appearance: Appearance, level = 0, shared?: SharedMesh): Person {
    return new Person(appearance, this.#builder(appearance), this.#materials[appearance.kit === 'player' ? 'player' : 'crowd'], level, shared);
  }
}

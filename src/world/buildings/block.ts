import { BufferAttribute, BufferGeometry, type Frustum, type FrustumArray, Group, type Material, Mesh, MeshBasicNodeMaterial, type PerspectiveCamera } from 'three/webgpu';
import type { Level } from './builder.ts';
import { decalCells, readDecals } from './decals.ts';
import { generateBuilding } from './generate.ts';
import type { Kit } from './kit.ts';
import { loadKit } from './load.ts';
import type { SurfaceName } from './looks.ts';
import { BuildingMaterials } from './materials.ts';
import { type Merged, mergeBuildings } from './merge.ts';
import type { Plot } from './plot.ts';

const NO_SHADOW = new Set<SurfaceName>(['sign', 'decal']);

function toGeometry({ position, normal, uv, tint, grime, room, pane, index }: Merged): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setAttribute('tint', new BufferAttribute(tint, 4, true));
  geometry.setAttribute('grime', new BufferAttribute(grime, 1));
  if (room) geometry.setAttribute('room', new BufferAttribute(room, 4));
  if (pane) geometry.setAttribute('pane', new BufferAttribute(pane, 4));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Only the shapes, joined. */
function shadowGeometry(parts: readonly Merged[]): BufferGeometry {
  const total = (of: (part: Merged) => number): number => parts.reduce((sum, part) => sum + of(part), 0);
  const position = new Float32Array(total((part) => part.position.length));
  const index = new Uint32Array(total((part) => part.index.length));
  let [at, k] = [0, 0];
  for (const part of parts) {
    position.set(part.position, at);
    for (const corner of part.index) index[k++] = corner + at / 3;
    at += part.position.length;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Shadow maps wider than this, in metres, are too coarse to show more than plain walls and roofs. */
const WIDE_SHADOW = 140;

/** Which views a mesh is drawn in. */
interface Views {
  /** What the player sees. */
  scene: boolean;
  /** The sharp shadow map around the camera. */
  near: boolean;
  /** The wide ones further out. */
  far: boolean;
}

/**
 * A mesh that is drawn in some views only. Layers could do that, but then every light in the game
 * would have to know about them. The sun's maps are told by their parallel sides, so a lamp that casts
 * shadows would count as `scene`.
 */
class ViewMesh extends Mesh<BufferGeometry, Material> {
  readonly views: Views = { scene: true, near: true, far: true };

  override intersectsFrustum(frustum: Frustum | FrustumArray): boolean {
    if ('planes' in frustum && !this.views[viewOf(frustum)]) return false;
    return super.intersectsFrustum(frustum);
  }
}

function viewOf({ planes: [right, left] }: Frustum): keyof Views {
  if (!right || !left || right.normal.dot(left.normal) > -0.9999) return 'scene';
  return right.constant + left.constant > WIDE_SHADOW ? 'far' : 'near';
}

/** What blocks are made from: the kit and the materials. Make one, and share it. */
export class BuildingFactory {
  readonly kit: Kit;
  readonly materials: Pick<BuildingMaterials, 'get' | 'dispose'>;
  /** Draws nothing itself, but still casts a shadow. */
  readonly #unseen = new MeshBasicNodeMaterial({ name: 'building-shadow', colorWrite: false, depthWrite: false });

  /** For tests. The game calls `load`. */
  constructor(kit: Kit, own: Pick<BuildingMaterials, 'get' | 'dispose'> = new BuildingMaterials()) {
    this.kit = kit;
    this.materials = own;
  }

  /** Call once the material library is ready, so in a system's `init`. */
  static async load(): Promise<BuildingFactory> {
    readDecals();
    if (decalCells.size === 0) throw new Error('The decal atlas is missing');
    return new BuildingFactory(await loadKit());
  }

  /** One mesh per material for all these buildings together. The caller disposes the geometries. */
  async build(plots: readonly Plot[], level: Level): Promise<Group> {
    const group = new Group();
    const centre = middle(plots);
    group.position.set(...centre);
    const merged = mergeBuildings(plots.map((plot) => generateBuilding(plot, level, this.kit)), centre);
    const meshes = await Promise.all(
      [...merged].map(async ([name, data]) => {
        const mesh = new ViewMesh(toGeometry(data), await this.materials.get(name));
        mesh.name = name;
        mesh.castShadow = !NO_SHADOW.has(name);
        mesh.receiveShadow = true;
        return mesh;
      }),
    );
    group.add(...meshes);
    if (level < 2) {
      // One plain mesh, a level simpler, throws the shadow for all of them.
      for (const mesh of meshes) mesh.castShadow = false;
      const solid = mergeBuildings(plots.map((plot) => generateBuilding(plot, level === 0 ? 1 : 2, this.kit)), centre);
      const caster = new ViewMesh(shadowGeometry([...solid].flatMap(([name, data]) => (NO_SHADOW.has(name) ? [] : [data]))), this.#unseen);
      caster.name = 'shadow';
      caster.castShadow = true;
      caster.views.scene = false;
      group.add(caster);
    }
    group.traverse((object) => {
      object.updateMatrix();
      object.matrixAutoUpdate = false;
    });
    return group;
  }

  dispose(): void {
    this.materials.dispose();
    this.#unseen.dispose();
  }
}

const middle = (plots: readonly Plot[]): [number, number, number] => {
  const mean = (of: (plot: Plot) => number): number => plots.reduce((sum, plot) => sum + of(plot), 0) / Math.max(plots.length, 1);
  return [mean(({ x }) => x), mean(({ y }) => y), mean(({ z }) => z)];
};

/** Up to these distances, in metres, buildings are drawn at levels 0, 1 and 2. */
export const LEVEL_DISTANCES = [26, 75, 340] as const;
/** Buildings have to be this much closer or further before they change back, so that they cannot flicker. */
const HOLD = 6;

export function levelAt(distance: number, current?: Level): Level {
  for (const level of [0, 1, 2] as const) {
    const limit = LEVEL_DISTANCES[level];
    if (distance < limit + (current !== undefined && current <= level ? HOLD : 0)) return level;
  }
  return 3;
}

/** From the nearest of the buildings. */
export function distanceTo(plots: readonly Plot[], x: number, z: number): number {
  let nearest = Infinity;
  for (const plot of plots) {
    // How far beyond its front, back and sides the point is, along its own axes.
    const [c, s] = [Math.cos(plot.turn), Math.sin(plot.turn)];
    const [dx, dz] = [x - plot.x, z - plot.z];
    const aside = Math.abs(dx * c - dz * s) - plot.width / 2;
    const behind = dx * s + dz * c;
    const along = Math.max(behind - plot.depth, -behind);
    nearest = Math.min(nearest, Math.hypot(Math.max(aside, 0), Math.max(along, 0)));
  }
  return nearest;
}

/** Neighbouring buildings that are drawn together, at one level at a time. */
class Part {
  readonly object = new Group();
  readonly plots: readonly Plot[];
  readonly #factory: BuildingFactory;
  readonly #views: Partial<Views>;
  readonly #levels = new Map<Level, Group>();
  #shown: Level | undefined;
  #wanted: Level | undefined;
  #disposed = false;

  constructor(factory: BuildingFactory, plots: readonly Plot[], views: Partial<Views>) {
    this.#factory = factory;
    this.plots = plots;
    this.#views = views;
    this.object.matrixAutoUpdate = false;
  }

  get level(): Level | undefined {
    return this.#shown;
  }

  get busy(): boolean {
    return this.#wanted !== this.#shown;
  }

  /** Shows a level, making it first if need be. Until it is ready the old one stays. */
  async show(level: Level): Promise<void> {
    this.#wanted = level;
    let group = this.#levels.get(level);
    if (!group) {
      group = await this.#factory.build(this.plots, level);
      if (this.#disposed) {
        free(group);
        return;
      }
      const twin = this.#levels.get(level);
      if (twin) free(group);
      group = twin ?? group;
      this.#levels.set(level, group);
      for (const mesh of group.children) if (mesh instanceof ViewMesh) Object.assign(mesh.views, this.#views);
    }
    // Something else may have been asked for in the meantime.
    if (level !== this.#wanted) return;
    this.#shown = level;
    this.object.clear();
    this.object.add(group);
    // Detail that is two steps away will not be needed soon.
    for (const [other, unused] of this.#levels) {
      if (Math.abs(other - level) < 2 || other === 3) continue;
      free(unused);
      this.#levels.delete(other);
    }
  }

  /** Changes the views that all its levels are drawn in. */
  see(views: Partial<Views>): void {
    Object.assign(this.#views, views);
    for (const { children } of this.#levels.values()) {
      for (const mesh of children) if (mesh instanceof ViewMesh) Object.assign(mesh.views, views);
    }
  }

  /** Frees everything it made. `show` makes it again. */
  clear(): void {
    this.object.clear();
    for (const group of this.#levels.values()) free(group);
    this.#levels.clear();
    this.#shown = this.#wanted = undefined;
  }

  dispose(): void {
    this.#disposed = true;
    this.object.removeFromParent();
    this.clear();
  }
}

/** Side of a block, and of the parts it falls into close by, in metres. */
export const BLOCK_SIZE = 96;
const PART_SIZE = 48;
/** The parts of a block this far away are freed. */
const FORGET = 150;

/** A part that is not at the level it should be. */
interface Job {
  part: Part;
  level: Level;
  distance: number;
}

/**
 * The buildings of one square. From a distance it is a single mesh. Near the camera its parts are drawn
 * instead, each at its own level, but that single mesh still throws the shadows in the wide shadow maps.
 */
export class BuildingBlock {
  readonly object = new Group();
  readonly #plots: readonly Plot[];
  readonly #whole: Part;
  readonly #parts: readonly Part[];
  readonly #near = new Group();
  #split = false;

  constructor(factory: BuildingFactory, plots: readonly Plot[]) {
    this.#plots = plots;
    this.#whole = new Part(factory, plots, {});
    this.#parts = divide(plots, PART_SIZE).map((own) => new Part(factory, own, { far: false }));
    this.#near.add(...this.#parts.map(({ object }) => object));
    this.#near.visible = false;
    this.object.add(this.#whole.object, this.#near);
  }

  /** Whether something is being made. */
  get busy(): boolean {
    return this.#whole.busy || this.#parts.some(({ busy }) => busy);
  }

  /** Adds what has to be made or shown for a camera at x and z. */
  plan(x: number, z: number, jobs: Job[]): void {
    const distance = distanceTo(this.#plots, x, z);
    const level = levelAt(distance, this.#split ? 1 : this.#whole.level);
    const whole = level === 3 ? 3 : 2;
    if (this.#whole.level !== whole) jobs.push({ part: this.#whole, level: whole, distance });
    this.#split = level < 2;
    if (this.#split) {
      for (const part of this.#parts) {
        const own = distanceTo(part.plots, x, z);
        const wanted = Math.min(levelAt(own, part.level), 2) as Level;
        if (part.level !== wanted) jobs.push({ part, level: wanted, distance: own });
      }
    }
    if (distance > FORGET && !this.#near.visible && !this.busy) for (const part of this.#parts) if (part.level !== undefined) part.clear();
  }

  /** Shows one level whatever the distance. */
  async fix(level: Level): Promise<void> {
    this.#split = level < 2;
    await Promise.all([this.#whole.show(this.#split ? 2 : level), ...(this.#split ? this.#parts.map((part) => part.show(level)) : [])]);
    this.swap();
  }

  /** Swaps between the single mesh and the parts, once what it swaps to is there. */
  swap(): void {
    const near = this.#split ? this.#parts.every(({ level }) => level !== undefined) : this.#near.visible && this.#whole.level === undefined;
    if (near === this.#near.visible) return;
    this.#near.visible = near;
    this.#whole.see({ scene: !near, near: !near });
  }

  dispose(): void {
    this.#whole.dispose();
    for (const part of this.#parts) part.dispose();
    this.object.removeFromParent();
  }
}

function free(group: Group): void {
  for (const child of group.children) if (child instanceof Mesh) (child as Mesh).geometry.dispose();
}

/** Plots by the square of a grid that they stand in. */
export function divide(plots: readonly Plot[], cell: number = BLOCK_SIZE): Plot[][] {
  const cells = new Map<string, Plot[]>();
  for (const plot of plots) {
    const key = `${String(Math.floor(plot.x / cell))},${String(Math.floor(plot.z / cell))}`;
    const own = cells.get(key);
    if (own) own.push(plot);
    else cells.set(key, [plot]);
  }
  return [...cells.values()];
}

/** How far the camera moves, in metres, before levels are worked out again. */
const STEP = 1;

/** Divides plots into blocks by a grid, and keeps everything at the right level for the camera. */
export class BuildingField {
  readonly object = new Group();
  readonly blocks: readonly BuildingBlock[];
  readonly #jobs: Job[] = [];
  #x = Infinity;
  #z = Infinity;
  #working = false;

  constructor(factory: BuildingFactory, plots: readonly Plot[]) {
    this.blocks = divide(plots).map((own) => new BuildingBlock(factory, own));
    this.object.add(...this.blocks.map(({ object }) => object));
  }

  /** Brings everything to its level at once. */
  async settle({ position }: PerspectiveCamera): Promise<void> {
    this.#plan(position.x, position.z);
    await Promise.all(this.#jobs.map(({ part, level }) => part.show(level)));
    this.#jobs.length = 0;
    for (const block of this.blocks) block.swap();
  }

  /** Shows everything at one level, to look at it. Do not call `update` as well. */
  async fix(level: Level): Promise<void> {
    await Promise.all(this.blocks.map((block) => block.fix(level)));
  }

  /** Once per frame. Makes one thing at a time, the nearest that is needed, to keep frames short. */
  update({ position }: PerspectiveCamera): void {
    if (this.#working) return;
    if (this.#jobs.length === 0 && Math.hypot(position.x - this.#x, position.z - this.#z) < STEP) return;
    this.#plan(position.x, position.z);
    let next: Job | undefined;
    for (const job of this.#jobs) if (!next || job.distance < next.distance) next = job;
    if (!next) return;
    this.#working = true;
    next.part
      .show(next.level)
      .catch((error: unknown) => {
        console.error(error);
      })
      .finally(() => {
        this.#working = false;
        for (const block of this.blocks) block.swap();
      });
  }

  #plan(x: number, z: number): void {
    [this.#x, this.#z] = [x, z];
    this.#jobs.length = 0;
    for (const block of this.blocks) {
      block.plan(x, z, this.#jobs);
      block.swap();
    }
  }

  dispose(): void {
    for (const block of this.blocks) block.dispose();
    this.object.removeFromParent();
  }
}

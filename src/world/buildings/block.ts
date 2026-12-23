import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicNodeMaterial, type PerspectiveCamera } from 'three/webgpu';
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

/** What blocks are made from: the kit and the materials. Make one, and share it. */
export class BuildingFactory {
  readonly kit: Kit;
  readonly materials = new BuildingMaterials();
  /** Draws nothing itself, but still casts a shadow. */
  readonly #unseen = new MeshBasicNodeMaterial({ name: 'building-shadow', colorWrite: false, depthWrite: false });

  private constructor(kit: Kit) {
    this.kit = kit;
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
        const mesh = new Mesh(toGeometry(data), await this.materials.get(name));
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
      const caster = new Mesh(shadowGeometry([...solid].flatMap(([name, data]) => (NO_SHADOW.has(name) ? [] : [data]))), this.#unseen);
      caster.name = 'shadow';
      caster.castShadow = true;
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

/** Up to these distances from a block's edge, in metres, it is drawn at levels 0, 1 and 2. */
export const LEVEL_DISTANCES = [26, 75, 340] as const;
/** A block has to be this much closer or further before it changes back, so that it cannot flicker. */
const HOLD = 6;

export function levelAt(distance: number, current?: Level): Level {
  for (const level of [0, 1, 2] as const) {
    const limit = LEVEL_DISTANCES[level];
    if (distance < limit + (current !== undefined && current <= level ? HOLD : 0)) return level;
  }
  return 3;
}

/** Neighbouring buildings that change level together. */
export class BuildingBlock {
  readonly object = new Group();
  readonly #plots: readonly Plot[];
  readonly #factory: BuildingFactory;
  readonly #levels = new Map<Level, Group>();
  readonly #centre: readonly [number, number, number];
  readonly #radius: number;
  #shown: Level | undefined;
  #wanted: Level | undefined;
  #disposed = false;

  constructor(factory: BuildingFactory, plots: readonly Plot[]) {
    this.#factory = factory;
    this.#plots = plots;
    this.#centre = middle(plots);
    this.#radius = Math.max(...plots.map(({ x, z, width, depth }) => Math.hypot(x - this.#centre[0], z - this.#centre[2]) + Math.hypot(width / 2, depth)));
    this.object.matrixAutoUpdate = false;
  }

  get level(): Level | undefined {
    return this.#shown;
  }

  /** From its edge. */
  distanceTo(x: number, z: number): number {
    return Math.max(0, Math.hypot(x - this.#centre[0], z - this.#centre[2]) - this.#radius);
  }

  /** Shows a level, making it first if need be. Until it is ready the old one stays. */
  async show(level: Level): Promise<void> {
    this.#wanted = level;
    let group = this.#levels.get(level);
    if (!group) {
      group = await this.#factory.build(this.#plots, level);
      if (this.#disposed) {
        free(group);
        return;
      }
      const twin = this.#levels.get(level);
      if (twin) free(group);
      group = twin ?? group;
      this.#levels.set(level, group);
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

  get busy(): boolean {
    return this.#wanted !== this.#shown;
  }

  dispose(): void {
    this.#disposed = true;
    this.object.removeFromParent();
    for (const group of this.#levels.values()) free(group);
    this.#levels.clear();
  }
}

function free(group: Group): void {
  for (const child of group.children) if (child instanceof Mesh) (child as Mesh).geometry.dispose();
}

/** Plots by the square of a grid that they stand in. */
export function divide(plots: readonly Plot[], cell = 48): Plot[][] {
  const cells = new Map<string, Plot[]>();
  for (const plot of plots) {
    const key = `${String(Math.floor(plot.x / cell))},${String(Math.floor(plot.z / cell))}`;
    const own = cells.get(key);
    if (own) own.push(plot);
    else cells.set(key, [plot]);
  }
  return [...cells.values()];
}

/** Divides plots into blocks by a grid, and keeps each at the right level for the camera. */
export class BuildingField {
  readonly object = new Group();
  readonly blocks: readonly BuildingBlock[];

  constructor(factory: BuildingFactory, plots: readonly Plot[], cell?: number) {
    this.blocks = divide(plots, cell).map((own) => new BuildingBlock(factory, own));
    this.object.add(...this.blocks.map(({ object }) => object));
  }

  /** Brings every block to its level at once. */
  async settle({ position }: PerspectiveCamera): Promise<void> {
    await Promise.all(this.blocks.map((block) => block.show(levelAt(block.distanceTo(position.x, position.z), block.level))));
  }

  /** Once per frame. Starts at most one block, the nearest that needs it, to keep frames short. */
  update({ position }: PerspectiveCamera): void {
    let best: BuildingBlock | undefined;
    let [bestLevel, bestDistance]: [Level, number] = [3, Infinity];
    for (const block of this.blocks) {
      if (block.busy && block.level !== undefined) return;
      const distance = block.distanceTo(position.x, position.z);
      const level = levelAt(distance, block.level);
      if (level === block.level || distance >= bestDistance) continue;
      best = block;
      bestLevel = level;
      bestDistance = distance;
    }
    best?.show(bestLevel).catch((error: unknown) => { console.error(error); });
  }

  dispose(): void {
    for (const block of this.blocks) block.dispose();
    this.object.removeFromParent();
  }
}

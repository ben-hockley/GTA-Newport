/** Turns plots into numbers for the graphics card. No renderer is needed, because this runs in workers. */
import type { DecalCell, DecalName } from '../../engine/materials.ts';
import type { Level } from '../buildings/builder.ts';
import { decalCells } from '../buildings/decals.ts';
import { generateBuilding } from '../buildings/generate.ts';
import type { Kit } from '../buildings/kit.ts';
import type { SurfaceName } from '../buildings/looks.ts';
import { type Merged, mergeBuildings } from '../buildings/merge.ts';
import type { Plot } from '../buildings/plot.ts';
import { withoutThin } from './simplify.ts';

/** What every build needs. Sent to a worker once. */
export interface Tools {
  kit: Kit;
  decals: ReadonlyMap<DecalName, DecalCell>;
}

export interface BuildRequest {
  /** Buildings by patch: an area of the mesh that can be hidden by itself. Levels 0 and 1 have one patch. */
  patches: readonly (readonly Plot[])[];
  level: Level;
  /** Positions are relative to this. */
  centre: readonly [number, number, number];
}

export interface Shape {
  position: Float32Array;
  index: Uint32Array | Uint16Array;
  /** Bounding sphere: x, y, z and radius. */
  sphere: readonly [number, number, number, number];
}

export interface Surface extends Omit<Merged, 'position' | 'index'>, Shape {
  name: SurfaceName;
}

export interface BuildResult {
  surfaces: Surface[];
  /** A simpler shape that throws the shadow. Level 0 only: the others are plain enough. */
  caster?: Shape;
}

/** These lie flat on walls, so they throw no shadow. */
export const FLAT: ReadonlySet<SurfaceName> = new Set(['sign', 'decal']);
/** More patches than this do not fit in the shader. */
export const MOST_PATCHES = 16;

/** In the far ring, 1 m is at most two pixels. */
const THIN = 1;

export function prepare({ decals }: Tools): void {
  for (const [name, cell] of decals) decalCells.set(name, cell);
}

export function build({ patches, level, centre }: BuildRequest, kit: Kit): BuildResult {
  if (patches.length > MOST_PATCHES) throw new Error(`A mesh can have ${String(MOST_PATCHES)} patches, not ${String(patches.length)}`);
  const buildings = patches.map((plots) => plots.map((plot) => {
    const building = generateBuilding(plot, level, kit);
    const far = building.batches.get('far');
    if (level === 3 && far) building.batches.set('far', withoutThin(far, THIN));
    return building;
  }));
  const merged = mergeBuildings(buildings.flat(), centre);
  if (patches.length > 1) {
    const [far, ...others] = merged;
    if (far && (far[0] !== 'far' || others.length > 0)) throw new Error('Only levels 2 and 3 can have patches');
    // The alpha of the tint is not used otherwise.
    let at = 0;
    buildings.forEach((own, patch) => {
      for (const { batches } of own) {
        const end = at + (batches.get('far')?.position.length ?? 0) / 3;
        for (; at < end; at++) far?.[1].tint.fill(patch, at * 4 + 3, at * 4 + 4);
      }
    });
  }
  const result: BuildResult = { surfaces: [...merged].map(([name, data]) => ({ ...data, name, index: small(data.index, data.position), sphere: sphereOf(data.position) })) };
  if (level === 0) result.caster = casterOf(patches.flat(), centre, kit);
  return result;
}

function casterOf(plots: readonly Plot[], centre: BuildRequest['centre'], kit: Kit): Shape {
  const parts = [...mergeBuildings(plots.map((plot) => generateBuilding(plot, 1, kit)), centre)].flatMap(([name, data]) => (FLAT.has(name) ? [] : [data]));
  const position = new Float32Array(parts.reduce((sum, part) => sum + part.position.length, 0));
  const index = new Uint32Array(parts.reduce((sum, part) => sum + part.index.length, 0));
  let [at, k] = [0, 0];
  for (const part of parts) {
    position.set(part.position, at);
    for (const corner of part.index) index[k++] = corner + at / 3;
    at += part.position.length;
  }
  return { position, index: small(index, position), sphere: sphereOf(position) };
}

/** Half the size where it fits. */
const small = (index: Uint32Array, position: Float32Array): Uint32Array | Uint16Array => (position.length / 3 <= 65_535 ? Uint16Array.from(index) : index);

function sphereOf(position: Float32Array): Shape['sphere'] {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    const value = position[i] ?? 0;
    const axis = i % 3;
    if (value < (low[axis] ?? 0)) low[axis] = value;
    if (value > (high[axis] ?? 0)) high[axis] = value;
  }
  const middle = low.map((value, axis) => (value + (high[axis] ?? 0)) / 2);
  const [x = 0, y = 0, z = 0] = middle;
  return position.length === 0 ? [0, 0, 0, 0] : [x, y, z, Math.hypot((high[0] ?? 0) - x, (high[1] ?? 0) - y, (high[2] ?? 0) - z)];
}

const arrays = (part: object): ArrayBufferView<ArrayBuffer>[] => Object.values(part).filter((value): value is ArrayBufferView<ArrayBuffer> => ArrayBuffer.isView(value));

/** What a worker hands over instead of copying. */
export function buffersOf({ surfaces, caster }: BuildResult): ArrayBuffer[] {
  return [...surfaces, ...(caster ? [caster] : [])].flatMap((part) => arrays(part).map(({ buffer }) => buffer));
}

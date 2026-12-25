/** Docks, whose gates hold the water at one level while the tide moves outside. */
import { float } from 'three/tsl';
import type { Node } from 'three/webgpu';
import quayFile from '../../../data/terrain/quays.json';
import type { WaterArea } from './buoyancy.ts';
import { waterState } from './state.ts';

export interface DockWater {
  readonly level: number;
  readonly outline: readonly (readonly number[])[];
  /** The box around it. The rest of the box is dry land, never the river. */
  readonly area: WaterArea;
}

export const docks: readonly DockWater[] = quayFile.basins.map(({ level, outline }) => {
  const [xs, zs] = [outline.map(([x = 0]) => x), outline.map(([, z = 0]) => z)];
  return { level, outline, area: { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) } };
});

export function dockAt(x: number, z: number): DockWater | undefined {
  for (const dock of docks) {
    const { minX, maxX, minZ, maxZ } = dock.area;
    if (x > minX && x < maxX && z > minZ && z < maxZ) return dock;
  }
  return undefined;
}

/** Metres to the nearest dock. */
export function dockDistance(x: number, z: number): number {
  let closest = Infinity;
  for (const { area } of docks) {
    closest = Math.min(closest, Math.hypot(Math.max(area.minX - x, 0, x - area.maxX), Math.max(area.minZ - z, 0, z - area.maxZ)));
  }
  return closest;
}

/** Height of the water at a place in the world, for shaders: a dock's there, and the river's everywhere else. */
export function levelAt(x: Node<'float'>, z: Node<'float'>): Node<'float'> {
  let level: Node<'float'> = waterState.level;
  for (const { level: held, area } of docks) {
    const inside = x.greaterThan(area.minX).and(x.lessThan(area.maxX)).and(z.greaterThan(area.minZ)).and(z.lessThan(area.maxZ));
    level = inside.select(float(held), level);
  }
  return level;
}

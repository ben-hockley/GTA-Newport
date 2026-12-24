/** Finds the front doors of a building, which the generator does not hand out. */
import { type Building, generateBuilding } from '../../buildings/generate.ts';
import type { Kit, Part } from '../../buildings/kit.ts';
import { placementOf } from '../../buildings/merge.ts';
import type { Plot } from '../../buildings/plot.ts';

export interface Door {
  /** On the front wall, in world metres. */
  x: number;
  z: number;
  /** Height of the floor behind it. */
  y: number;
  /** Outwards, a unit vector. */
  outX: number;
  outZ: number;
  width: number;
  kind: 'shop' | 'entrance';
  /** Someone still trades there. */
  open: boolean;
  /** The shop's name, as an id in `signs.json`. */
  sign: string | undefined;
}

/** Stands in for every door in the kit. Its one corner lies far above any building, so it is found again among the walls. */
const MARK = 5000;
const DOORS = ['door-shop', 'door-half-glass', 'door-panel', 'door-upvc'] as const;
const marker = (kind: number): Part => ({
  width: 0,
  height: 0,
  margin: 0,
  near: [{ slot: 'alarm', position: Float32Array.of(0, MARK * (kind + 1), 0), normal: Float32Array.of(0, 0, 1), index: [] }],
});
const NOTHING: Part = { width: 0, height: 0, margin: 0, near: [] };

/** A kit in which every other part is empty. */
class Markers extends Map<string, Part> {
  override get(name: string): Part {
    return super.get(name) ?? NOTHING;
  }
}
const MARKERS: Kit = new Markers(DOORS.map((name, i) => [name, marker(i)]));

interface Local {
  x: number;
  y: number;
  width: number;
  kind: Door['kind'];
}

/** From src/world/buildings/styles/modern.ts, where these fronts have doors without a part of their own. */
function plain({ style, width }: Plot, building: Building): Local[] {
  if (style === 'modern-retail') {
    const units = Math.max(1, Math.round(width / 14));
    const unit = width / units;
    return Array.from({ length: units }, (_, u): Local => {
      const [x0, wide] = [u * unit + 0.7, unit - 1.4];
      const panes = Math.max(2, Math.round(wide / 1.7));
      return { x: x0 + (wide * (Math.floor(panes / 2) + 0.5)) / panes, y: 0, width: 2.5, kind: 'shop' };
    });
  }
  if (style === 'concrete-block' && !building.features.has('shop')) {
    const bays = Math.max(2, Math.round(width / 3.6));
    return [{ x: ((Math.floor(bays / 2) + 0.5) * width) / bays, y: 0.05, width: 2, kind: 'entrance' }];
  }
  return [];
}

export function doorsOf(plot: Plot): Door[] {
  const building = generateBuilding(plot, 0, MARKERS);
  const found: Local[] = plain(plot, building);
  for (const { position } of building.batches.values()) {
    for (let i = 0; i < position.length; i += 3) {
      const [x = 0, y = 0, z = 0] = [position[i], position[i + 1], position[i + 2]];
      if (y < MARK || z < -0.5) continue;
      const kind = Math.floor(y / MARK) - 1;
      const height = y - (kind + 1) * MARK;
      // Doors to balconies are not for the street.
      if (height > 1.2) continue;
      found.push({ x, y: height, width: 1.05, kind: DOORS[kind] === 'door-shop' ? 'shop' : 'entrance' });
    }
  }
  const { right, out, origin } = placementOf(plot);
  const [sign] = building.signs;
  const open = building.features.get('shop state') !== 'shutter' && building.features.get('shop state') !== 'boarded';
  return found.map(({ x, y, width, kind }) => ({
    x: origin[0] + right[0] * x,
    z: origin[2] + right[1] * x,
    y: origin[1] + y,
    outX: out[0],
    outZ: out[1],
    width,
    kind,
    open: kind === 'entrance' || open,
    sign: kind === 'shop' ? sign : undefined,
  }));
}

/** Finds where two districts get into each other. Reads the generated files, as the game does. */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import type { Plot } from '../../src/world/buildings/plot.ts';
import { readNear } from '../../src/world/districts/built.ts';
import { footprints, overlap } from '../../src/world/districts/layout.ts';
import { unpack } from '../../src/world/districts/pack.ts';
import type { PlanFile, Point } from '../../src/world/districts/types.ts';
import type { DistrictProps } from '../../src/world/props/districts.ts';
import type { Placement } from '../../src/world/props/field.ts';
import { groundOf, isSolid } from '../../src/world/props/scatter.ts';
import { contains } from '../map/geometry.ts';
import { DISTRICTS } from './files.ts';

interface Outline {
  what: 'a building' | 'a reserved place' | 'a prop';
  corners: readonly Point[];
}

export interface Claim {
  id: string;
  outlines: Outline[];
  /** Square metres of its paving, as `x,z` of their corners. */
  paved: ReadonlySet<string>;
}

const json = (folder: string, name: string): unknown => {
  const file = path.join(folder, name);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
};

/** The square metres whose middle lies in one of the triangles. */
function squares(positions: Float32Array, index: Uint32Array, into: Set<string>): void {
  for (let i = 0; i < index.length; i += 3) {
    const corners = [0, 1, 2].map((k): Point => {
      const corner = (index[i + k] ?? 0) * 3;
      return [positions[corner] ?? 0, positions[corner + 2] ?? 0];
    });
    const [xs, zs] = [corners.map(([x]) => x), corners.map(([, z]) => z)];
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      for (let z = Math.floor(Math.min(...zs)); z <= Math.max(...zs); z++) if (contains(corners, [x + 0.5, z + 0.5])) into.add(`${String(x)},${String(z)}`);
    }
  }
}

/** Everything that a district puts on the map. Landmarks count by their `reserved` places, because one may walk under a bridge. `folder` is where its files are, if not with the others. */
export function claimOf(id: string, folder = path.join(DISTRICTS, id)): Claim {
  const outlines: Outline[] = [];
  for (const plot of (json(folder, 'buildings.json') ?? []) as Plot[]) for (const { corners } of footprints(plot)) outlines.push({ what: 'a building', corners });
  for (const { corners } of ((json(folder, 'plan.json') ?? {}) as PlanFile).reserved ?? []) outlines.push({ what: 'a reserved place', corners });
  for (const { turn, ...prop } of ((json(folder, 'props.json') ?? {}) as DistrictProps).add ?? []) {
    const placement = { ...prop, turn: (-turn * Math.PI) / 180 } as Placement;
    if (isSolid(placement.prop)) outlines.push({ what: 'a prop', corners: groundOf(placement) });
  }
  const paved = new Set<string>();
  const near = path.join(folder, 'near.bin');
  if (existsSync(near)) for (const { position, index } of readNear(unpack(inflateRawSync(readFileSync(near)))).ground) squares(position, index, paved);
  return { id, outlines, paved };
}

/** More than this, in metres, and it shows. */
const ALLOWED = 0.15;
/** Two pavings may share this many square metres along a slanting edge. */
const EDGE = 12;

const middle = (corners: readonly Point[]): Point => [corners.reduce((sum, [x]) => sum + x, 0) / corners.length, corners.reduce((sum, [, z]) => sum + z, 0) / corners.length];

/** In words, with the two districts and the place. */
export function trespasses(a: Claim, b: Claim): string[] {
  const found: string[] = [];
  const boxed = ({ corners }: Outline): number[] => [Math.min(...corners.map(([x]) => x)), Math.max(...corners.map(([x]) => x)), Math.min(...corners.map(([, z]) => z)), Math.max(...corners.map(([, z]) => z))];
  const others = b.outlines.map((outline) => ({ outline, box: boxed(outline) }));
  for (const own of a.outlines) {
    const [x0 = 0, x1 = 0, z0 = 0, z1 = 0] = boxed(own);
    for (const { outline, box: [a0 = 0, a1 = 0, b0 = 0, b1 = 0] } of others) {
      if (x1 <= a0 || x0 >= a1 || z1 <= b0 || z0 >= b1 || overlap(own.corners, outline.corners) <= ALLOWED) continue;
      const [x, z] = middle(own.what === 'a prop' ? own.corners : outline.corners);
      found.push(`${own.what} of ${a.id} stands in ${outline.what} of ${b.id} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  }
  const both = [...a.paved].filter((square) => b.paved.has(square));
  if (both.length > EDGE) found.push(`${a.id} and ${b.id} both pave ${String(both.length)} square metres, such as the one at ${both[Math.floor(both.length / 2)]?.replace(',', ', ') ?? ''}`);
  return found;
}

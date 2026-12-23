/**
 * Places props along strips of ground by rule: pavements, verges, front gardens and yards. The same
 * strip always gets the same props.
 *
 * On a pavement there is always a way through. Anything solid leaves `WALKWAY` metres clear beside
 * it, doors keep a clear path to the kerb, and nothing stands within `KERB_GAP` of the traffic.
 */
import type { Placement } from './field.ts';
import { footprintOf, PROPS, type PropDef, type PropName } from './catalogue.ts';
import { hash, seeded } from './random.ts';

export type Point = readonly [x: number, z: number];

/** Clear width that people get to walk past anything solid. */
export const WALKWAY = 1.2;
/** From the kerb to the nearest solid part, so that wing mirrors miss it. */
export const KERB_GAP = 0.45;
/** Kept clear on each side of a door. */
const DOOR_MARGIN = 0.35;

export type Look =
  /** Shops and no cars. */
  | 'pedestrian'
  /** Shops on a road with traffic. */
  | 'shops'
  /** Houses. */
  | 'homes'
  /** A main road between districts. */
  | 'main'
  /** Grass beside a fast road. */
  | 'verge'
  /** The ground in front of a terrace. */
  | 'garden'
  /** Behind shops and beside sheds. */
  | 'yard';

export interface Strip {
  /** Decides what goes where, so keep it the same between runs. */
  id: string;
  look: Look;
  /** The line the strip is measured from, such as the middle of the road. */
  line: readonly Point[];
  /** Which side of the line it is on: 1 left, -1 right, looking along the line. */
  side: 1 | -1;
  /** From the line to the near edge: the kerb, or the front of a garden. */
  offset: number;
  width: number;
  /** Part of the line to use, in metres along it. All of it if left out. */
  from?: number;
  to?: number;
  /** Doors and gates in the far edge: metres along the line, and their width. */
  doors?: readonly { at: number; width: number }[];
  /** Stretches to leave empty, such as crossings: metres along the line. */
  gaps?: readonly (readonly [from: number, to: number])[];
  /** Traffic beside the strip runs against the line, which is so on the right of a two-way road. */
  against?: boolean;
  /** 0 smart, 1 run down. */
  wear?: number;
  /** Old cast-iron lamps and bollards instead of steel ones. */
  heritage?: boolean;
  /** A bus runs here. */
  bus?: boolean;
}

/** The ground a prop covers on a strip: metres along the line, and metres from the near edge. */
interface Patch {
  s0: number;
  s1: number;
  d0: number;
  d1: number;
}

/** What the front of a prop looks at. */
type Facing = 'road' | 'wall' | 'traffic' | 'along' | 'any';

interface Rule {
  /** One is picked for each spot. Repeat a name to make it likelier. */
  props: readonly PropName[];
  /** Metres between spots. */
  every: number;
  /** Share of the spots that are used. */
  chance: number;
  /** Beside the kerb, against the wall, or anywhere in between. */
  at: 'kerb' | 'wall' | 'open';
  facing: Facing;
  /** How far a spot moves along the strip, as a share of `every`. */
  jitter?: number;
  /** Extra copies beside the first. */
  group?: number;
  /** Only on this side of the line. */
  side?: 1 | -1;
  /** Moves the first spot, as a share of `every`. */
  phase?: number;
}

const TIDY = 0.12;
/** Radians a careless person leaves something turned by. */
const WOBBLE: Partial<Record<Rule['at'], number>> = { open: 0.5, wall: 0.12 };

function rules({ look, width, wear = 0.4, heritage = false, bus = false }: Strip): Rule[] {
  const lamp: PropName = heritage ? 'lamp-heritage' : 'lamp-street';
  const bollard: PropName = heritage ? 'bollard-iron' : 'bollard-steel';
  const bags: Rule = { props: ['bin-bag', 'bin-bag', 'bin-bag-blue', 'cardboard'], every: 23, chance: wear * 0.8, at: 'wall', facing: 'any', group: 2 };
  const weeds: Rule = { props: ['weeds', 'weeds', 'weeds-tall'], every: 5.5, chance: 0.15 + wear * 0.5, at: 'wall', facing: 'wall', jitter: 0.45 };
  switch (look) {
    case 'pedestrian':
      return [
        { props: [lamp], every: 21, chance: 1, at: 'kerb', facing: 'road', jitter: TIDY },
        { props: ['tree-plane-young', 'tree-plane-young', 'tree-birch'], every: 17, chance: 0.75, at: 'kerb', facing: 'any', phase: 0.35, jitter: 0.2 },
        { props: ['bench-timber', 'bench-steel', 'bench-timber', 'bench-stone'], every: 13, chance: 0.85, at: 'kerb', facing: 'wall', phase: 0.6 },
        { props: ['bin-twin', 'bin-litter', 'bin-litter'], every: 19, chance: 0.95, at: 'kerb', facing: 'wall', phase: 0.2 },
        { props: ['planter', 'planter-box', 'planter'], every: 14, chance: 0.7, at: 'kerb', facing: 'road', phase: 0.85 },
        { props: ['info-board', 'finger-post', 'post-box', 'phone-kiosk', 'phone-box'], every: 38, chance: 0.9, at: 'kerb', facing: 'wall', phase: 0.45 },
        { props: ['cycle-stand'], every: 47, chance: 0.75, at: 'kerb', facing: 'traffic', phase: 0.7, group: 3 },
        { props: ['aboard-breakfast', 'aboard-phones', 'aboard-barber'], every: 11, chance: 0.8, at: 'wall', facing: 'traffic', jitter: 0.4 },
        { props: ['cabinet-power', 'cabinet-green'], every: 61, chance: 0.7, at: 'wall', facing: 'road' },
        bags,
        { ...weeds, chance: wear * 0.45 },
      ];
    case 'shops':
      return [
        { props: [lamp], every: 26, chance: 1, at: 'kerb', facing: 'road', jitter: TIDY },
        ...(bus ? [{ props: ['bus-shelter'], every: 170, chance: 1, at: 'wall', facing: 'road', phase: 0.22 } satisfies Rule] : []),
        ...(width >= 2.9 ? [{ props: ['tree-plane-young', 'tree-birch', 'planter', 'planter-box'], every: 19, chance: 0.75, at: 'kerb', facing: 'road', phase: 0.45 } satisfies Rule] : []),
        ...(width >= 2.7 ? [{ props: ['bench-timber', 'bench-steel'], every: 37, chance: 0.9, at: 'kerb', facing: 'wall', phase: 0.35 } satisfies Rule] : []),
        { props: ['bin-litter', 'bin-litter', 'bin-post', 'bin-twin'], every: 21, chance: 0.95, at: 'kerb', facing: 'wall', phase: 0.55 },
        { props: ['post-box', 'pay-machine', 'pay-machine', 'sign-parking', 'sign-no-waiting', 'phone-kiosk'], every: 17, chance: 0.95, at: 'kerb', facing: 'wall', phase: 0.75 },
        { props: [bollard], every: 31, chance: 0.75, at: 'kerb', facing: 'road', phase: 0.3, group: 4 },
        { props: ['cycle-stand'], every: 58, chance: 0.8, at: 'kerb', facing: 'traffic', phase: 0.4, group: 3 },
        { props: ['aboard-breakfast', 'aboard-phones', 'aboard-barber'], every: 9, chance: 0.75, at: 'wall', facing: 'traffic', jitter: 0.4 },
        { props: ['cabinet-green', 'cabinet-power'], every: 39, chance: 0.9, at: 'wall', facing: 'road' },
        { props: ['bin-wheelie', 'bin-wheelie-full', 'crates'], every: 14, chance: 0.3 + wear * 0.5, at: 'wall', facing: 'road', group: 1 },
        { ...bags, every: 16 },
        weeds,
      ];
    case 'homes':
      return [
        // Side streets are lit from one side.
        { props: ['lamp-street'], every: 30, chance: 1, at: 'kerb', facing: 'road', jitter: TIDY, side: 1 },
        { props: ['sign-parking', 'sign-no-waiting', 'sign-humps'], every: 74, chance: 0.6, at: 'kerb', facing: 'traffic', phase: 0.4 },
        { props: ['post-box', 'grit-bin', 'bin-post'], every: 120, chance: 0.75, at: 'kerb', facing: 'wall', phase: 0.65 },
        { props: ['bin-wheelie', 'bin-wheelie', 'bin-wheelie-full'], every: 11, chance: 0.4, at: 'wall', facing: 'road', group: 1, jitter: 0.35 },
        { props: ['cabinet-green', 'cabinet-power'], every: 85, chance: 0.8, at: 'wall', facing: 'road' },
        { ...bags, every: 30 },
        weeds,
      ];
    case 'main':
      return [
        { props: ['lamp-road'], every: 34, chance: 1, at: 'kerb', facing: 'road', jitter: TIDY },
        ...(bus ? [{ props: ['bus-shelter'], every: 260, chance: 1, at: 'wall', facing: 'road', phase: 0.35 } satisfies Rule] : []),
        { props: ['bin-post', 'bin-litter', 'grit-bin', 'post-box'], every: 66, chance: 0.8, at: 'kerb', facing: 'wall', phase: 0.5 },
        { props: ['cabinet-green', 'cabinet-power', 'cabinet-green'], every: 58, chance: 0.85, at: 'wall', facing: 'road' },
        weeds,
      ];
    case 'verge':
      return [
        { props: ['lamp-road'], every: 36, chance: 1, at: 'kerb', facing: 'road', jitter: TIDY },
        { props: ['tree-lime', 'tree-birch', 'tree-birch', 'tree-conifer', 'tree-plane', 'tree-birch-bare'], every: 17, chance: 0.6, at: 'wall', facing: 'any', jitter: 0.45 },
        { props: ['shrub', 'shrub', 'ivy'], every: 8, chance: 0.5, at: 'wall', facing: 'any', jitter: 0.45, phase: 0.3, group: 1 },
        { props: ['grass-long', 'grass', 'weeds-tall'], every: 4, chance: 0.6, at: 'open', facing: 'any', jitter: 0.45 },
      ];
    case 'garden':
      return [
        { props: ['bin-wheelie', 'bin-wheelie-full'], every: 6.5, chance: 0.75, at: 'wall', facing: 'road', group: 1 },
        { props: ['shrub', 'planter-box', 'ivy'], every: 9, chance: 0.5, at: 'open', facing: 'any', jitter: 0.4 },
        { ...bags, every: 19 },
        { ...weeds, every: 3.5 },
      ];
    case 'yard':
      return [
        { props: ['bin-shop', 'skip', 'bin-shop', 'bottle-bank'], every: 15, chance: 0.8, at: 'wall', facing: 'road' },
        { props: ['pallets', 'oil-drum', 'gas-bottles', 'cable-drum', 'tyres', 'sand-bag', 'crates'], every: 6, chance: 0.75, at: 'wall', facing: 'road', group: 1, jitter: 0.4 },
        { props: ['trolley', 'cone', 'cone', 'barrier-water', 'cardboard'], every: 14, chance: 0.6, at: 'open', facing: 'any', jitter: 0.45 },
        { ...bags, every: 11 },
        { ...weeds, every: 4 },
      ];
  }
}

interface Extent {
  /** Reach from the origin: left, right, front (-z) and back. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const extents = new Map<PropName, Extent>();

/** The rectangle that a prop's solid parts cover at zero turn. */
function extentOf(prop: PropName): Extent {
  let extent = extents.get(prop);
  if (extent) return extent;
  const def: PropDef = PROPS[prop];
  if (def.solid.length === 0) {
    const r = footprintOf(def);
    extent = { x0: -r, x1: r, z0: -r, z1: r };
  } else {
    extent = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const shape of def.solid) {
      const [hx, hz] = 'box' in shape ? [shape.box[0] / 2, shape.box[2] / 2] : [shape.post[0], shape.post[0]];
      extent.x0 = Math.min(extent.x0, shape.at[0] - hx);
      extent.x1 = Math.max(extent.x1, shape.at[0] + hx);
      extent.z0 = Math.min(extent.z0, shape.at[2] - hz);
      extent.z1 = Math.max(extent.z1, shape.at[2] + hz);
    }
  }
  extents.set(prop, extent);
  return extent;
}

/** Corners of the ground a placed prop covers, for checking it against lanes and doors. */
export function groundOf({ prop, x, z, turn, scale = 1 }: Placement): Point[] {
  const { x0, x1, z0, z1 } = extentOf(prop);
  const [sin, cos] = [Math.sin(turn) * scale, Math.cos(turn) * scale];
  return ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const).map(([px, pz]): Point => [x + px * cos + pz * sin, z - px * sin + pz * cos]);
}

export const isSolid = (prop: PropName): boolean => PROPS[prop].solid.length > 0;

/** The turn that makes a prop's front look along `x, z`. */
export const facingTurn = (x: number, z: number): number => Math.atan2(-x, -z);

/** Finds places along a line. */
export class Path {
  readonly #points: readonly Point[];
  readonly #starts: number[] = [];
  readonly length: number;

  constructor(points: readonly Point[]) {
    this.#points = points;
    let total = 0;
    points.forEach(([x, z], i) => {
      const [px, pz] = points[i - 1] ?? [x, z];
      total += Math.hypot(x - px, z - pz);
      this.#starts.push(total);
    });
    this.length = total;
  }

  /** The place `s` metres along, moved `left` metres to the left, and the line's direction there. */
  at(s: number, left = 0): { x: number; z: number; tx: number; tz: number } {
    let i = 1;
    while (i < this.#points.length - 1 && (this.#starts[i] ?? 0) < s) i++;
    const [ax, az] = this.#points[i - 1] ?? [0, 0];
    const [bx, bz] = this.#points[i] ?? [ax, az];
    const start = this.#starts[i - 1] ?? 0;
    const size = Math.hypot(bx - ax, bz - az) || 1;
    const [tx, tz] = [(bx - ax) / size, (bz - az) / size];
    return { x: ax + tx * (s - start) + tz * left, z: az + tz * (s - start) - tx * left, tx, tz };
  }

  /** Corners sharper than about 15 degrees: how far along they are, and the turn in radians. */
  bends(): { at: number; angle: number }[] {
    const found: { at: number; angle: number }[] = [];
    for (let i = 1; i < this.#points.length - 1; i++) {
      const [[ax, az], [bx, bz], [cx, cz]] = [this.#points[i - 1] ?? [0, 0], this.#points[i] ?? [0, 0], this.#points[i + 1] ?? [0, 0]];
      const [ux, uz, vx, vz] = [bx - ax, bz - az, cx - bx, cz - bz];
      const angle = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
      if (angle > 0.26) found.push({ at: this.#starts[i] ?? 0, angle });
    }
    return found;
  }
}

/** Puts props on one strip while keeping the way clear. */
export class Dresser {
  readonly placements: Placement[] = [];
  readonly #strip: Strip;
  readonly #path: Path;
  readonly #patches: Patch[] = [];
  readonly #from: number;
  readonly #to: number;
  readonly #allowed: (corners: readonly Point[], prop: PropName) => boolean;
  /** Gardens and yards are not for walking along. */
  readonly #walkway: number;

  /** `allowed` has the last word on every place, such as whether it is on another road. */
  constructor(strip: Strip, allowed: (corners: readonly Point[], prop: PropName) => boolean = () => true) {
    this.#strip = strip;
    this.#path = new Path(strip.line);
    this.#from = strip.from ?? 0;
    this.#to = strip.to ?? this.#path.length;
    this.#allowed = allowed;
    this.#walkway = strip.look === 'garden' || strip.look === 'yard' || strip.look === 'verge' ? 0 : WALKWAY;
  }

  /**
   * Stands one prop `s` metres along, at the kerb or the wall. Returns false if there is no room.
   * `extra` turns it a little further, in radians.
   */
  put(prop: PropName, s: number, at: Rule['at'], facing: Facing, extra = 0, open = 0.5, scale = 1): boolean {
    const { side, offset, width, against = false } = this.#strip;
    if (s < this.#from || s > this.#to) return false;
    const here = this.#path.at(s);
    // Away from the line, across the strip.
    const [nx, nz] = [here.tz * side, -here.tx * side];
    const flow = against ? -1 : 1;
    const [fx, fz] = facing === 'road' ? [-nx, -nz] : facing === 'wall' ? [nx, nz] : [-here.tx * flow, -here.tz * flow];
    const turn = facingTurn(fx, fz) + extra;

    // The same corners measured along and across the strip.
    let [s0, s1, d0, d1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, z] of groundOf({ prop, x: 0, z: 0, turn, scale })) {
      const along = x * here.tx + z * here.tz;
      const across = x * nx + z * nz;
      [s0, s1, d0, d1] = [Math.min(s0, along), Math.max(s1, along), Math.min(d0, across), Math.max(d1, across)];
    }
    const kerb = this.#walkway > 0 ? KERB_GAP : this.#strip.look === 'verge' ? 1.2 : 0.1;
    const nearest = kerb - d0;
    const furthest = width - 0.04 - d1;
    if (furthest < nearest) return false;
    const d = at === 'kerb' ? nearest : at === 'wall' ? furthest : nearest + (furthest - nearest) * open;
    const patch = { s0: s + s0, s1: s + s1, d0: d + d0, d1: d + d1 };
    if (!this.#fits(patch, isSolid(prop))) return false;

    const { x, z } = this.#path.at(s, side * (offset + d));
    const placement: Placement = { prop, x, z, turn, ...(scale === 1 ? {} : { scale }) };
    if (!this.#allowed(groundOf(placement), prop)) return false;
    this.placements.push(placement);
    // The panes are a prop of their own, so that they can break while the frame stands.
    if (prop === 'bus-shelter') this.placements.push({ ...placement, prop: 'bus-shelter-glass' });
    if (isSolid(prop)) this.#patches.push(patch);
    return true;
  }

  #fits(patch: Patch, solid: boolean): boolean {
    const { doors = [], gaps = [], width } = this.#strip;
    if (patch.s0 < this.#from || patch.s1 > this.#to) return false;
    for (const { at, width: door } of doors) {
      const half = door / 2 + DOOR_MARGIN;
      if (patch.s1 > at - half && patch.s0 < at + half) return false;
    }
    for (const [from, to] of gaps) if (patch.s1 > from && patch.s0 < to) return false;
    if (!solid) return true;
    const walk = this.#walkway;
    // Pieces of a fence touch.
    const room = this.#strip.look === 'garden' ? -0.01 : 0.12;
    // People pass on one side or the other.
    if (walk > 0 && patch.d0 < walk && width - patch.d1 < walk) return false;
    for (const other of this.#patches) {
      if (patch.s1 + room > other.s0 && patch.s0 - room < other.s1 && patch.d1 + 0.05 > other.d0 && patch.d0 - 0.05 < other.d1) return false;
      if (walk === 0) continue;
      // Two things opposite each other must leave the way open between them.
      if (patch.s1 + walk / 2 < other.s0 || patch.s0 - walk / 2 > other.s1) continue;
      const between = Math.max(patch.d0 - other.d1, other.d0 - patch.d1);
      if (between > 0 && between < walk) return false;
      // Or, side by side, both must leave it open on the same side.
      const [d0, d1] = [Math.min(patch.d0, other.d0), Math.max(patch.d1, other.d1)];
      if (between <= 0 && d0 < walk && width - d1 < walk) return false;
    }
    return true;
  }

  /** Closes the front of each garden, from one gate to the next, with one kind of boundary. */
  #fence(): void {
    const { id, side, doors = [] } = this.#strip;
    const random = seeded(hash(`${id} ${String(side)} fence`));
    const gates = [...doors].sort((a, b) => a.at - b.at);
    const kinds = ['railing-iron', 'hedge-low', 'railing-iron', 'knee-rail', undefined] as const;
    for (let i = 0; i <= gates.length; i++) {
      const [before, after] = [gates[i - 1], gates[i]];
      const kind = kinds[Math.floor(random() * kinds.length)];
      const from = before ? before.at + before.width / 2 + DOOR_MARGIN : this.#from;
      const to = after ? after.at - after.width / 2 - DOOR_MARGIN : this.#to;
      // Pieces are 2 m long. Shorter gaps are left at the gates.
      const pieces = Math.floor((to - from - 0.02) / 2);
      if (!kind) continue;
      const start = (from + to) / 2 - pieces;
      for (let k = 0; k < pieces; k++) this.put(kind, start + 1 + k * 2, 'kerb', 'road');
    }
  }

  /** Follows the rules for the strip's look. */
  scatter(): this {
    const { id, side, look } = this.#strip;
    if (look === 'garden') this.#fence();
    rules(this.#strip).forEach((rule, number) => {
      if (rule.side !== undefined && rule.side !== side) return;
      const random = seeded(hash(`${id} ${String(side)} ${String(number)}`));
      let last: PropName | undefined;
      const { every, chance, at, facing, jitter = 0.3, group = 0, phase = 0.5 } = rule;
      for (let s = this.#from + every * phase; s < this.#to; s += every) {
        // Every spot draws the same number of times, so that spots do not change each other.
        const [used, pick, shift, swing, open, size, copies] = [random(), random(), random(), random(), random(), random(), random()];
        if (used > chance) continue;
        // Not the same thing twice running, if there is a choice.
        const choice = last !== undefined && rule.props.some((name) => name !== last) ? rule.props.filter((name) => name !== last) : rule.props;
        const prop = choice[Math.floor(pick * choice.length)];
        if (prop === undefined) continue;
        last = prop;
        const wobble = facing === 'any' ? Math.PI * 2 * swing : (swing - 0.5) * 2 * (/^(aboard|bin-wheelie|cardboard)/.test(prop) ? 0.25 : (WOBBLE[at] ?? 0) * 0.15);
        const scale = isSolid(prop) && !prop.startsWith('tree') ? 1 : 0.8 + size * 0.45;
        const { x0, x1, z0, z1 } = extentOf(prop);
        const step = (facing === 'traffic' ? z1 - z0 : x1 - x0) + 0.2 + (/^bollard|^cycle/.test(prop) ? 0.95 : 0);
        const extra = /^bollard|^cycle/.test(prop) ? group : Math.floor(copies * (group + 1));
        const start = s + (shift - 0.5) * 2 * jitter * every;
        // When something is in the way, look a little further on.
        for (let tries = 0; tries < 4; tries++) {
          if (!this.put(prop, start + tries * 0.9, at, facing, wobble, open, scale)) continue;
          for (let i = 1; i <= extra; i++) this.put(prop, start + tries * 0.9 + i * step, at, facing, wobble * (i % 2 ? -0.7 : 1), open, scale);
          break;
        }
      }
    });
    return this;
  }
}

/** Places props along strips by rule. For districts: `field.add(dress(strips))`. */
export function dress(strips: readonly Strip[], allowed?: (corners: readonly Point[], prop: PropName) => boolean): Placement[] {
  return strips.flatMap((strip) => new Dresser(strip, allowed).scatter().placements);
}

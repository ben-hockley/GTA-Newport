/** What of the buildings is on screen: which level of detail each part has, and how levels take over from each other. */
import type { StreamedChunk } from '../../engine/contracts.ts';
import { LEVEL_DISTANCES } from '../buildings/block.ts';
import type { Level } from '../buildings/builder.ts';
import type { Plot } from '../buildings/plot.ts';
import type { BuildRequest } from './build.ts';
import type { Focus } from './focus.ts';
import { type Area, distanceToArea } from './grid.ts';
import { PatchMesh } from './mesh.ts';
import type { Piece, Pieces } from './pieces.ts';

/** Seconds that one level takes to fade into another. */
export const FADE = 0.35;
/** Things have to be this much further away before they change back, so that they cannot flicker. */
const HOLD = 6;
/** Parts along each side of a chunk that have their own level near the camera. */
export const PARTS = 3;
/** Metres beyond the distance at which something is shown that it is made at, besides what speed adds. */
const MARGIN = 14;
/** Metres per second between which the finest detail shrinks, because nobody sees it go by. */
const SLOW = 14;
const FAST = 34;
/** Reach of the finest detail at speed, in metres. */
const FAST_REACH = 9;

const [FINE, NEAR, FAR] = LEVEL_DISTANCES;

/** How far away the finest detail is drawn. */
export function fineReach(speed: number): number {
  const share = Math.min(Math.max((speed - SLOW) / (FAST - SLOW), 0), 1);
  return FINE + (FAST_REACH - FINE) * share;
}

const middle = (plots: readonly Plot[]): [number, number, number] => {
  const mean = (of: (plot: Plot) => number): number => plots.reduce((sum, plot) => sum + of(plot), 0) / Math.max(plots.length, 1);
  return [mean(({ x }) => x), mean(({ y }) => y), mean(({ z }) => z)];
};

export function request(patches: readonly (readonly Plot[])[], level: Level): BuildRequest {
  return { patches, level, centre: middle(patches.flat()) };
}

/** The ground that buildings stand on, whichever way they face. */
export function areaOf(plots: readonly Plot[]): Area {
  const area: Area = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
  for (const { x, z, width, depth, turn } of plots) {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    for (const [aside, behind] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]] as const) {
      const [px, pz] = [x + aside * width * c + behind * depth * s, z - aside * width * s + behind * depth * c];
      area.minX = Math.min(area.minX, px);
      area.maxX = Math.max(area.maxX, px);
      area.minZ = Math.min(area.minZ, pz);
      area.maxZ = Math.max(area.maxZ, pz);
    }
  }
  return area;
}

/** Numbers for each building in `Footprints`. */
const FOOTPRINT = 6;

/** The same as `distanceTo` in the buildings folder, without making garbage, because it runs for every part near the camera in every frame. */
export class Footprints {
  readonly #numbers: Float64Array;

  constructor(plots: readonly Plot[]) {
    this.#numbers = Float64Array.from(plots.flatMap(({ x, z, turn, width, depth }) => [x, z, Math.cos(turn), Math.sin(turn), width / 2, depth]));
  }

  distanceTo(x: number, z: number): number {
    const all = this.#numbers;
    let nearest = Infinity;
    for (let i = 0; i < all.length; i += FOOTPRINT) {
      const dx = x - (all[i] ?? 0);
      const dz = z - (all[i + 1] ?? 0);
      const c = all[i + 2] ?? 0;
      const s = all[i + 3] ?? 0;
      const behind = dx * s + dz * c;
      const aside = Math.max(Math.abs(dx * c - dz * s) - (all[i + 4] ?? 0), 0);
      const along = Math.max(behind - (all[i + 5] ?? 0), -behind, 0);
      nearest = Math.min(nearest, aside * aside + along * along);
    }
    return Math.sqrt(nearest);
  }
}

/** What a part shows: a level of its own, or its patch of the chunk's plain mesh. */
type Shown = 0 | 1 | 'patch';

/** A few neighbouring buildings. */
class PartView {
  readonly #ground: Footprints;
  readonly #fine: Piece;
  readonly #near: Piece;
  shown: Shown = 'patch';
  /** What it changes to, and how far that is. */
  #next: Shown | undefined;
  #progress = 0;

  constructor(pieces: Pieces, plots: readonly Plot[]) {
    this.#ground = new Footprints(plots);
    this.#fine = pieces.make(request([plots], 0));
    this.#near = pieces.make(request([plots], 1));
  }

  /** Whether it shows anything of its own. */
  get busy(): boolean {
    return this.shown !== 'patch' || this.#next !== undefined;
  }

  /** Whether the finest level throws its own shadow, so that the chunk's mesh must not. */
  get shaded(): boolean {
    return this.shown === 0 && this.#next === undefined;
  }

  /** How visible its patch is: see `StreamMesh.fade`. */
  get patch(): number {
    if (this.shown === 'patch') return this.#next === undefined ? 1 : Math.min(this.#progress - 1, 0);
    return this.#next === 'patch' ? this.#progress : 0;
  }

  /** `mayShow` is false until the chunk's own mesh is on screen. */
  update(focus: Focus, dt: number, frame: number, mayShow: boolean): void {
    const now = this.#ground.distanceTo(focus.x, focus.z);
    let soon = now;
    for (let t = 0.75; t <= 1.5; t += 0.75) soon = Math.min(soon, this.#ground.distanceTo(focus.x + focus.vx * t, focus.z + focus.vz * t));
    const reach = fineReach(focus.speed);
    const current = this.#next ?? this.shown;
    if (soon < NEAR + MARGIN || current === 1) this.#near.want(soon, frame);
    if (soon < reach + MARGIN || current === 0) this.#fine.want(20 + soon * 1.5, frame);
    if (this.shown !== 'patch') this.#pieceOf(this.shown)?.want(soon, frame);

    if (this.#next === undefined) {
      const wanted = this.#wanted(now, reach, mayShow);
      if (wanted === this.shown) return;
      this.#next = wanted;
      this.#progress = 0;
      this.#pieceOf(wanted)?.show(true);
    }
    this.#progress = Math.min(this.#progress + dt / FADE, 1);
    this.#pieceOf(this.#next)?.setFade(this.#progress);
    // 0 would stand for a piece that is only starting to fade in.
    this.#pieceOf(this.shown)?.setFade(Math.min(this.#progress - 1, -1e-6));
    if (this.#progress < 1) return;
    this.#pieceOf(this.shown)?.show(false);
    this.shown = this.#next;
    this.#next = undefined;
  }

  /** The best level that is ready. */
  #wanted(distance: number, reach: number, mayShow: boolean): Shown {
    const hold = (level: 0 | 1): number => (this.shown !== 'patch' && this.shown <= level ? HOLD : 0);
    if (!mayShow || distance >= NEAR + hold(1)) return 'patch';
    if (distance < reach + hold(0) && this.#fine.state === 'ready') return 0;
    if (this.#near.state === 'ready') return 1;
    // Better too fine than too plain.
    return this.shown;
  }

  #pieceOf(shown: Shown): Piece | undefined {
    return shown === 'patch' ? undefined : shown === 0 ? this.#fine : this.#near;
  }
}

/** The buildings of one chunk. From a distance they are a patch of a far block, then one mesh, and near the camera parts. */
export class ChunkView {
  readonly area: Area;
  readonly #whole: Piece;
  readonly #parts: readonly PartView[];
  /** Its own mesh is on screen, and not the far block's. */
  #own = false;
  #progress = 1;

  constructor(pieces: Pieces, chunk: StreamedChunk, plots: readonly Plot[]) {
    this.area = areaOf(plots);
    const cells = new Map<number, Plot[]>();
    for (const plot of plots) {
      const place = (at: number, from: number): number => Math.min(Math.max(Math.floor(((at - from) / chunk.size) * PARTS), 0), PARTS - 1);
      const key = place(plot.z, chunk.minZ) * PARTS + place(plot.x, chunk.minX);
      const own = cells.get(key);
      if (own) own.push(plot);
      else cells.set(key, [plot]);
    }
    const parts = [...cells.values()];
    this.#parts = parts.map((own) => new PartView(pieces, own));
    // A chunk with a single part still needs a mesh with patches.
    this.#whole = pieces.make(request(parts.length > 1 ? parts : [...parts, []], 2));
  }

  /** How visible its patch of the far block is: see `StreamMesh.fade`. */
  get far(): number {
    if (this.#progress >= 1) return this.#own ? 0 : 1;
    return this.#own ? Math.min(this.#progress - 1, -1e-6) : this.#progress;
  }

  /** Whether its own mesh is on screen. */
  get own(): boolean {
    return this.#own;
  }

  update(focus: Focus, dt: number, frame: number): void {
    const distance = distanceToArea(this.area, focus.x, focus.z);
    const soon = focus.nearest(this.area);
    if (soon < FAR + MARGIN || this.#own || this.#progress < 1) this.#whole.want(focus.urgency(this.area) * 0.3 - 100, frame);
    if (this.#progress < 1) this.#progress = Math.min(this.#progress + dt / FADE, 1);
    else {
      const own = distance < FAR + (this.#own ? HOLD : 0) && this.#whole.state === 'ready';
      if (own !== this.#own) {
        this.#own = own;
        this.#progress = 0;
        if (own) this.#whole.show(true);
      }
    }
    if (this.#progress >= 1 && !this.#own) this.#whole.show(false);
    const near = soon < NEAR + MARGIN;
    for (const part of this.#parts) if (near || part.busy) part.update(focus, dt, frame, this.#own);
    this.#paint();
  }

  /** Tells the mesh which patches to draw. */
  #paint(): void {
    if (this.#whole.state !== 'ready') return;
    const mesh = this.#whole.meshes[0];
    if (!(mesh instanceof PatchMesh)) return;
    const { far } = this;
    const own = far === 0 ? 1 : far === 1 ? 0 : far < 0 ? far + 1 : Math.min(far - 1, -1e-6);
    for (let i = 0; i < this.#parts.length; i++) {
      const part = this.#parts[i];
      if (!part) continue;
      mesh.setPatch(i, own === 1 ? part.patch : part.shown === 'patch' ? own : 0);
      mesh.shaded[i] = part.shaded ? 1 : 0;
    }
  }
}

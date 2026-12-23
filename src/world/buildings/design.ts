import type { Builder, Point, RoomKind } from './builder.ts';
import { type Rgb, shift } from './colour.ts';
import { Facade, homeKind, room } from './facade.ts';
import { type Look, type Slot, surface, type Surface } from './looks.ts';
import type { LightGroup, Plot } from './plot.ts';
import { mix, Random } from './random.ts';
import { chooseSign, type Sign } from './signs.ts';

export interface WindowOptions {
  /** Middle of the opening. */
  x: number;
  /** Bottom of the opening. */
  y: number;
  width: number;
  height: number;
  /** Height of the floor inside. */
  floor: number;
  part: string;
  sill?: 'sill' | 'sill-brick' | undefined;
  /** A lintel, arch or surround from the kit. */
  head?: string | undefined;
  kind?: RoomKind | undefined;
  group?: LightGroup | undefined;
  /** Another slot for the frame's colour. */
  frame?: Slot | undefined;
  upstairs?: boolean;
  reveal?: Slot | undefined;
}

/** Surrounds whose size follows the whole opening, not only its width. */
const FULL_HEIGHT = new Set(['architrave', 'pediment', 'pediment-round']);

/**
 * One building while it is being designed: its plot, its luck and its materials. x runs from 0 at the
 * left end of the front to `width`, y up from the ground, and z from 0 at the front to `-depth`.
 */
export class Design {
  readonly plot: Plot;
  readonly b: Builder;
  readonly look: Look;
  /** For what this owner has done to the building. */
  readonly random: Random;
  /** For what it shares with the houses built with it. */
  readonly street: Random;
  readonly width: number;
  readonly depth: number;
  readonly wear: number;
  readonly drop: number;
  /** What a passer-by would notice. Neighbours are compared by it. */
  readonly features: Map<string, string>;
  readonly #doubt: Random;

  constructor(plot: Plot, b: Builder, look: Look, features: Map<string, string>) {
    this.plot = plot;
    this.b = b;
    this.look = look;
    this.features = features;
    this.random = new Random(mix(plot.seed, 1));
    this.street = new Random(mix(plot.street ?? plot.seed, 2));
    this.#doubt = new Random(mix(plot.seed, 3));
    this.width = plot.width;
    this.depth = plot.depth;
    this.wear = plot.wear ?? 0.45;
    this.drop = plot.drop ?? 0.6;
  }

  note(feature: string, value: string | number): void {
    this.features.set(feature, String(value));
  }

  set(slot: Slot, material: Surface): void {
    this.look[slot] = material;
  }

  /** Sets a slot to one of several colours of paint, and notes it. */
  paint(slot: Slot, colours: readonly string[], random = this.random): void {
    const colour = random.pick(colours);
    this.look[slot] = surface('painted-metal', colour);
    this.note(slot, colour);
  }

  /** Every building's bricks differ a little, even when they came from one kiln. */
  aged(material: Surface, spread = 0.12): Surface {
    const light = this.#doubt.between(1 - spread, 1 + spread * 0.7);
    const color: Rgb = shift(material.color, light, this.#doubt.between(-0.04, 0.05));
    return { ...material, color };
  }

  /** Where something `x` from the left goes when the house is built the other way round. */
  at(x: number): number {
    return this.plot.mirror ? this.width - x : x;
  }

  front(bottom: number, top: number, options: { slot?: Slot; z?: number; x?: readonly [number, number]; eaves?: boolean; raised?: boolean; group?: LightGroup } = {}): Facade {
    const { slot = 'wall', z = 0, x: [x0, x1] = [0, this.width], ...rest } = options;
    return this.wall(slot, [x0, 0, z], [1, 0, 0], x1 - x0, [bottom, top], rest);
  }

  back(bottom: number, top: number, options: { slot?: Slot; z?: number; x?: readonly [number, number]; eaves?: boolean; raised?: boolean; group?: LightGroup } = {}): Facade {
    const { slot = 'rear', z = -this.depth, x: [x0, x1] = [0, this.width], ...rest } = options;
    return this.wall(slot, [x1, 0, z], [-1, 0, 0], x1 - x0, [bottom, top], rest);
  }

  /** The end walls. On both, x runs to the right as seen from outside. */
  end(side: 'left' | 'right', bottom: number, top: number, options: { slot?: Slot; x?: number; z?: readonly [front: number, back: number]; eaves?: boolean; raised?: boolean; group?: LightGroup } = {}): Facade {
    // Kept behind the front of a house that touches it, where its edge would show as a thin line.
    const inset = (side === 'left' ? this.plot.joinedLeft : this.plot.joinedRight) ? 0.015 : 0;
    const { slot = 'rear', x = side === 'left' ? 0 : this.width, z: [front, back] = [-inset, inset - this.depth], ...rest } = options;
    const [origin, right]: [Point, Point] = side === 'left' ? [[x, 0, back], [0, 0, 1]] : [[x, 0, front], [0, 0, -1]];
    return this.wall(slot, origin, right, front - back, [bottom, top], rest);
  }

  wall(slot: Slot, origin: Point, right: Point, width: number, heights: readonly [number, number], options: { eaves?: boolean; raised?: boolean; group?: LightGroup } = {}): Facade {
    return new Facade(this.b, slot, origin, right, width, heights, { wear: this.wear, drop: this.drop, ...options });
  }

  /** A sign for a trade that this building does not show yet. */
  sign(trade: string, wanted?: string): Sign {
    let sign = chooseSign(this.random, trade, wanted);
    for (let tries = 0; tries < 8 && this.b.signs.has(sign.id); tries++) sign = chooseSign(this.random, trade);
    this.b.signs.add(sign.id);
    return sign;
  }

  /** A window with everything around it. */
  window(f: Facade, options: WindowOptions): void {
    const { x, y, width, height, floor, part, sill, head, group = 'home', frame, upstairs = false, reveal } = options;
    const kind = options.kind ?? homeKind(this.#doubt, upstairs);
    const opening = { x: x - width / 2, y, width, height, reveal };
    f.open({ ...opening, glass: room(this.#doubt, opening, floor, kind, group) });
    f.part(part, x, y, 0, { width, height, swap: frame ? { frame } : undefined });
    if (sill) f.part(sill, x, y, 0, { width: width + 0.2 });
    if (!head) return;
    if (FULL_HEIGHT.has(head)) f.part(head, x, y, 0, { width, height });
    else f.part(head, x, y + height, 0, { width: head === 'head-arch' ? width : width + 0.3 });
  }

  /** A front or back door, with its glass if it has any. */
  door(f: Facade, { x, y, part, height, width = 0.95, glazed, fill = 'door', head, step = true }: { x: number; y: number; part: string; height: number; width?: number; glazed?: boolean; fill?: Slot; head?: string | undefined; step?: boolean }): void {
    const opening = { x: x - width / 2, y, width, height };
    const glass = room(this.#doubt, opening, y, 'bare', 'home', [1.4, 2.7, 5]);
    f.open({ ...opening, depth: 0.19, fill, streaks: 0, glass: glazed ? glass : undefined });
    f.part(part, x, y, 0, { width, height });
    if (step) f.part('step', x, y, 0, { width: width + 0.3 });
    if (head) f.part(head, x, y + height, 0, { width: head === 'head-arch' ? width : width + 0.3 });
  }
}

/** The security guards of private ground such as the docks: they walk their beats, and call the police about trespassers. */
import { Vector3 } from 'three/webgpu';
import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import { police } from '../../engine/police.ts';
import { gameState } from '../../engine/state.ts';
import { perception } from '../perception/perception.ts';
import type { Pedestrian } from './pedestrian.ts';
import type { Joint } from './router.ts';
import type { Town } from './town.ts';
import { type Answer, Trespass } from './trespass.ts';
import docks from '../../../data/districts/docks/premises.json';

type Spot = readonly [x: number, z: number];

export interface Premises {
  readonly name: string;
  readonly outline: readonly Spot[];
  /** The two ends of each guard's beat. Both lie on one footpath, or on footpaths that join. */
  readonly beats: readonly (readonly Spot[])[];
}

// The JSON's lists are wider than the types, which a test checks.
export const PREMISES = [docks] as unknown as readonly Premises[];

/** Metres at which a guard makes out a trespasser. */
const RANGE = 32;
/** Seconds between two looks. */
const LOOK = 0.25;
/** Seconds that a guard stays with someone they have lost sight of. */
const PATIENCE = 4;
/** Seconds until someone takes over from a guard who was hurt or ran away. */
const RELIEF = 150;
/** Metres above the feet at which the player is looked for. */
const CHEST = 1.2;

const LINES: Readonly<Record<Answer, readonly string[]>> = {
  warn: ['Oi! This is private property. Out you go, now.', 'You can\'t be in here, mate. Back the way you came.', 'Site staff only! You need to leave.'],
  insist: ['I won\'t tell you again. Leave, or I\'m calling the police.', 'Last chance, butt. Off the docks or I ring the police.'],
  report: ['Police, please. I\'ve got a trespasser on the docks.', 'Right, that\'s it. I\'m on to the police.'],
};

/** Whether a place is inside an outline. */
export function within(outline: readonly Spot[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, k = outline.length - 1; i < outline.length; k = i++) {
    const [a, b] = [outline[i], outline[k]];
    if (a && b && a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

interface Post {
  readonly beat: readonly Spot[];
  /** The node at each of its ends, and the pavement there. */
  readonly nodes: readonly number[];
  readonly ends: readonly Joint[];
  guard: Pedestrian | undefined;
  /** Seconds until someone else may come. */
  relief: number;
}

export class Guards {
  readonly #world: World;
  readonly #town: Town;
  readonly #posts: Post[];
  readonly #cases: ReadonlyMap<Premises, Trespass>;
  #sinceLook = 0;
  readonly #chest = new Vector3();

  constructor(world: World, town: Town, premises = PREMISES) {
    this.#world = world;
    this.#town = town;
    this.#posts = premises.flatMap((each) => each.beats.map((beat): Post => ({
      beat, guard: undefined, relief: 0,
      nodes: beat.flatMap(([x, z]) => town.router.nodeAt(x, z) ?? []),
      ends: beat.flatMap(([x, z]) => {
        const node = town.streets.nodes[town.router.nodeAt(x, z) ?? -1];
        return (node && town.router.nearest(...node)) ?? [];
      }),
    })));
    this.#cases = new Map(premises.map((each) => [each, new Trespass()]));
  }

  /** Where a guard is missing whose beat is within `reach`. `free` says whether someone may appear at a place. */
  vacancy(middle: Readonly<Vec3>, reach: number, free: (at: Readonly<Vec3>) => boolean): { beat: readonly Spot[]; joint: Joint; to: number | undefined; fill: (guard: Pedestrian) => void } | undefined {
    for (const post of this.#posts) {
      if (post.guard || post.relief > 0) continue;
      for (const [i, joint] of post.ends.entries()) {
        const [x, y, z] = joint.at;
        if (Math.hypot(x - middle.x, z - middle.z) <= reach && free({ x, y, z })) return { beat: post.beat, joint, to: post.nodes[(i + 1) % post.nodes.length], fill: (guard) => { post.guard = guard; } };
      }
    }
    return undefined;
  }

  /** The crowd takes someone away. */
  gone(who: Pedestrian): void {
    const post = this.#posts.find(({ guard }) => guard === who);
    if (!post) return;
    post.guard = undefined;
    // Nobody notices that a guard who was only far away has gone.
    if (!who.calm) post.relief = RELIEF;
  }

  /** `crowd` is everyone who is out. */
  step(dt: number, crowd: readonly Pedestrian[]): void {
    for (const post of this.#posts) post.relief = Math.max(0, post.relief - dt);
    if ((this.#sinceLook += dt) < LOOK) return;
    const passed = this.#sinceLook;
    this.#sinceLook = 0;
    const { player } = this.#town;
    // Nobody is told off while they are being arrested or lie in the road.
    const free = gameState.current === 'playing' && !police.surrendering;
    this.#chest.copy(player).setY(player.y + CHEST);
    for (const [premises, trespass] of this.#cases) {
      if (!free) {
        trespass.reset();
        continue;
      }
      const inside = within(premises.outline, player.x, player.z);
      const guard = inside ? this.#witness(crowd) : undefined;
      const answer = trespass.step(passed, inside, guard !== undefined);
      if (!guard) continue;
      guard.challenge(player, PATIENCE);
      if (answer) this.#act(answer, guard, this.#world.player);
    }
  }

  /** The nearest guard who sees the player. */
  #witness(crowd: readonly Pedestrian[]): Pedestrian | undefined {
    let nearest: Pedestrian | undefined;
    let least = RANGE;
    for (const guard of crowd) {
      if (guard.person.role !== 'security' || !guard.awake || !guard.calm) continue;
      const far = guard.position.distanceTo(this.#town.player);
      if (far < least && perception.sees(guard.position, guard.heading, this.#chest, Math.min(RANGE, perception.range))) [nearest, least] = [guard, far];
    }
    return nearest;
  }

  #act(answer: Answer, guard: Pedestrian, player: EntityId): void {
    const lines = LINES[answer];
    const text = lines[Math.floor(this.#town.random() * lines.length)];
    if (text) this.#world.events.emit('subtitle', { speaker: 'Security guard', text, seconds: 4 });
    guard.gesture(answer === 'report' ? 'phone-talk' : 'point');
    // Where the player is, because that is where the police should come.
    if (answer === 'report') police.report('trespass', this.#world.get(player, 'transform')?.position ?? guard.position);
  }
}

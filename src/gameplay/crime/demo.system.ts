import { Vector3 } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import type { WantedLevel } from '../../engine/events.ts';
import { queryGroups } from '../../engine/layers.ts';
import { people } from '../../engine/people.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { police } from '../../engine/police.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';

const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };
const hit = new CastHit();
const from = new Vector3();

/** Begins with some stars, to try the police without a crime. Never in the normal game. */
class Demo implements System {
  readonly #level: WantedLevel;
  #world: World | undefined;
  /** Seconds since the player stood on the ground. */
  #time = 0;
  #done = false;

  constructor(level: WantedLevel) {
    this.#level = level;
  }

  init(world: World): void {
    this.#world = world;
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    const at = world?.get(world.player, 'transform')?.position;
    if (this.#done || !world || !at) return;
    from.set(at.x, at.y + 0.5, at.z);
    this.#time = castRay(world.physics, from, DOWN, 0.8, GROUND, hit) ? this.#time + dt : 0;
    if (this.#time < 1 || !people.ready) return;
    this.#done = true;
    police.raise(this.#level);
  }

  dispose(): void {
    this.#world = undefined;
  }
}

// The tests load every system without a page.
if (typeof window !== 'undefined') {
  const level = Math.min(6, Math.max(0, Math.floor(Number(new URLSearchParams(window.location.search).get('wanted')) || 0))) as WantedLevel;
  if (level > 0) systems.register({ id: 'gameplay/crime-demo', order: SystemOrder.ai, create: () => new Demo(level) });
}

import type { System, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { people } from '../../engine/people.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { COURSES } from './courses.ts';
import { DRAGONS } from './dragons.ts';
import { forwardOf, JUMPS, LENGTH } from './jumps.ts';

/** Begins somewhere else: `?jump=m4` beside a fast car, before the ramp, `?race=bridges` beside one in the starting light, `?job=taxi` or `?job=vigilante` beside the car for it, and `?dragon=castle` a few steps from that dragon. */
class Demo implements System {
  readonly #go: (world: World) => Promise<void>;
  #world: World | undefined;

  constructor(go: (world: World) => Promise<void>) {
    this.#go = go;
  }

  init(world: World): void {
    this.#world = world;
  }

  fixedUpdate(): void {
    const world = this.#world;
    // Once the player is there, and everyone else too.
    if (!world?.get(world.player, 'transform') || !people.ready) return;
    this.#world = undefined;
    void this.#go(world);
  }

  dispose(): void {
    this.#world = undefined;
  }
}

const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };

/** The height of the ground, or of whatever stands there, once it has loaded. */
function topOf({ physics }: World, x: number, z: number): number {
  const hit = new CastHit();
  return castRay(physics, { x, y: 200, z }, DOWN, 300, GROUND, hit) ? hit.point.y : 0;
}

function goals(query: URLSearchParams): ((world: World) => Promise<void>) | undefined {
  /** The player beside a car, on the driver's side. */
  const park = async (world: World, model: string, x: number, z: number, heading: number): Promise<void> => {
    const beside = { x: x + Math.cos(heading) * 2.2, z: z + Math.sin(heading) * 2.2 };
    await saves.prepare(x, z);
    vehicles.spawn(model, { x, y: topOf(world, x, z) + 0.05, z }, heading);
    teleportPlayer({ ...beside, y: topOf(world, beside.x, beside.z) + 0.1 });
  };
  const course = COURSES.find(({ id }) => id === query.get('race'));
  if (course) {
    const [{ x, z }, way] = [course.at(course.start), course.wayAt(course.start)];
    return (world) => park(world, 'sports', x, z, Math.atan2(way.x, -way.z));
  }
  const model = { taxi: 'taxi', vigilante: 'police-car' }[query.get('job') ?? ''];
  const street = COURSES.find(({ id }) => id === 'legion');
  if (model !== undefined && street) {
    const at = street.start + 30;
    const [{ x, z }, way] = [street.at(at), street.wayAt(at)];
    return (world) => park(world, model, x, z, Math.atan2(way.x, -way.z));
  }
  const jump = JUMPS.find(({ id }) => id === query.get('jump'));
  if (jump) {
    const { x, z } = forwardOf(jump);
    const back = LENGTH + jump.run;
    return (world) => park(world, 'sports', jump.x - x * back, jump.z - z * back, jump.heading);
  }
  const dragon = DRAGONS.find(({ id }) => id === query.get('dragon'));
  if (!dragon) return undefined;
  return async () => {
    await saves.prepare(dragon.x, dragon.z);
    teleportPlayer({ x: dragon.x + 2.2, y: dragon.y + 0.3, z: dragon.z + 2.2 });
  };
}

// The tests load every system without a page.
if (typeof window !== 'undefined') {
  const go = goals(new URLSearchParams(window.location.search));
  if (go) systems.register({ id: 'gameplay/activities-demo', order: SystemOrder.ai, create: () => new Demo(go) });
}

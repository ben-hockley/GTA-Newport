/** What is around the player that is not simply solid: the river and ladders. */
import RAPIER, { type Collider, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { Vec3 } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';

/** `userData.ladder` of a ladder's body. See `LadderBody` in `src/world/water/access.ts`. */
export interface LadderSpot {
  readonly x: number;
  readonly z: number;
  readonly bottom: number;
  readonly top: number;
  readonly outX: number;
  readonly outZ: number;
}
interface FlowingBody {
  flowAt?(x: number, z: number, out: { x: number; z: number }): void;
}

const WATER = queryGroups('water');
const STATIC = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
/** Metres above the feet from which water is looked for. More than anyone falls into it in a step. */
const ABOVE = 30;

export class Surroundings {
  /** World height of the water's surface, or -Infinity where there is none. */
  water = -Infinity;
  /** Metres a second. */
  readonly flow = { x: 0, z: 0 };

  readonly #physics: PhysicsWorld;
  readonly #hit = new CastHit();
  readonly #from = new Vector3();
  readonly #reach = new RAPIER.Ball(1.05);
  #ladder: LadderSpot | undefined;
  #nearest = Infinity;
  readonly #meet = (collider: Collider): boolean => {
    const ladder = (collider.parent()?.userData as { ladder?: LadderSpot } | undefined)?.ladder;
    if (ladder) {
      const distance = Math.hypot(ladder.x - this.#from.x, ladder.z - this.#from.z);
      if (distance < this.#nearest) [this.#ladder, this.#nearest] = [ladder, distance];
    }
    return true;
  };

  constructor(physics: PhysicsWorld) {
    this.#physics = physics;
  }

  findWater(feet: Readonly<Vec3>): void {
    this.#from.set(feet.x, feet.y + ABOVE, feet.z);
    this.flow.x = this.flow.z = 0;
    if (!castRay(this.#physics, this.#from, DOWN, ABOVE + 3, WATER, this.#hit)) {
      this.water = -Infinity;
      return;
    }
    this.water = this.#hit.point.y;
    const body = this.#hit.collider?.parent()?.userData as FlowingBody | undefined;
    body?.flowAt?.(feet.x, feet.z, this.flow);
  }

  /** The nearest ladder that someone here could take hold of. */
  findLadder(feet: Readonly<Vec3>): LadderSpot | undefined {
    this.#ladder = undefined;
    this.#nearest = Infinity;
    this.#from.set(feet.x, feet.y + 0.6, feet.z);
    this.#physics.intersectionsWithShape(this.#from, UPRIGHT, this.#reach, this.#meet, undefined, STATIC);
    return this.#ladder;
  }
}

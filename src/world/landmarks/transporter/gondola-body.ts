import RAPIER, { type Collider, type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { collisionGroups, queryGroups } from '../../../engine/layers.ts';
import type { Bank } from './crossing.ts';
import { AT, CABIN, DECK, DESK, KERB, LONG, ROAD, STOP, TOWER, WIDE } from './frame.ts';

type Block = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];

/** What is solid on it, in its own metres. */
export function gondolaBlocks(): Block[] {
  const blocks: Block[] = [[-LONG, LONG, -0.4, 0, -WIDE, WIDE]];
  const add = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => { blocks.push([x0, x1, y0, y1, Math.min(z0, z1), Math.max(z0, z1)]); };
  for (const side of [-1, 1]) {
    add(-LONG, LONG, 0, KERB, side * ROAD, side * WIDE);
    // The rail towards the river, higher than anyone jumps by accident, and the netting at both ends.
    add(-LONG, LONG, 0, 1.3, side * (WIDE - 0.12), side * WIDE);
    for (const end of [-1, 1]) {
      add(end * LONG - (end + 1) * 0.06, end * LONG - (end - 1) * 0.06, 0, 1.3, side * ROAD, side * WIDE);
      add(end * (LONG - 0.12) - 0.12, end * (LONG - 0.12) + 0.12, 0, 3.3, side * (ROAD + 0.12) - 0.12, side * (ROAD + 0.12) + 0.12);
    }
    add(-LONG - 0.2, LONG + 0.2, 2.7, 3, side * (ROAD - 0.25), side * (WIDE + 0.1));
  }
  const [cx, cz] = CABIN;
  add(cx - 1.1, cx + 1.1, KERB, 2.9, cz - 0.85, cz + 0.8);
  add(cx - 1.3, cx + 1.3, 2.9, 5.2, cz - 1.3, cz + 1.3);
  const [dx, dz] = DESK;
  add(dx - 0.24, dx + 0.24, KERB, 1.2, dz - 0.22, dz + 0.22);
  return blocks;
}

const SOLID = collisionGroups('static');
const RIDERS = queryGroups('vehicles', 'characters', 'ragdolls');
const LEVEL = { x: 0, y: 0, z: 0, w: 1 };
/** Half the size of a shut gate. */
const GATE = new RAPIER.Cuboid(0.08, 0.7, ROAD);

/** The solid side of the gondola and of all four pairs of gates. */
export class GondolaBody {
  readonly rigid: RigidBody;
  readonly #physics: PhysicsWorld;
  readonly #landings: RigidBody;
  /** West and east: on the gondola, and on the landings. */
  readonly #gates: readonly (readonly [Collider, Collider])[];
  /** Where nobody may be when gates close. */
  readonly #between = new RAPIER.Cuboid(0.55, 0.6, ROAD - 0.1);
  readonly #at = { x: AT[0] as number, y: AT[1] + DECK, z: AT[2] };
  readonly #look = { x: 0, y: AT[1] + DECK + 0.75, z: AT[2] };

  constructor(physics: PhysicsWorld, x: number) {
    this.#physics = physics;
    this.#at.x = AT[0] + x;
    this.rigid = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.#at.x, this.#at.y, this.#at.z));
    this.rigid.userData = { surface: 'metal' };
    for (const [x0, x1, y0, y1, z0, z1] of gondolaBlocks()) {
      physics.createCollider(
        RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setCollisionGroups(SOLID).setFriction(1),
        this.rigid,
      );
    }
    this.#landings = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...AT));
    this.#landings.userData = { surface: 'metal' };
    const gate = (end: number, y: number, parent: RigidBody): Collider => physics.createCollider(new RAPIER.ColliderDesc(GATE).setTranslation(end, y, 0).setCollisionGroups(SOLID), parent);
    this.#gates = [-1, 1].map((end) => [gate(end * (LONG - 0.12), 0.7, this.rigid), gate(end * (STOP + 0.22), DECK + 0.7, this.#landings)] as const);
  }

  /** Call before the physics step. `open` is the bank where people get on and off, or 0. */
  update(x: number, open: Bank | 0): void {
    const next = AT[0] + x;
    // What does not move must not be told to, or nothing on it could ever come to rest.
    if (next !== this.#at.x) {
      this.#at.x = next;
      this.rigid.setNextKinematicTranslation(this.#at);
    }
    this.#gates.forEach((pair, i) => {
      const shut = open !== (i === 0 ? -1 : 1);
      for (const gate of pair) if (gate.isEnabled() !== shut) gate.setEnabled(shut);
    });
  }

  /** Whether anybody stands where the gates of a bank would close. */
  blocked(bank: Bank): boolean {
    this.#look.x = AT[0] + bank * (TOWER + LONG + 0.05);
    return this.#physics.intersectionWithShape(this.#look, LEVEL, this.#between, undefined, RIDERS) !== null;
  }

  dispose(): void {
    this.#physics.removeRigidBody(this.rigid);
    this.#physics.removeRigidBody(this.#landings);
  }
}

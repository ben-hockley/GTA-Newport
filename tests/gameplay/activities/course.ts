/** A whole city to drive and walk through, and those who do. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { CharacterBody } from '../../../src/characters/player/body.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { Flight, forwardOf, type Jump, JUMPS, LENGTH, type Outcome, solidOf } from '../../../src/gameplay/activities/jumps.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';

const STEP = 1 / 60;

export function addRamps(physics: PhysicsWorld): void {
  for (const jump of JUMPS) {
    if (jump.built) continue;
    const { points, index } = solidOf(jump);
    physics.createCollider(RAPIER.ColliderDesc.trimesh(points, index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')));
  }
  physics.step();
}

export function groundUnder(physics: PhysicsWorld, x: number, z: number, from = 200): number {
  const hit = physics.castRay(new RAPIER.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), 400, true);
  if (!hit) throw new Error(`Nothing at ${String(x)}, ${String(z)}`);
  return from - hit.timeOfImpact;
}

export interface Flown {
  readonly outcome: Outcome | undefined;
  /** Metres a second at the edge. */
  readonly speed: number;
  /** Metres that it was off the middle of the ramp there. */
  readonly off: number;
}

/** Drives flat out at a ramp, and keeps the nose along the flight, as a player would. */
export function jumpWith(physics: PhysicsWorld, jump: Jump, model: string): Flown {
  let last = 0;
  const parts = { physics, createEntity: () => ++last as EntityId, destroyEntity: () => undefined, attach: () => undefined };
  const fleet = new Fleet(parts);
  const { x: fx, z: fz } = forwardOf(jump);
  const back = LENGTH + jump.run;
  const [x, z] = [jump.x - fx * back, jump.z - fz * back];
  const car = fleet.spawn(model, { x, y: groundUnder(physics, x, z) + 0.3, z }, jump.heading);
  const flight = new Flight();
  const forward = new Vector3();
  let [outcome, speed, off] = [undefined as Outcome | undefined, 0, Infinity];
  for (let time = 0; time < 40 && !outcome; time += STEP) {
    const [dx, dz] = [car.position.x - jump.x, car.position.z - jump.z];
    const [ahead, side] = [dx * fx + dz * fz, dz * fx - dx * fz];
    forward.set(0, 0, -1).applyQuaternion(car.rotation);
    let [throttle, brake, steer] = [flight.settling ? 0 : 1, flight.settling ? 0.6 : 0, 0];
    if (flight.jump) {
      // The throttle tips the nose down and the brake lifts it.
      const { x: vx, y: vy, z: vz } = car.velocity;
      const tip = Math.max(-1, Math.min(1, 4 * (Math.asin(forward.y) - Math.atan2(vy * 0.7, Math.hypot(vx, vz)))));
      [throttle, brake] = [Math.max(0, tip), Math.max(0, -tip)];
    } else {
      const [ax, az] = [fx * 18 + fz * side, fz * 18 - fx * side];
      steer = Math.max(-1, Math.min(1, 2 * Math.atan2(forward.x * az - forward.z * ax, forward.x * ax + forward.z * az)));
      if (ahead < 0 && !flight.settling) [speed, off] = [car.speed, Math.abs(side)];
    }
    car.setControls({ throttle, brake, steer, handbrake: false });
    fleet.step(STEP);
    physics.step();
    fleet.settle();
    outcome = flight.step(STEP, car);
    if (time > 6 && !flight.jump && !flight.settling && Math.abs(car.speed) < 0.5) break;
  }
  fleet.remove(car.entity);
  physics.step();
  return { outcome, speed, off };
}

const CELL = 0.5;
const STEPS = 5;
/** How far the feet follow the ground down, as in the player's motor. */
const FOLLOW = 0.36;
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Looks for a way on foot with the player's own body, without jumping or climbing. Returns its length in metres, or undefined. */
export function walkTo(physics: PhysicsWorld, start: Readonly<Vector3>, goal: Readonly<{ x: number; y: number; z: number }>, most = 60_000): number | undefined {
  const body = new CharacterBody(physics, 1 as EntityId);
  const { position } = body;
  const settle = (): boolean => {
    for (let i = 0; i < 40; i++) {
      const found = body.findGround(i === 0 ? FOLLOW : 40);
      if (found === 'walkable') return body.setHeight(body.groundHeight);
      if (found === 'none' && i > 0) return false;
      if (found === 'steep') {
        const { x, z } = body.normal;
        if (i > 0) position.y = Math.max(position.y - 40, body.groundHeight);
        body.slide(x * 0.15, -0.05, z * 0.15, false);
      }
    }
    return true;
  };
  const left = (at: Readonly<{ x: number; y: number; z: number }>): number => Math.hypot(at.x - goal.x, at.z - goal.z) + Math.abs(at.y - goal.y) * 0.8;
  // Buckets of half a metre, because the nearest one is always wanted next.
  const waiting: { at: Vector3; gone: number }[][] = [];
  const known = new Set<string>();
  let lowest = 0;
  const note = (gone: number): void => {
    const key = [position.x, position.z, position.y].map((value) => Math.round(value / CELL)).join(',');
    if (known.has(key)) return;
    known.add(key);
    const bucket = Math.round((left(position) * 1.6 + gone) * 2);
    (waiting[bucket] ??= []).push({ at: position.clone(), gone });
    lowest = Math.min(lowest, bucket);
  };
  try {
    position.copy(start);
    settle();
    lowest = Infinity;
    note(0);
    while (lowest < waiting.length && known.size < most) {
      const from = waiting[lowest]?.pop();
      if (!from) {
        lowest++;
        continue;
      }
      if (Math.hypot(from.at.x - goal.x, from.at.z - goal.z) < 0.8 && Math.abs(from.at.y - goal.y) < 0.8) return from.gone;
      for (const [x, z] of WAYS) {
        position.copy(from.at);
        let free = true;
        for (let step = 0; step < STEPS && free; step++) {
          body.slide((x * CELL) / STEPS, 0, (z * CELL) / STEPS, true);
          free = settle();
        }
        if (free) note(from.gone + CELL);
      }
    }
    return undefined;
  } finally {
    body.dispose();
  }
}

/** Ten minutes of someone leaning on the keyboard, in the gym and along the river. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { queryGroups } from '../../../src/engine/layers.ts';
import { CastHit, castRay, createPhysicsWorld } from '../../../src/engine/physics.ts';
import { type Intent, Motor } from '../../../src/characters/player/motor.ts';
import { buildCourse, HALL, LADDERS, PIECES, POOL } from '../../../src/dev/gym/course.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import { createQuayWalls } from '../../../src/world/terrain/quay-wall.ts';
import { addAccess, buildSlipways, placeLadders, placeSlipways } from '../../../src/world/water/access.ts';
import { Buoyancy } from '../../../src/world/water/buoyancy.ts';
import { RIVER_AREA } from '../../../src/world/water/maps.ts';
import { ground, quays } from '../../world/terrain/data.ts';
import { DT, still } from './gym.ts';

const MINUTES = 10;
const STEPS = MINUTES * 3600;
const SOLID = queryGroups('static');
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Report {
  /** Steps in which the middle of the body was inside something solid. */
  inside: number;
  rescues: number;
  /** Times that nothing worked: every direction and a jump, for five seconds. */
  stuck: number;
  modes: Set<string>;
  lowest: number;
  scripts: number;
}

/** Holds random keys for random times. Every ten seconds, checks that the player can still get away. */
function mash(physics: PhysicsWorld, motor: Motor, seed: number, each: (intent: Intent) => void): Report {
  const random = randomFrom(seed);
  const intent = still();
  const report: Report = { inside: 0, rescues: 0, stuck: 0, modes: new Set(), lowest: Infinity, scripts: 0 };
  motor.events.began = () => report.scripts++;
  const { position } = motor.body;
  const core = new RAPIER.Ball(0.2);
  const middle = new Vector3();
  let hold = 0;
  const step = (): void => {
    each(intent);
    motor.step(DT, intent);
    physics.step();
    intent.jump = intent.crouch = false;
    report.modes.add(motor.mode);
    report.lowest = Math.min(report.lowest, position.y);
    if (motor.mode !== 'script') {
      middle.copy(position).y += 0.8;
      if (physics.intersectionWithShape(middle, UPRIGHT, core, undefined, SOLID)) report.inside++;
    }
  };
  for (let i = 0; i < STEPS; i++) {
    if (--hold <= 0) {
      hold = 5 + Math.floor(random() ** 2 * 200);
      const angle = random() * Math.PI * 2;
      const push = random() < 0.12 ? 0 : random() < 0.2 ? random() : 1;
      intent.x = Math.sin(angle) * push;
      intent.z = Math.cos(angle) * push;
      intent.ahead = random() < 0.7 ? 1 : random() < 0.5 ? -1 : 0;
      intent.sprint = random() < 0.5;
      intent.reach = random() < 0.4;
    }
    if (random() < 0.04) intent.jump = true;
    if (random() < 0.003) intent.crouch = true;
    step();
    if (i % 600 !== 599) continue;
    const from = position.clone();
    let away = 0;
    for (let k = 0; k < 10 && away < 1; k++) {
      const angle = (k * Math.PI * 2) / 8;
      Object.assign(intent, { x: Math.sin(angle), z: Math.cos(angle), ahead: k % 2 ? 1 : -1, sprint: false, reach: true, jump: k > 1 });
      for (let n = 0; n < 60; n++) {
        step();
        away = Math.max(away, position.distanceTo(from));
      }
    }
    if (away < 1) {
      report.stuck++;
      console.error(`stuck at ${from.toArray().map((v) => v.toFixed(2)).join(', ')}, ${motor.mode}`);
    }
    hold = 0;
  }
  report.rescues = motor.rescues;
  return report;
}

const SEEDS = (process.env.SEEDS ?? '1').split(',').map(Number);

test.each(SEEDS)('ten minutes of random keys in the gym, seed %i: never stuck, never through the floor or a wall', async (seed) => {
  const physics = await createPhysicsWorld();
  buildCourse(physics);
  physics.step();
  const motor = new Motor(physics, 1 as EntityId);
  const { position } = motor.body;
  const spread = randomFrom(seed * 7);
  let steps = 0;
  const report = mash(physics, motor, seed, (intent) => {
    // Somewhere else every 8 seconds, or most of the time would go by in one corner.
    if (steps++ % 480 !== 0) return;
    if (spread() < 0.2) {
      const { x, z, bottom, outX, outZ } = LADDERS[Math.floor(spread() * LADDERS.length)] ?? { x: 0, z: 0, bottom: 0, outX: 0, outZ: 0 };
      motor.place({ x: x + outX * 0.6, y: bottom + spread() * 2, z: z + outZ * 0.6 });
      return;
    }
    if (spread() < 0.3) {
      // Up to one of the walls and blocks that can be climbed, with a jump.
      motor.place({ x: -9 + spread() * 15, y: 0, z: spread() < 0.5 ? 2.8 : -1.9 });
      Object.assign(intent, { x: 0, z: -1, jump: true });
      return;
    }
    for (;;) {
      const piece = PIECES[Math.floor(spread() * PIECES.length)];
      const corner = piece?.corners[Math.floor(spread() * piece.corners.length)];
      if (!corner) continue;
      const place = new Vector3((spread() - 0.5) * 3, Math.max(0, corner.y) + 0.1, (spread() - 0.5) * 3).add(new Vector3(corner.x, 0, corner.z));
      if (Math.max(Math.abs(place.x), Math.abs(place.z)) > HALL - 0.5 || !motor.body.fits(place)) continue;
      motor.place(place);
      break;
    }
  });
  expect(report).toMatchObject({ inside: 0, rescues: 0, stuck: 0 });
  expect(report.lowest).toBeGreaterThan(POOL.bed - 0.05);
  expect(report.scripts).toBeGreaterThan(20);
  expect([...report.modes].toSorted()).toEqual(['air', 'ground', 'ladder', 'script', 'swim']);
  expect(Math.max(Math.abs(position.x), Math.abs(position.z))).toBeLessThan(HALL);
}, 120_000);

test.each(SEEDS)('ten minutes of random keys, seed %i, along the quays, mud and slipways of the real river', async (seed) => {
  const physics = await createPhysicsWorld();
  addGround(physics, ground, createQuayWalls(quays));
  addAccess(physics, placeLadders(quays, ground), buildSlipways(placeSlipways(ground)));
  let level = -2.5;
  const river = new Buoyancy(physics, RIVER_AREA, level, (_x, _z, out) => {
    out.x = 0.2;
    out.z = 0.7;
  });
  physics.step();
  const motor = new Motor(physics, 1 as EntityId);
  const spread = randomFrom(seed * 3);
  const hit = new CastHit();
  const spots = [...placeLadders(quays, ground), ...placeSlipways(ground).map(({ line }) => ({ x: line[5]?.[0] ?? 0, z: line[5]?.[2] ?? 0 }))];
  let steps = 0;
  const report = mash(physics, motor, seed, () => {
    if (steps % 1200 === 0) {
      const spot = spots[Math.floor(spread() * spots.length)] ?? { x: 0, z: 0 };
      const [x, z] = [spot.x + (spread() - 0.5) * 12, spot.z + (spread() - 0.5) * 12];
      // From above, because there is a hollow under each slipway.
      castRay(physics, { x, y: 60, z }, { x: 0, y: -1, z: 0 }, 100, SOLID, hit);
      motor.place({ x, y: Math.max(hit.point.y, level - 1) + 0.1, z });
    }
    steps++;
    // A whole tide in every four minutes.
    level = -5.5 + 3 * Math.cos((steps * Math.PI * 2) / 14400);
    river.update(level, DT);
  });
  expect(report).toMatchObject({ rescues: 0, stuck: 0 });
  expect(report.inside).toBe(0);
}, 120_000);

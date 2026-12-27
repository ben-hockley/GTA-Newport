/** Every car that stands somewhere at the start stands level, and can be driven to a road. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { BAYS } from '../../../src/vehicles/interaction/bays.ts';
import { HANDLING } from '../../../src/vehicles/physics/handling.ts';
import { baysOf } from '../../../src/world/districts/structures.ts';
import { LARGEST } from '../../../tools/districts/files.ts';
import { allBays, clashes, type Exit, laneMiddles, ParkingCheck, type Stand } from '../../../tools/districts/parking.ts';
import { solidNewport } from '../../../tools/districts/solids.ts';

const problems = (check: ParkingCheck, stands: readonly Stand[]): string[] => stands.flatMap((stand) => check.problem(stand) ?? []);

describe('in Newport', () => {
  let physics: PhysicsWorld;
  const lanes = laneMiddles();
  beforeAll(async () => { physics = await solidNewport(); }, 120_000);

  test('a van can stand in every bay and leave it', () => {
    const bays = allBays();
    expect(bays.length).toBeGreaterThan(1000);
    expect(problems(new ParkingCheck(physics, lanes), bays)).toEqual([]);
  }, 300_000);

  test('every parked car can leave while the others stay', () => {
    const cars = BAYS.map(({ model, x, y, z, heading }): Stand => {
      const { length, width } = HANDLING.get(model)?.size ?? expect.fail(model);
      return { what: `the ${model}`, x, y, z, heading, length, width };
    });
    expect(problems(new ParkingCheck(physics, lanes, cars), cars)).toEqual([]);
  }, 300_000);

  test('the row that stood on the wall of Alacrity House is found', () => {
    const old = baysOf({ from: [101, 345.6], to: [119, 345.6], faces: 0 }).map(([x, z]): Stand => ({ what: 'a bay', x, y: 7.4, z, heading: 0, ...LARGEST }));
    expect(old).toHaveLength(7);
    expect(problems(new ParkingCheck(physics, lanes), old)).toHaveLength(7);
  });
});

test('no bay lies across another', () => {
  expect(clashes(allBays())).toEqual([]);
});

describe('on a flat yard with a road along its south side', () => {
  const road = Array.from({ length: 41 }, (_, i): Exit => [i - 20, 0, 20]);
  const car: Stand = { what: 'a car', x: 0, y: 0, z: 0, heading: 0, ...LARGEST };
  /** Boxes by their middle and size, on ground that ends at x = 30. */
  const problem = async (boxes: readonly (readonly [x: number, y: number, z: number, width: number, height: number, depth: number])[], stand = car, taken: readonly Stand[] = []): Promise<string | undefined> => {
    const physics = await createPhysicsWorld();
    for (const [x, y, z, width, height, depth] of [[0, -0.5, 0, 60, 1, 60] as const, ...boxes]) {
      physics.createCollider(RAPIER.ColliderDesc.cuboid(width / 2, height / 2, depth / 2).setTranslation(x, y, z).setCollisionGroups(collisionGroups('static')));
    }
    physics.step();
    const found = new ParkingCheck(physics, road, taken).problem(stand);
    physics.free();
    return found;
  };

  test('nothing is wrong with open ground, whichever way the car faces', async () => {
    for (const heading of [0, 1, Math.PI / 2, Math.PI]) expect(await problem([], { ...car, heading })).toBeUndefined();
  });

  test('a wall, a kerb, a post and a drop are told apart', async () => {
    expect(await problem([[0, 0.45, 2, 8, 0.9, 0.26]])).toBe('a car at 0.0, 0.0 stands in something solid');
    expect(await problem([[0, 0.06, 2, 8, 0.12, 2]])).toMatch('stands on a step');
    expect(await problem([[0.75, 1, 0.13, 0.1, 0.5, 0.1]])).toMatch(/stands (in something solid|on a step)/);
    expect(await problem([], { ...car, x: 29.5 })).toMatch('hangs over a drop');
  });

  test('a yard needs a gate that is wide enough, and a kerb does not close it', async () => {
    const walls = [[0, 1, -8, 16, 2, 0.3], [-8, 1, 0, 0.3, 2, 16], [8, 1, 0, 0.3, 2, 16]] as const;
    expect(await problem([...walls, [0, 1, 8, 16, 2, 0.3]])).toMatch('has no way out to a road');
    expect(await problem([...walls, [-4.8, 1, 8, 6.4, 2, 0.3], [4.8, 1, 8, 6.4, 2, 0.3]])).toBeUndefined();
    expect(await problem([...walls, [-4.4, 1, 8, 7.2, 2, 0.3], [4.4, 1, 8, 7.2, 2, 0.3]])).toMatch('has no way out');
    expect(await problem([...walls, [0, 0.06, 8, 16, 0.12, 2]])).toBeUndefined();
  });

  test('other cars can be in the way', async () => {
    const ring = [[0, -5.5, 0], [0, 5.5, 0], [-2.2, 0, 0], [2.2, 0, 0]].map(([x = 0, z = 0, heading = 0]): Stand => ({ ...car, x, z, heading }));
    expect(await problem([], car, ring)).toMatch('has no way out');
    expect(await problem([], car, ring.slice(1))).toBeUndefined();
  });
});

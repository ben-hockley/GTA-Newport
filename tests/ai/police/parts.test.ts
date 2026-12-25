import RAPIER from '@dimforge/rapier3d-compat';
import { InstancedMesh, Matrix4, Scene } from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Car } from '../../../src/ai/crowd/cars.ts';
import { seeded } from '../../../src/ai/crowd/random.ts';
import { Barriers, BLOCK } from '../../../src/ai/police/barriers.ts';
import { Helicopter } from '../../../src/ai/police/helicopter.ts';
import { Intel } from '../../../src/ai/police/intel.ts';
import { Roads, Route } from '../../../src/ai/police/roads.ts';
import { RESPONSES, SPAWN } from '../../../src/ai/police/rules.ts';
import { site } from '../../../src/ai/police/sites.ts';
import { type Span, spanAt } from '../../../src/ai/police/span.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { gameState } from '../../../src/engine/state.ts';
import { type Vehicle, vehicles } from '../../../src/engine/vehicles.ts';
import { createNetwork } from '../traffic/town.ts';
import { PoliceTown } from './town.ts';

const network = createNetwork();
const roads = new Roads(network);
const STILL = { x: 0, y: 0, z: 0 };

test('more stars never mean fewer or slower police', () => {
  for (const level of [1, 2, 3, 4, 5] as const) {
    const [now, next] = [RESPONSES[level], RESPONSES[(level + 1) as 2]];
    for (const key of ['cars', 'armed', 'top', 'nerve'] as const) expect(next[key]).toBeGreaterThanOrEqual(now[key]);
    expect(next.every).toBeLessThanOrEqual(now.every);
  }
  expect(RESPONSES[2].armed).toBe(0);
  expect(RESPONSES[3].armed).toBeGreaterThan(0);
  expect(RESPONSES[3].helicopter).toBe(false);
  expect(RESPONSES[4].helicopter).toBe(true);
  expect(RESPONSES[4].bridges).toBe(false);
  expect(RESPONSES[5].bridges).toBe(true);
});

describe('roads', () => {
  test('a route crosses the river by a bridge and ends at the goal', () => {
    const route = new Route();
    roads.free = true;
    expect(roads.plan({ x: -60, y: 8, z: 120 }, 0, 0, { x: 620, y: 10, z: 110 }, route)).toBe(true);
    const points = route.points.slice(0, route.count);
    const last = points.at(-1);
    expect(Math.hypot((last?.x ?? 0) - 620, (last?.z ?? 0) - 110)).toBeLessThan(40);
    for (const [i, { x, z }] of points.entries()) {
      const before = points[i - 1];
      if (before) expect(Math.hypot(x - before.x, z - before.z)).toBeLessThan(25);
    }
  });

  test('a span reaches over all lanes of a road', () => {
    const place = roads.nearest({ x: 105, y: 10, z: 0 });
    if (!place) throw new Error('Newport Bridge is missing');
    const span = spanAt(network, place.track, place.s);
    expect(span.width).toBeGreaterThan(place.track.width * 1.5);
    expect(Math.hypot(span.tx, span.tz)).toBeCloseTo(1);
  });
});

describe('where police come from', () => {
  test('only from places that the player cannot see, and not close by', () => {
    const random = seeded(3);
    const player = { x: -60, y: 8, z: 120 };
    let found = 0;
    for (let i = 0; i < 30; i++) {
      // They can see everything to the east.
      const at = site(roads, player, STILL, { visible: (x) => x > player.x, cars: [] }, random);
      if (!at) continue;
      found++;
      expect(at.x).toBeLessThanOrEqual(player.x);
      expect(Math.hypot(at.x - player.x, at.z - player.z)).toBeGreaterThan(SPAWN.near * 0.6);
    }
    expect(found).toBeGreaterThan(15);
    expect(site(roads, player, STILL, { visible: () => true, cars: [] }, random)).toBeUndefined();
  });
});

describe('on the road', () => {
  const span: Span = { x: 0, y: 0, z: 0, tx: 0, tz: -1, width: 8 };
  let physics: RAPIER.World;
  let barriers: Barriers;
  beforeEach(async () => {
    await RAPIER.init();
    physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    barriers = new Barriers(physics, (x, _, z) => {
      const hit = physics.castRay(new RAPIER.Ray({ x, y: 1.1, z }, { x: 0, y: -1, z: 0 }), 1.1, true);
      return hit ? 1.1 - hit.timeOfImpact : 0;
    });
  });
  afterEach(() => {
    vehicles.provide(undefined);
    barriers.dispose();
    physics.free();
  });

  function car(entity: number): { vehicle: Vehicle; near: Car; to(z: number): void } {
    const wheels = [[-0.7, -1.3], [0.7, -1.3], [-0.7, 1.3], [0.7, 1.3]].map(([x = 0, z = 0]) => ({ grounded: true, contact: { x, y: 0, z }, offset: z }));
    const vehicle = { entity: entity as EntityId, wheels, flat: [false, false, false, false] } as unknown as Vehicle;
    const near = { entity: entity as EntityId, x: 0, y: 0, z: 0 } as Car;
    return { vehicle, near, to: (z) => {
      (near as { z: number }).z = z;
      for (const wheel of wheels) wheel.contact.z = z + wheel.offset;
    } };
  }

  test('spikes flatten the tyres of whoever crosses them, but not those of the police', () => {
    const [thief, patrol] = [car(1), car(2)];
    vehicles.provide({ of: (entity: EntityId) => (entity === (1 as EntityId) ? thief.vehicle : patrol.vehicle) } as unknown as Parameters<typeof vehicles.provide>[0]);
    barriers.addStrip(span);
    const spared = new Set([2 as EntityId]);
    // 40 m/s, so that no wheel ever stands on the strip.
    for (let z = 10; z > -10; z -= 0.67) {
      thief.to(z);
      patrol.to(z);
      barriers.step([thief.near, patrol.near], spared);
      if (z > 2.2) expect(thief.vehicle.flat).toEqual([false, false, false, false]);
    }
    expect(thief.vehicle.flat).toEqual([true, true, true, true]);
    expect(patrol.vehicle.flat).toEqual([false, false, false, false]);
  });

  test('barriers stand on the road, and not on top of a ramp that is in it', () => {
    physics.createCollider(RAPIER.ColliderDesc.cuboid(0.8, 0.45, 0.8).setTranslation(1, 0.45, 0));
    physics.step();
    barriers.addRow(span);
    const place = new Matrix4();
    let count = 0;
    for (const mesh of barriers.object.children) for (let i = 0; mesh instanceof InstancedMesh && mesh.visible && i < mesh.count; i++, count++) {
      mesh.getMatrixAt(i, place);
      expect(place.elements[13]).toBeCloseTo(0);
    }
    expect(count).toBeGreaterThan(3);
  });

  test('a row of barriers closes the road from kerb to kerb, until it is taken away', () => {
    barriers.addRow(span);
    physics.step();
    const open = (x: number): boolean => physics.castRay(new RAPIER.Ray({ x, y: BLOCK.high / 2, z: 5 }, { x: 0, y: 0, z: -1 }), 10, true) === null;
    for (let x = -3.9; x < 4; x += 0.3) expect(open(x)).toBe(false);
    // Another one elsewhere does not lift this one onto itself.
    const other = { ...span, z: 100 };
    barriers.addRow(other);
    const place = new Matrix4();
    for (const mesh of barriers.object.children) for (let i = 0; mesh instanceof InstancedMesh && i < mesh.count; i++) {
      mesh.getMatrixAt(i, place);
      expect(place.elements[13]).toBeCloseTo(0);
    }
    barriers.removeRow(other);
    barriers.removeRow(span);
    physics.step();
    expect(open(0)).toBe(true);
  });
});

describe('helicopter', () => {
  let town: PoliceTown;
  afterEach(() => { town.close(); });

  test('comes to the player, and crashes when it is shot down', async () => {
    town = await PoliceTown.open(-60, 120, false);
    const intel = new Intel();
    await town.raise(4);
    const { world } = town;
    const flying = new Helicopter(world, world.physics, intel, 0, new Scene());
    await town.run(25, () => gameState.current !== 'playing', () => {
      intel.update(world, 1 / 60);
      flying.step(1 / 60, intel, true, 1);
    });
    const { x, y, z } = flying.position;
    expect(Math.hypot(x - town.at.x, z - town.at.z)).toBeLessThan(90);
    expect(y - town.at.y).toBeGreaterThan(20);
    flying.applyDamage({ amount: 2000, type: 'bullet', source: world.player, point: { x, y, z }, impulse: STILL });
    expect(flying.awake).toBe(false);
    for (let i = 0; i < 60 * 15 && !flying.done; i++) flying.step(1 / 60, intel, true, 1);
    expect(flying.position.y).toBeLessThan(y - 15);
    flying.dispose();
  }, 60_000);
});

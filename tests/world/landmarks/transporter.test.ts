import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { BufferGeometry, Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { drawn, keyOf } from '../../../src/world/landmarks/centre/slots.ts';
import { bridgeLines, cableHeight, gondolaLines } from '../../../src/world/landmarks/transporter/cables.ts';
import { type Bank, Crossing } from '../../../src/world/landmarks/transporter/crossing.ts';
import * as frame from '../../../src/world/landmarks/transporter/frame.ts';
import { GondolaBody } from '../../../src/world/landmarks/transporter/gondola-body.ts';
import { drawLattices, isSheet } from '../../../src/world/landmarks/transporter/lattice.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import { colliderOf, countTriangles, createIo, listLods, sceneOf } from '../../../tools/assets/model.ts';
import { mesh, terrain } from '../roads/data.ts';
import { type Triangles, trianglesOf, walkAll } from './site.ts';

const { AT, CALLS, DECK, LONG, ROPES, STOP, TOWER, WALK, WIDE } = frame;
const NAMES = ['tower', 'boom', 'gondola', 'gate', 'west', 'east'] as const;
type Name = (typeof NAMES)[number];

const io = await createIo();
const models = new Map(await Promise.all(NAMES.map(async (name) => {
  const scene = sceneOf(await io.readBinary(readFileSync(`assets/landmarks/transporter/${name}.glb`)));
  const solid = colliderOf(scene);
  if (!solid) throw new Error(`${name} has no collider`);
  return [name, { levels: listLods(scene), solid: trianglesOf(solid) }] as const;
})));
const model = (name: Name) => models.get(name) ?? expect.fail(name);

describe('the models', () => {
  const python = (file: string): string => readFileSync(`tools/blender/landmarks/transporter/${file}.py`, 'utf8');
  const numbers = (file: string, name: string): number[] => {
    const [, text] = new RegExp(`^${name} = (.+)$`, 'm').exec(python(file)) ?? expect.fail(`${file}.py has no ${name}`);
    return (text?.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  };

  test('were made with the sizes that the game uses', () => {
    for (const name of ['TOWER', 'DECK', 'WALK', 'GIRDER', 'END'] as const) expect(numbers('frame', name), name).toEqual([frame[name]]);
    expect(numbers('frame', 'SOFFIT, BOOM_TOP, TOP')).toEqual([frame.SOFFIT, 55.4, frame.TOP]);
    expect(numbers('frame', 'GONDOLA')).toEqual([LONG, WIDE]);
    expect(numbers('gondola', 'ROPES')).toEqual([...ROPES]);
    expect(numbers('gondola', 'CABIN')).toEqual([...frame.CABIN]);
    expect(numbers('gondola', 'DESK')).toEqual([...frame.DESK]);
    expect(numbers('gondola', 'ROAD')).toEqual([frame.ROAD]);
    expect(numbers('gondola', 'TROLLEY')).toEqual([frame.TROLLEY]);
    expect(numbers('gate', 'LENGTH, HEIGHT')[0]).toBe(frame.LEAF);
    expect(numbers('banks', 'KERB')).toEqual([frame.KERB]);
  });

  test('are made only of materials that the game has', () => {
    for (const { levels } of models.values()) {
      for (const [level, node] of levels.entries()) {
        for (const slot of node.listChildren().flatMap((child) => child.getMesh()?.listPrimitives() ?? []).concat(node.getMesh()?.listPrimitives() ?? []).map((primitive) => primitive.getMaterial()?.getName() ?? '')) {
          expect(isSheet(slot) || keyOf(drawn(slot, level)), slot).toBeTruthy();
        }
      }
    }
  });

  test('stay within 250,000 triangles close up and 5,000 far away', () => {
    const count: Record<Name, number> = { tower: 2, boom: 1, gondola: 1, gate: 8, west: 1, east: 1 };
    // Lines have two triangles, drawn from both sides.
    const lines = (bridgeLines().length + gondolaLines().length) * 4;
    const sum = (level: number, names: readonly Name[]): number => names.reduce((total, name) => total + count[name] * countTriangles(model(name).levels[level] ?? expect.fail(name)), lines);
    expect(sum(0, NAMES)).toBeLessThan(250_000);
    // Gates are not drawn from there.
    expect(sum(2, NAMES.filter((name) => name !== 'gate'))).toBeLessThan(5_000);
  });
});

test('the cables hang above the boom and lowest in the middle', () => {
  expect(cableHeight(0)).toBeGreaterThan(55.4);
  expect(cableHeight(TOWER)).toBeGreaterThan(frame.TOP);
  for (const { from, to } of [...bridgeLines(), ...gondolaLines()]) expect([...from, ...to].every(Number.isFinite)).toBe(true);
});

test('from far away the lattice is neither solid nor empty', () => {
  const picture = drawLattices();
  for (let column = 0; column < 4; column++) {
    let sum = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) sum += picture[y * 256 + column * 64 + x] ?? 0;
    const share = sum / 64 ** 2 / 255;
    expect(share, String(column)).toBeGreaterThan(0.15);
    expect(share, String(column)).toBeLessThan(0.6);
  }
});

describe('the gondola', () => {
  const NOBODY = { aboard: false, blocked: false };
  const run = (crossing: Crossing, seconds: number, riders = NOBODY, each?: () => void): void => {
    for (let i = 0; i < seconds * 60; i++) {
      crossing.step(1 / 60, riders);
      each?.();
    }
  };

  test('goes to and fro by day, and stops exactly at each bank', () => {
    const crossing = new Crossing();
    const stops: number[] = [];
    let last = true;
    let fastest = 0;
    run(crossing, 420, NOBODY, () => {
      if (crossing.docked && !last) stops.push(crossing.x);
      last = crossing.docked;
      fastest = Math.max(fastest, crossing.speed);
      if (!crossing.docked) expect(crossing.gate).toBe(0);
    });
    expect(stops.slice(0, 3)).toEqual([TOWER, -TOWER, TOWER]);
    // As fast as the real one.
    expect(fastest).toBeCloseTo(3, 1);
  });

  test('starts and stops gently', () => {
    const crossing = new Crossing();
    let [before, sharpest] = [0, 0];
    run(crossing, 150, NOBODY, () => {
      sharpest = Math.max(sharpest, Math.abs(crossing.speed - before) * 60);
      before = crossing.speed;
    });
    // Its last crawl of a few centimetres a second ends at once.
    expect(sharpest).toBeLessThan(4);
  });

  test('stays where it is at night until somebody rings on the other side', () => {
    const crossing = new Crossing();
    crossing.hours = 2;
    run(crossing, 200);
    expect(crossing.x).toBe(-TOWER);
    expect(crossing.canCall(-1)).toBe(false);
    expect(crossing.canCall(1)).toBe(true);
    let bells = 0;
    crossing.onBell = () => { bells++; };
    crossing.call(1);
    expect(crossing.canCall(1)).toBe(false);
    run(crossing, 90);
    expect(crossing.x).toBe(TOWER);
    // Ringing, leaving and arriving.
    expect(bells).toBe(3);
    run(crossing, 200);
    expect(crossing.x).toBe(TOWER);
  });

  test('comes back for somebody who rings while it is on its way to the other side', () => {
    const crossing = new Crossing();
    crossing.hours = 2;
    crossing.pull();
    run(crossing, 20);
    crossing.call(-1);
    run(crossing, 180);
    expect(crossing.x).toBe(-TOWER);
  });

  test('leaves soon once the player is on board, and obeys the lever', () => {
    const crossing = new Crossing();
    run(crossing, 14, { aboard: true, blocked: false });
    expect(crossing.docked).toBe(false);
    run(crossing, 20);
    crossing.pull();
    run(crossing, 10);
    const { x } = crossing;
    run(crossing, 5);
    expect(crossing.x).toBe(x);
    crossing.pull();
    run(crossing, 5);
    expect(crossing.x).toBeGreaterThan(x);
  });

  test('keeps its gates open while somebody stands between them', () => {
    const crossing = new Crossing();
    run(crossing, 60, { aboard: false, blocked: true });
    expect(crossing.docked).toBe(true);
    expect(crossing.gate).toBe(1);
    run(crossing, 2);
    crossing.step(1 / 60, { aboard: false, blocked: true });
    expect(crossing.leaving).toBe(false);
  });

  test('carries loads across without letting them slide', async () => {
    const physics = await createPhysicsWorld();
    const crossing = new Crossing();
    const body = new GondolaBody(physics, crossing.x);
    const loads = [[-2.5, -2], [2.5, -2], [-2.5, 2], [2.5, 2]].map(([x = 0, z = 0]) => {
      const load = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(AT[0] - TOWER + x, DECK + 0.51, AT[2] + z));
      physics.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.5, 0.8).setDensity(700).setFriction(1).setCollisionGroups(collisionGroups('vehicles')), load);
      return { load, x, z };
    });
    let lowest = Infinity;
    for (let i = 0; i < 115 * 60; i++) {
      crossing.step(1 / 60, { aboard: false, blocked: crossing.docked && crossing.gate > 0 && body.blocked(crossing.bank) });
      body.update(crossing.x, crossing.docked && !crossing.leaving ? crossing.bank : 0);
      physics.step();
      for (const { load } of loads) lowest = Math.min(lowest, load.translation().y);
    }
    expect(crossing.x).toBe(TOWER);
    expect(lowest).toBeGreaterThan(DECK + 0.45);
    for (const { load, x, z } of loads) {
      expect(load.translation().x - AT[0] - crossing.x).toBeCloseTo(x, 1);
      expect(load.translation().z - AT[2]).toBeCloseTo(z, 1);
    }
  }, 30_000);

  test('notices a car between the gates', async () => {
    const physics = await createPhysicsWorld();
    const body = new GondolaBody(physics, -TOWER);
    physics.step();
    expect(body.blocked(-1)).toBe(false);
    physics.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.6, 0.9).setTranslation(AT[0] - STOP - 1, DECK + 1, AT[2]).setCollisionGroups(collisionGroups('vehicles')));
    physics.step();
    expect(body.blocked(-1)).toBe(true);
    expect(body.blocked(1)).toBe(false);
  });
});

describe('someone on foot', () => {
  let physics: PhysicsWorld;
  beforeAll(async () => {
    physics = await createPhysicsWorld();
    addGround(physics, terrain, new BufferGeometry());
    const add = ({ points, index }: Triangles, x = 0, turned = false): void => {
      const placed = points.map((value, i) => (i % 3 === 0 ? (turned ? -value : value) + AT[0] + x : i % 3 === 1 ? value : (turned ? -value : value) + AT[2]));
      physics.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(placed), Uint32Array.from(index), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
    };
    add(model('tower').solid, -TOWER);
    add(model('tower').solid, TOWER, true);
    for (const name of ['boom', 'west', 'east'] as const) add(model(name).solid);
    for (const { positions, index } of mesh.layers.values()) {
      physics.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(positions), Uint32Array.from(index), RAPIER.TriMeshFlags.MERGE_DUPLICATE_VERTICES | RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
    }
    physics.step();
  }, 60_000);

  test.each([['west', -1], ['east', 1]] as const)('gets from the %s bank up the stair and onto the high walkway', (_, bank: Bank) => {
    const [x0, x1] = [AT[0] + bank * (TOWER + 34), AT[0] + bank * (TOWER - 14)].sort((a, b) => a - b) as [number, number];
    const { reached, stuck } = walkAll(physics, new Vector3(AT[0] + bank * (TOWER + 30), 3, AT[2]), [x0, AT[2] - 26, x1, AT[2] + 26]);
    const visits = (x: number, y: number, z: number): boolean => reached.some((at) => at.distanceTo(new Vector3(AT[0] + x, y, AT[2] + z)) < 0.9);
    // The edge of the landing, the call post, the top of the stair and both sides of the boom.
    expect(visits(bank * (STOP + 1), DECK, 2)).toBe(true);
    const [cx, cz] = CALLS[bank < 0 ? 0 : 1];
    expect(visits(cx + bank * 1.2, DECK + 0.12, cz)).toBe(true);
    expect(visits(bank * (TOWER - 10), WALK, 3)).toBe(true);
    expect(visits(bank * (TOWER - 10), WALK, -3)).toBe(true);
    if (bank < 0) expect(visits(-113, 9.76, 24)).toBe(true);
    expect(reached.filter(({ y }) => y > 2 && y < WALK - 1).length).toBeGreaterThan(200);
    // In the river one swims.
    expect(stuck.filter(({ y }) => y > -2.5).map((at) => at.toArray().map((value) => Number(value.toFixed(1))))).toEqual([]);
  }, 60_000);

  test('walks across high above the river', () => {
    const { reached } = walkAll(physics, new Vector3(AT[0] - TOWER, WALK + 0.2, AT[2] - 3), [AT[0] - 119, AT[2] - 4.2, AT[0] + 119, AT[2] + 4.2]);
    for (const x of [-100, -50, 0, 50, 100]) expect(reached.some((at) => Math.abs(at.x - AT[0] - x) < 0.5 && Math.abs(at.y - WALK) < 0.1), String(x)).toBe(true);
    expect(reached.every(({ y }) => y > WALK - 60)).toBe(true);
  }, 60_000);
});

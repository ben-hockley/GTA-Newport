import RAPIER from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test } from 'vitest';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { groundOf, isSolid } from '../../../src/world/props/scatter.ts';
import { addBuildings } from '../../../src/world/buildings/collision.ts';
import { CAR_PARK } from '../../../src/world/districts/centre/car-park.ts';
import { layersOf } from '../../../src/world/districts/centre/ground.ts';
import { footprints, overlap } from '../../../src/world/districts/centre/layout.ts';
import { alleys } from '../../../src/world/districts/centre/site.ts';
import type { Point } from '../../../src/world/districts/centre/types.ts';
import { Works } from '../../../src/world/districts/centre/works.ts';
import { contains } from '../../../tools/map/geometry.ts';
import { pick, readCameras, sampleRoute } from '../../../tools/shot/cameras.ts';
import { buildCentre, type CentreFiles } from '../../../tools/districts/centre-files.ts';

let centre: CentreFiles;
let physics: RAPIER.World;

beforeAll(async () => {
  centre = buildCentre();
  physics = await createPhysicsWorld();
  const { blocks } = centre.built.works;
  physics.createCollider(RAPIER.ColliderDesc.compound(
    blocks.map(({ hx, hy, hz }) => new RAPIER.Cuboid(hx, hy, hz)),
    blocks.map(({ x, y, z }) => ({ x, y, z })),
    blocks.map(({ turn: [x, y, z, w] }) => ({ x, y, z, w })),
  ));
  addBuildings(physics, centre.layout.placed.map(({ plot }) => plot));
  // The ground round Kingsway and Upper Dock Street, where the car park and the way over the roofs are.
  const [points, index]: [number[], number[]] = [[], []];
  const [x0, z0, size] = [-40, 50, 130];
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) points.push(x0 + i, centre.ground.heightAt(x0 + i, z0 + j), z0 + j);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const a = j * (size + 1) + i;
      index.push(a, a + size + 1, a + 1, a + 1, a + size + 1, a + size + 2);
    }
  }
  physics.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(points), Uint32Array.from(index)));
  physics.step();
}, 60_000);

test('the generated files are up to date: run `node tools/districts/centre.ts` after changing the plan', () => {
  for (const [name, text] of Object.entries(centre.files)) {
    expect(readFileSync(`data/districts/centre/${name}`, 'utf8').replaceAll('\r\n', '\n') === text, name).toBe(true);
  }
});

test.each(['chartists', 'morgan', 'clock-west', 'clock-east', 'market-place'])('%s stands clear of the streets', (id) => {
  const corners = centre.plan.reserved.find((site) => site.id === id)?.corners ?? [];
  expect(corners).toHaveLength(4);
  for (const [x, z] of corners) expect(centre.onRoad(x, z), `${String(x)}, ${String(z)}`).toBe(false);
});

test('paving that comes later in the plan lies on top', () => {
  const square = (x: number): { corners: [number, number][] } => ({ corners: [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]] });
  expect(layersOf([square(0), square(5), square(100), square(8)])).toEqual([0, 1, 0, 2]);
  // A fifth layer would stand above the pavements.
  expect(Math.max(...layersOf([...alleys(centre.plan), ...centre.plan.zones]))).toBeLessThan(4);
});

test('no hole in the ground where two pavements meet at Old Green', () => {
  const sheets = centre.plan.blocks.flatMap(({ corners }) => {
    const { triangles } = centre.ground.sheet(corners);
    return Array.from({ length: triangles.length / 9 }, (_, i): Point[] => [0, 3, 6].map((k): Point => [triangles[i * 9 + k] ?? 0, triangles[i * 9 + k + 2] ?? 0]));
  });
  for (const [x, z] of [[-1.01, 31.7], [-0.51, 31.6], [-1.01, 32.1], [-0.51, 32.1]] as const) {
    expect(centre.onRoad(x, z)).toBe(false);
    expect(sheets.some((corners) => contains(corners, [x, z])), `${String(x)}, ${String(z)}`).toBe(true);
  }
});

test('the benchmark drives along open streets', () => {
  const walls = centre.layout.placed.flatMap(({ plot }) => footprints(plot));
  for (const { position: [x, , z] } of sampleRoute(pick(readCameras('.').routes, 'route', 'streets'), 5)) {
    expect(walls.some(({ corners }) => contains(corners, [x, z])), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
  }
});

describe('buildings', () => {
  test('stand clear of streets and of each other', () => {
    expect(centre.layout.clashes).toEqual([]);
    const all = centre.layout.placed.flatMap(({ id, plot }, owner) => footprints(plot).map((footprint) => ({ ...footprint, owner, id })));
    // Where a row bends, the backs of neighbours meet at an angle, as they do in any old street.
    const most = (a: string, b: string): number => (a === b ? 3.5 : 0.2);
    const clashes = all.flatMap((a, i) => all.slice(i + 1).filter((b) => b.owner !== a.owner && overlap(a.corners, b.corners) > most(a.id, b.id)).map((b) => `${a.id} and ${b.id}`));
    expect(clashes).toEqual([]);
  });

  test('reach down to the ground on every side', () => {
    for (const { id, plot } of centre.layout.placed) {
      const [sin, cos] = [Math.sin(plot.turn), Math.cos(plot.turn)];
      for (const along of [-0.5, -0.25, 0, 0.25, 0.5]) {
        for (const back of [0, 0.25, 0.5, 0.75, 1]) {
          const [x, z] = [plot.x + cos * plot.width * along + sin * plot.depth * back, plot.z - sin * plot.width * along + cos * plot.depth * back];
          expect(plot.y - (plot.drop ?? 0), `${id} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(centre.ground.heightAt(x, z) + 0.02);
        }
      }
    }
  });

  test('have doors that can be reached', () => {
    const steps = JSON.parse(centre.files['doorsteps.json'] ?? '[]') as { x: number; z: number }[];
    for (const { id, plot, doors } of centre.layout.placed) {
      for (const { x, y, z, outX, outZ } of doors) {
        const rise = y - centre.ground.heightAt(x + outX * 0.5, z + outZ * 0.5);
        const reached = plot.style === 'civic-stone' || steps.some((step) => Math.hypot(step.x - x, step.z - z) < 0.01);
        expect(reached ? 0 : rise, `${id} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.2);
        expect(rise, `${id} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(-0.12);
      }
    }
  });
});

test('no prop of the plan stands in something, and shop doors are free', () => {
  expect(centre.misplaced).toEqual([]);
  const solid = centre.props.filter(({ prop }) => isSolid(prop));
  const blocked = centre.spots.doors.filter(({ x, z }) => solid.some((placement) => Math.hypot(placement.x - x, placement.z - z) < 3 && contains(groundOf(placement), [x, z])));
  expect(blocked).toEqual([]);
});

test('marked places are free, and there are enough of them', () => {
  const { spawns, doors, parking, cover, activities } = centre.spots;
  expect(spawns.length).toBeGreaterThanOrEqual(5);
  for (const list of [doors, parking, cover, activities]) expect(list.length).toBeGreaterThan(100);
  const walls = centre.layout.placed.flatMap(({ plot }) => footprints(plot));
  // The hotel's door is behind its columns.
  const inside = [...spawns, ...doors.filter(({ row }) => row !== 'westgate-hotel'), ...cover, ...activities].filter(({ x, z }) => walls.some(({ corners }) => contains(corners, [x, z])));
  expect(inside).toEqual([]);
  for (const { id, x, z } of spawns) {
    expect(centre.inTraffic(x, z), id).toBe(false);
    const taken = centre.props.filter((placement) => isSolid(placement.prop) && Math.hypot(placement.x - x, placement.z - z) < 1.4);
    expect(taken, id).toEqual([]);
  }
});

test('a car can drive from Kingsway to the top deck and out at the back', () => {
  const { carPark } = centre.plan;
  const f = new Works().at([carPark.x, carPark.y, carPark.z], carPark.heading);
  const { ramp, storey, decks, width, entry } = CAR_PARK;
  const [door, middle, aisle] = [(entry[0] + entry[1]) / 2, (ramp.z[0] + ramp.z[1]) / 2, 8.1];
  const route: [x: number, y: number, z: number][] = [[door, 0, 6], [door, 0, aisle], [ramp.x[0] - 3.5, 0, aisle], [ramp.x[0] - 3.5, 0, middle]];
  for (let deck = 0; deck < decks; deck++) {
    const [y, up] = [deck * storey, (deck + 1) * storey];
    route.push([ramp.x[0], y, middle], [ramp.x[1], up, middle], [ramp.x[1] + 4, up, middle], [ramp.x[1] + 4, up, aisle], [ramp.x[0] - 3.5, up, aisle], [ramp.x[0] - 3.5, up, middle]);
  }
  const hits: string[] = [];
  const drive = (path: typeof route): void => {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      if (!a || !b) continue;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      for (let s = 0; s <= length; s += 0.5) {
        const at = (k: 0 | 1 | 2): number => a[k] + ((b[k] - a[k]) * s) / length;
        const [x, y, z] = f.world(at(0), at(1) + 1.05, at(2));
        const [hx, hz] = f.heading(b[0] - a[0], b[2] - a[2]);
        const turn = Math.atan2(-hx, -hz);
        const pitch = Math.asin((b[1] - a[1]) / length);
        const rotation = { x: Math.cos(turn / 2) * Math.sin(pitch / 2), y: Math.sin(turn / 2) * Math.cos(pitch / 2), z: -Math.sin(turn / 2) * Math.sin(pitch / 2), w: Math.cos(turn / 2) * Math.cos(pitch / 2) };
        // 1.9 m wide, 4.4 m long and 1.5 m high, with 30 cm below it.
        if (physics.intersectionWithShape({ x, y, z }, rotation, new RAPIER.Cuboid(0.95, 0.72, 2.2))) hits.push(`${at(0).toFixed(1)}, ${at(1).toFixed(1)}, ${at(2).toFixed(1)}`);
      }
    }
  };
  drive(route);
  drive([[door, 0, aisle], [door, 0, width - 1]]);
  expect(hits).toEqual([]);
});

/** Walks as a person would: 80 cm wide at most, over steps of up to 35 cm, with gravity. */
function walk(from: readonly [number, number, number], to: readonly Point[]): { y: number; missed: string | undefined } {
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(from[0], from[1] + 0.95, from[2]));
  const collider = physics.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.3), body);
  const controller = physics.createCharacterController(0.02);
  controller.enableAutostep(0.35, 0.15, false);
  controller.enableSnapToGround(0.35);
  controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
  let missed: string | undefined;
  physics.step();
  for (const [x, z] of to) {
    let reached = false;
    for (let step = 0; step < 900 && !reached; step++) {
      const at = body.translation();
      const [dx, dz] = [x - at.x, z - at.z];
      const far = Math.hypot(dx, dz);
      reached = far < 0.12;
      const pace = Math.min(far, 0.06) / Math.max(far, 1e-6);
      controller.computeColliderMovement(collider, { x: dx * pace, y: -0.02, z: dz * pace });
      const move = controller.computedMovement();
      body.setNextKinematicTranslation({ x: at.x + move.x, y: at.y + move.y, z: at.z + move.z });
      physics.step();
    }
    if (!reached) {
      const at = body.translation();
      missed = `${x.toFixed(1)}, ${z.toFixed(1)}: stopped at ${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)}`;
      break;
    }
  }
  const { y } = body.translation();
  physics.removeCharacterController(controller);
  physics.removeRigidBody(body);
  return { y: y - 0.85, missed };
}

/** Up an outside staircase, flight by flight. */
function climb(id: string): { from: [number, number, number]; path: Point[] } {
  const stairs = centre.plan.stairs.find((s) => s.id === id);
  if (!stairs) throw new Error(`There are no stairs called ${id}`);
  const angle = (stairs.faces * Math.PI) / 180;
  const foot = centre.ground.heightAt(stairs.x, stairs.z);
  const f = new Works().at([stairs.x, foot, stairs.z], [Math.sin(angle), -Math.cos(angle)]);
  const flat = (x: number, z: number): Point => { const [wx, , wz] = f.world(x, 0, z); return [wx, wz]; };
  const flights = 2 * Math.max(1, Math.round((stairs.top - foot) / 5.2));
  const path: Point[] = [];
  for (let i = 0; i < flights; i += 2) path.push(flat(0.2, 0.6), flat(4.9, 0.6), flat(4.9, 1.8), flat(-0.7, 1.8), ...(i + 2 < flights ? [flat(-0.7, 0.6)] : []));
  const [x, , z] = f.world(-0.6, 0, 0.6);
  return { from: [x, centre.ground.heightAt(x, z), z], path };
}

const way = (id: string): Point[] => (centre.plan.walkways.find((w) => w.id === id)?.points ?? []).map(({ x, z }): Point => [x, z]);

test('someone can walk over the roofs, from the yard behind Kingsway to Upper Dock Street', () => {
  const { from, path } = climb('kingsway-house');
  const down = climb('dock-roofs');
  const up = walk(from, [...path, ...way('house-to-car-park')]);
  expect(up.missed).toBeUndefined();
  expect(up.y).toBeCloseTo(centre.plan.carPark.y + 4 * CAR_PARK.storey, 0);
  const deck = way('car-park-to-roofs');
  const [start = [0, 0]] = deck;
  const over = walk([start[0], 12.9, start[1]], [...deck, ...way('dock-roofs').slice(2), ...down.path.toReversed(), [down.from[0], down.from[2]]]);
  expect(over.missed).toBeUndefined();
  expect(over.y).toBeLessThan(down.from[1] + 0.3);
}, 30_000);

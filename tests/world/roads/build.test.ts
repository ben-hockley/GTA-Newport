import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { groundOf, isSolid } from '../../../src/world/props/scatter.ts';
import { dressStreets } from '../../../src/world/props/streets.ts';
import { wayHeight } from '../../../src/world/roads/layout.ts';
import type { LaneFile } from '../../../tools/roads/types.ts';
import { readFileSync } from 'node:fs';
import { contains } from '../../../tools/map/geometry.ts';
import { carriageway, layout, map, mesh, profiles, raised, surface, terrain } from './data.ts';

const { lanes } = JSON.parse(readFileSync('data/generated/nav/lanes.json', 'utf8')) as LaneFile;

describe('the mesh of every road', () => {
  test('has no flipped faces or folds', () => {
    expect(mesh.folds).toEqual([]);
  });

  test('has only finite numbers and unit normals', () => {
    for (const [layer, { positions, normals, index }] of mesh.layers) {
      expect(positions.every(Number.isFinite), layer).toBe(true);
      let longest = 0;
      for (let i = 0; i < normals.length; i += 3) longest = Math.max(longest, Math.abs(Math.hypot(normals[i] ?? 0, normals[i + 1] ?? 0, normals[i + 2] ?? 0) - 1));
      expect(longest, layer).toBeLessThan(0.001);
      expect(index.length % 3).toBe(0);
    }
  });

  test('covers every road from kerb to kerb, at the right height', () => {
    const holes: string[] = [];
    for (const way of layout.ways) {
      const reserve = way.road.centralReserve ?? 0;
      for (let along = way.start + 0.01; along < way.end; along += 1.7) {
        const { x, z, tx, tz } = way.line.at(along);
        for (const share of [-1, -0.7, -0.3, 0.02, 0.3, 0.7, 1]) {
          // Straight pieces cut the corners of a bend by a few centimetres.
          const left = (way.half - 0.06) * share;
          if (Math.abs(left) < reserve / 2 + 0.2) continue;
          const y = wayHeight(way, along, left);
          if (!carriageway.at(x + tz * left, z - tx * left).some((hit) => Math.abs(hit.y - y) < 0.05)) holes.push(`${way.road.id} at ${along.toFixed(1)}, ${left.toFixed(1)}`);
        }
      }
    }
    expect(holes).toEqual([]);
  });

  test('covers every junction out to its kerbs', { timeout: 30_000 }, () => {
    const holes: string[] = [];
    for (const junction of layout.junctions) {
      if (junction.arms.length < 2) continue;
      const outline = junction.arms.flatMap((_, i) => junction.edge(i).inner);
      const [xs, zs] = [outline.map(([x]) => x), outline.map(([, z]) => z)];
      for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.9) {
        for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.9) {
          if (!contains(outline, [x, z])) continue;
          // Within a hand's width of the edge, rounding decides.
          if (Math.min(...outline.map(([px, pz]) => Math.hypot(px - x, pz - z))) < 0.3) continue;
          const y = junction.height(x, z);
          if (!surface.at(x, z).some((hit) => Math.abs(hit.y - y) < 0.3)) holes.push(`${junction.node.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      }
    }
    expect(holes).toEqual([]);
  });

  test('stays within its share of the budget', () => {
    let triangles = 0;
    for (const { index } of mesh.layers.values()) triangles += index.length / 3;
    expect(triangles).toBeLessThan(380_000);
    // Each is one draw call.
    expect(mesh.layers.size).toBeLessThanOrEqual(11);
  });

  test('is above the ground wherever the ground carries it', () => {
    const under: string[] = [];
    for (const way of layout.ways) {
      for (let along = way.start; along < way.end; along += 4) {
        if (way.line.supportAt(along) !== 'ground') continue;
        const { x, z, tx, tz } = way.line.at(along);
        for (const left of [-way.half + 0.3, 0, way.half - 0.3]) {
          const over = terrain.heightAt(x + tz * left, z - tx * left) - wayHeight(way, along, left);
          if (over > 0) under.push(`${way.road.id} at ${along.toFixed(0)}: ${over.toFixed(2)}`);
        }
      }
    }
    expect(under).toEqual([]);
  });
});

test('no kerb, wall or island stands in a lane', () => {
  const blocked = new Map<string, number>();
  for (const lane of lanes) {
    lane.points.forEach((b, i) => {
      const a = lane.points[i - 1];
      if (!a) return;
      const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const size = Math.hypot(dx, dz);
      const steps = Math.ceil(size);
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        for (const aside of [-0.8, 0, 0.8]) {
          const [x, y, z] = [a[0] + dx * t - (dz / size) * aside, a[1] + dy * t, a[2] + dz * t + (dx / size) * aside];
          const road = carriageway.at(x, z).find((hit) => Math.abs(hit.y - y) < 0.6);
          // The map ends in the middle of a lane.
          const outside = !road && (lane.next.length === 0 || i === 1);
          if (outside) continue;
          if (!road || raised.at(x, z).some((hit) => hit.y > road.y + 0.04 && hit.y < road.y + 3)) blocked.set(lane.id, (blocked.get(lane.id) ?? 0) + 1);
        }
      }
    });
  }
  expect([...blocked]).toEqual([]);
});

test('nothing solid from the street furniture stands on a road', () => {
  const { placements, signals } = dressStreets(map, profiles, layout);
  const blocking = [...placements, ...signals].filter(
    (placement) => isSolid(placement.prop) && groundOf(placement).some(([x, z]) => {
      const ground = terrain.heightAt(x, z);
      return !raised.at(x, z).some((hit) => hit.y > ground) && carriageway.at(x, z).some((hit) => hit.layer !== 'paving-granite' && Math.abs(hit.y - ground) < 1);
    }),
  );
  expect(blocking.map(({ prop, x, z }) => `${prop} at ${x.toFixed(1)}, ${z.toFixed(1)}`)).toEqual([]);
});

describe('a car at 100 km/h', () => {
  let world: RAPIER.World;
  beforeAll(async () => {
    await RAPIER.init();
    world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    for (const layer of ['asphalt', 'asphalt-worn', 'paving-granite'] as const) {
      const { positions, index } = mesh.shape(layer);
      world.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(positions), Uint32Array.from(index), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
    }
    world.step();
  });

  test('feels no step where two pieces of road meet', () => {
    const steps: string[] = [];
    const height = (x: number, y: number, z: number): number => {
      const hit = world.castRay(new RAPIER.Ray({ x, y: y + 1, z }, { x: 0, y: -1, z: 0 }), 3, true);
      return hit ? y + 1 - hit.timeOfImpact : NaN;
    };
    for (const way of layout.ways) {
      for (const arm of way.arms) {
        if (arm.node.junction === 'end') continue;
        for (const e of [-0.75, -0.45, 0.45, 0.75]) {
          const across = e * way.half;
          // A tyre's width of road before, at and after the joint.
          const [before, at, after] = [arm.cut + 0.2, arm.cut, arm.cut - 0.2].map((s) => {
            const [x, z] = arm.at(s, across);
            return height(x, wayHeight(way, arm.along(s), arm.left(across)), z);
          });
          const kink = Math.abs((before ?? NaN) - 2 * (at ?? NaN) + (after ?? NaN));
          if (!(kink < 0.012)) steps.push(`${way.road.id} at ${arm.node.id}, ${across.toFixed(1)}: ${kink.toFixed(4)}`);
        }
      }
    }
    expect(steps).toEqual([]);
  });

  test('stays on its wheels over every fast lane', () => {
    // A quarter of a car on its spring, over the shape that physics uses.
    const dt = 1 / 240;
    const rough: string[] = [];
    for (const lane of lanes) {
      if (lane.speed < 13) continue;
      // Faster than anybody should, but on narrow lanes over hills not that fast.
      const speed = Math.min(100 / 3.6, lane.speed * 1.3);
      // Traffic turns or waits where a side road or slip road joins, so nobody is that fast there.
      const ends = lane.road === undefined ? [] : layout.way(lane.road).arms.map(({ control, node }) => control !== 'none' || node.junction === 'grade-separated');
      const [slowStart, slowEnd] = lane.id.includes('/f') ? ends : ends.toReversed();
      let gone = 0;
      let [along, segment] = [0, 1];
      let body: { y: number; v: number; tyre: number } | undefined;
      let lift = 0;
      let squash = 0;
      let jolt = 0;
      let last: number | undefined;
      while (segment < lane.points.length) {
        const [a, b] = [lane.points[segment - 1], lane.points[segment]];
        if (!a || !b) break;
        const size = Math.hypot(b[0] - a[0], b[2] - a[2]);
        if (along > size) {
          along -= size;
          segment++;
          continue;
        }
        const t = along / size;
        const [x, y, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        const road = carriageway.heightAt(x, z, y + 1);
        along += speed * dt;
        gone += speed * dt;
        if (road === undefined) continue;
        const slope = (b[1] - a[1]) / size;
        const rise: number = last === undefined ? slope * speed : (road - last) / dt;
        if (last !== undefined) jolt = Math.max(jolt, Math.abs(road - last - slope * speed * dt));
        last = road;
        body ??= { y: road, v: rise, tyre: rise };
        // A tyre rolls over anything shorter than the length of it that touches the road.
        body.tyre += (rise - body.tyre) * Math.min(1, (speed * dt) / 0.6);
        // 1.6 Hz and well damped, like a family car.
        const push = 101 * (road - body.y) + 7 * (body.tyre - body.v);
        body.v += push * dt;
        body.y += body.v * dt;
        if ((!slowStart || gone > 20) && (!slowEnd || lane.length - gone > 20)) {
          lift = Math.max(lift, -push);
          squash = Math.max(squash, push);
        }
      }
      // Past 1 g of lift the wheels leave the road. A dip only presses the car down.
      if (lift > 9.81 || squash > 12 || jolt > 0.03) rough.push(`${lane.id}: ${lift.toFixed(1)} up, ${squash.toFixed(1)} down m/s2, ${jolt.toFixed(3)} m`);
    }
    expect(rough).toEqual([]);
  });
});

import { PerspectiveCamera } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { PROP_LIST } from '../../../src/world/props/catalogue.ts';
import type { DistrictProps } from '../../../src/world/props/districts.ts';
import { checked, override } from '../../../src/world/props/districts.ts';
import { type DrawList, PropField } from '../../../src/world/props/field.ts';
import { buildMeshes, CLUSTER_INDICES, LAYERS } from '../../../src/world/props/library.ts';
import { dress, Dresser, groundOf, isSolid, type Look, Path, type Strip, WALKWAY } from '../../../src/world/props/scatter.ts';
import { Carriageways, dressStreets, signalState } from '../../../src/world/props/streets.ts';
import { distanceToLine, roadPoints } from '../../../tools/map/geometry.ts';
import { map, profiles } from './data.ts';

const dressing = dressStreets(map, profiles);
const all = [...dressing.placements, ...dressing.signals];

describe('the whole map', () => {
  test('is dressed, and the same every time', () => {
    expect(all.length).toBeGreaterThan(5000);
    expect(dressStreets(map, profiles)).toEqual(dressing);
  });

  test('nothing solid reaches into a lane', () => {
    const lanes = new Carriageways(map);
    const blocking = all.filter((placement) => isSolid(placement.prop) && groundOf(placement).some((corner) => lanes.over(corner)));
    expect(blocking).toEqual([]);
  });

  test('crossings at signal junctions are clear, apart from the signals', () => {
    const { nodes, roads } = map.roads;
    for (const node of nodes.filter(({ junction }) => junction === 'signals')) {
      const arms = roads.filter(({ from, to }) => from === node.id || to === node.id);
      const reach = Math.min(...arms.map(({ width }) => width)) / 2 + 6;
      for (const { prop, x, z } of dressing.placements) {
        if (isSolid(prop)) expect(Math.hypot(x - node.x, z - node.z), `${prop} at ${node.id}`).toBeGreaterThan(reach);
      }
    }
  });

  test('every pavement keeps a way through', () => {
    for (const road of map.roads.roads) {
      const line = roadPoints(road, map.roads);
      if (!line || road.pavement.left < 1.4) continue;
      const others = map.roads.roads.filter((other) => other !== road).map((other) => roadPoints(other, map.roads) ?? []);
      const half = road.width / 2;
      for (const placement of dressing.placements) {
        if (!isSolid(placement.prop) || distanceToLine([placement.x, placement.z], line) > half + road.pavement.left) continue;
        // Where streets meet, it may stand on the other one's pavement.
        if (others.some((other) => distanceToLine([placement.x, placement.z], other) < 14)) continue;
        const depths = groundOf(placement).map((corner) => distanceToLine(corner, line) - half);
        const free = Math.max(Math.min(...depths), road.pavement.left - Math.max(...depths));
        if (Math.min(...depths) >= 0 && Math.max(...depths) <= road.pavement.left) expect(free, `${placement.prop} on ${road.id}`).toBeGreaterThan(WALKWAY - 0.1);
      }
    }
  });

  test('signals face the traffic they stop, and never show green to crossing roads', () => {
    expect(dressing.signals.length).toBeGreaterThan(30);
    for (const { node, x, z, turn } of dressing.signals) {
      const middle = map.roads.nodes.find(({ id }) => id === node);
      // The rest are at crossings halfway along a road.
      if (!middle) continue;
      // Fronts face -z at zero turn, so this points out of the lamps: away from the junction.
      const [fx, fz] = [-Math.sin(turn), -Math.cos(turn)];
      expect(fx * (x - middle.x) + fz * (z - middle.z), node).toBeGreaterThan(0);
    }
    const phases = [0, 1, 2].map((phase) => ({ node: 'x', phase, phases: 3 }));
    const seen = new Set<number>();
    for (let t = 0; t < 200; t += 0.25) {
      const states = phases.map((signal) => signalState(signal, t));
      states.forEach((state) => seen.add(state));
      expect(states.filter((state) => state !== 0).length).toBeLessThanOrEqual(1);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });
});

test('from any street, props leave most of the district budget to everything else', () => {
  const meshes = buildMeshes(PROP_LIST);
  const field = new PropField(meshes, () => 0);
  field.add(all);
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 1500);
  // docs/decisions/001-renderer.md
  const CASCADES = 3;
  const QUALITY_HIGH = 1.4;
  const most = { draws: 0, triangles: 0 };
  const passes = new Map<string, number>();
  let clusters = 0;
  const list: DrawList = {
    add(layer, near, _slot, _first, count) {
      // Glass casts no shadow, and neither does anything far away.
      const times = near && LAYERS[layer] !== 'glass' ? 1 + CASCADES : 1;
      passes.set(`${String(layer)} ${String(near)}`, times);
      clusters += count * times;
    },
  };
  for (const road of map.roads.roads) {
    const path = new Path(roadPoints(road, map.roads) ?? []);
    for (let s = 5; s < path.length; s += 40) {
      for (const way of [1, -1]) {
        const { x, z, tx, tz } = path.at(s);
        camera.position.set(x, 1.7, z);
        camera.lookAt(x + tx * way, 1.7, z + tz * way);
        passes.clear();
        clusters = 0;
        field.collect(camera, QUALITY_HIGH, list);
        most.draws = Math.max(most.draws, [...passes.values()].reduce((sum, times) => sum + times, 0));
        most.triangles = Math.max(most.triangles, (clusters * CLUSTER_INDICES) / 3);
      }
    }
  }
  // Of 250 draw calls and 1.2 million triangles for a district.
  expect(most.draws).toBeGreaterThan(0);
  expect(most.draws).toBeLessThanOrEqual(12);
  expect(most.triangles).toBeLessThan(300_000);
});

const LOOKS: Look[] = ['pedestrian', 'shops', 'homes', 'main', 'verge', 'garden', 'yard'];

describe.each(LOOKS)('a %s strip', (look) => {
  const doors = Array.from({ length: 30 }, (_, i) => ({ at: 4 + i * 6, width: 1 }));
  const strip: Strip = { id: 'test', look, line: [[0, 0], [200, 0]], side: 1, offset: 4, width: 3, doors, gaps: [[80, 90]], wear: 0.8, bus: true };
  const placed = dress([strip]);

  test('keeps doors and gaps clear and stays on its own ground', () => {
    expect(placed.length).toBeGreaterThan(15);
    for (const placement of placed) {
      for (const [x, z] of groundOf(placement)) {
        expect(doors.some(({ at }) => Math.abs(x - at) < 0.6), `${placement.prop} at a door`).toBe(false);
        expect(x > 80 && x < 90, `${placement.prop} in the gap`).toBe(false);
        // Left of +x is -z.
        expect(-z).toBeGreaterThan(4);
        expect(-z).toBeLessThan(7);
      }
    }
  });

  test('puts nothing solid inside anything else', () => {
    const boxes = placed.filter(({ prop }) => isSolid(prop) && prop !== 'bus-shelter-glass').map((placement) => {
      const corners = groundOf(placement);
      const [xs, zs] = [corners.map(([x]) => x), corners.map(([, z]) => z)];
      return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const;
    });
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) expect(a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3]).toBe(false);
    });
  });
});

test('two things opposite each other leave the walkway open', () => {
  const dresser = new Dresser({ id: 'test', look: 'shops', line: [[0, 0], [50, 0]], side: 1, offset: 0, width: 2 });
  expect(dresser.put('bin-litter', 10, 'kerb', 'wall')).toBe(false);
  expect(dresser.put('lamp-street', 10, 'kerb', 'road')).toBe(true);
  expect(dresser.put('cabinet-green', 10, 'wall', 'road')).toBe(false);
  expect(dresser.put('cabinet-green', 14, 'wall', 'road')).toBe(true);
});

test('districts can clear and add props', () => {
  const placed = [{ prop: 'cone', x: 0, z: 0, turn: 0 }, { prop: 'bin-bag', x: 1, z: 0, turn: 0 }, { prop: 'cone', x: 50, z: 0, turn: 0 }] as const;
  const file: DistrictProps = { clear: [{ x: 0, z: 0, radius: 5, props: ['cone'] }], add: [{ prop: 'post-box', x: 3, z: 3, turn: 90 }] };
  const result = override(placed, [checked(file, 'test')]);
  expect(result.map(({ prop }) => prop)).toEqual(['bin-bag', 'cone', 'post-box']);
  // 90 degrees clockwise from north is east.
  const turn = result[2]?.turn ?? 0;
  expect(-Math.sin(turn)).toBeCloseTo(1);
  expect(() => checked({ add: [{ prop: 'dustbin' as never, x: 0, z: 0, turn: 0 }] }, 'centre')).toThrow('centre: there is no prop called dustbin');
});

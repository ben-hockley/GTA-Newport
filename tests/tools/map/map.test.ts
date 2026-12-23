import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { loadMap, mapFolder } from '../../../tools/map/load.ts';
import { renderMap } from '../../../tools/map/render.ts';
import { validateMap } from '../../../tools/map/validate.ts';
import type { MapData, Road, RoadNode, Roads } from '../../../tools/map/types.ts';

function node(id: string, x: number, z: number): RoadNode {
  return { id, x, z, junction: 'priority' };
}

function road(id: string, from: string, to: string, extra: Partial<Road> = {}): Road {
  return {
    id,
    name: id,
    class: 'primary',
    from,
    to,
    width: 10,
    lanes: { forward: 1, backward: 1 },
    oneWay: false,
    speedLimitMph: 30,
    busLane: 'none',
    pavement: { left: 2, right: 2 },
    ...extra,
  };
}

/** A made-up network, only for testing the validator: a ring, two inner bridges and five routes. */
function testRoads(): Roads {
  return {
    nodes: [
      node('nw', -900, -380),
      node('ne', 900, -380),
      node('se', 900, 800),
      node('sw', -900, 800),
      node('hub', -20, 0),
      node('hub-east', 300, 0),
      node('south', 0, 520),
      node('south-east', 400, 520),
    ],
    roads: [
      road('north', 'nw', 'ne', { crossing: 'm4-usk-bridge' }),
      road('east', 'ne', 'se'),
      road('southern', 'se', 'sw', { crossing: 'city-bridge' }),
      road('west', 'sw', 'nw'),
      road('in-1', 'nw', 'hub'),
      road('in-2', 'sw', 'hub'),
      road('in-3', 'ne', 'hub-east'),
      road('in-4', 'se', 'south-east'),
      road('in-5', 'sw', 'south'),
      road('bridge-1', 'hub', 'hub-east', { crossing: 'newport-bridge' }),
      road('bridge-2', 'south', 'south-east', { crossing: 'george-street-bridge' }),
    ],
    ring: ['north', 'east', 'southern', 'west'],
    centreRoutes: ['in-1', 'in-2', 'in-3', 'in-4', 'in-5'].map((id) => ({ name: id, roads: [id] })),
  };
}

function problemsWith(change: (roads: Roads) => void): string[] {
  const roads = testRoads();
  change(roads);
  return validateMap({ ...loadMap(), roads, rail: undefined });
}

function edit(roads: Roads, id: string, change: Partial<Road>): void {
  roads.roads = roads.roads.map((r) => (r.id === id ? { ...r, ...change } : r));
}

test('the map in data/map is valid', () => {
  expect(validateMap(loadMap())).toEqual([]);
});

test('map.svg is up to date', () => {
  const committed = readFileSync(new URL('map.svg', mapFolder), 'utf8').replaceAll('\r\n', '\n');
  expect(committed, 'Run npm run map:render').toBe(renderMap(loadMap()));
});

test('finds a gap between districts', () => {
  const map = loadMap();
  const pill = map.districts.districts.find((d) => d.id === 'pill');
  if (pill) pill.border = pill.border.filter((corner) => corner !== 'pill-w');
  expect(validateMap(map)).toContainEqual(expect.stringContaining('no neighbour along'));
});

test('finds landmarks on the wrong bank, in the river or in the wrong district', () => {
  const place = (x: number, z: number): MapData => {
    const map = loadMap();
    map.landmarks = map.landmarks.map((l) => (l.id === 'rodney-parade' ? { ...l, x, z } : l));
    return map;
  };
  expect(validateMap(place(0, 240))).toContain('rodney-parade is not on the east bank');
  expect(validateMap(place(200, 240))).toContain('rodney-parade is in the river');
  expect(validateMap(place(800, 240))).toContain(
    'rodney-parade is not inside the district riverfront',
  );
});

test('accepts a sound road network', () => {
  expect(problemsWith(() => undefined)).toEqual([]);
});

test('finds dead ends unless they are tagged', () => {
  const addStub = (roads: Roads, deadEnd?: string): void => {
    roads.nodes.push({ ...node('stub', -500, 300), ...(deadEnd ? { deadEnd } : {}) });
    roads.roads.push(road('stub-road', 'hub', 'stub'));
  };
  expect(problemsWith((roads) => { addStub(roads); })).toEqual([
    'Road node stub is a dead end without a reason',
  ]);
  expect(problemsWith((roads) => { addStub(roads, 'cul-de-sac'); })).toEqual([]);
});

test('finds nodes that a one-way road cuts off', () => {
  const problems = problemsWith((roads) => {
    roads.nodes.push({ ...node('trap', -500, 300), deadEnd: 'yard' });
    roads.roads.push(
      road('trap-road', 'hub', 'trap', { oneWay: true, lanes: { forward: 1, backward: 0 } }),
    );
  });
  expect(problems).toEqual(['No route from trap to nw']);
});

test('finds bridges that stop short, and roads that run into the river', () => {
  expect(
    problemsWith((roads) => {
      roads.nodes = roads.nodes.map((n) => (n.id === 'hub-east' ? { ...n, x: 110 } : n));
    }),
  ).toContain('bridge-1 ends in the river, short of the bank');
  expect(
    problemsWith((roads) => {
      roads.roads.push(road('ford', 'hub', 'south-east'));
    }),
  ).toContain('ford enters the river without a bridge');
});

test('finds a ring that cannot be driven', () => {
  const broken = 'The ring road is not a closed loop that can be driven';
  expect(problemsWith((roads) => { roads.ring.pop(); })).toContain(broken);
  expect(
    problemsWith((roads) => {
      edit(roads, 'east', { from: 'se', to: 'ne', oneWay: true, lanes: { forward: 2, backward: 0 } });
    }),
  ).toContain(broken);
});

test('finds a railway that misses its bridge or station', () => {
  const railProblems = (z: number): string[] =>
    validateMap({
      ...loadMap(),
      roads: undefined,
      rail: {
        lines: [
          { id: 'main', name: 'Main line', tracks: 2, points: [[-1150, z], [1350, z]], crossing: 'rail-bridge' },
        ],
        stations: [{ landmark: 'newport-station', line: 'main' }],
      },
    });
  expect(railProblems(-118)).toEqual([]);
  expect(railProblems(-250)).toEqual([
    'main misses Rail bridge',
    'The station newport-station is not on the line main',
  ]);
});

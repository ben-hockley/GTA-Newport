import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { loadMap, mapFolder } from '../../../tools/map/load.ts';
import { renderMap } from '../../../tools/map/render.ts';
import type { MapData, Road, RoadNode } from '../../../tools/map/types.ts';
import { validateMap } from '../../../tools/map/validate.ts';

/** What the validator says about the real map after breaking it. */
function problemsAfter(breakIt: (map: MapData) => void): string[] {
  const map = loadMap();
  breakIt(map);
  return validateMap(map);
}

function find<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`No ${id}`);
  return item;
}

function addRoad(map: MapData, from: string, to: string, extra: Partial<Road> = {}): void {
  const base = find(map.roads.roads, 'church-street');
  map.roads.roads.push({ ...base, id: 'new', from, to, ...extra });
}

function addNode(map: MapData, node: Partial<RoadNode>): void {
  map.roads.nodes.push({ id: 'stub', x: -1000, z: -600, junction: 'end', ...node });
}

test('the map in data/map is valid', () => {
  expect(validateMap(loadMap())).toEqual([]);
});

test('map.svg is up to date', { timeout: 30_000 }, () => {
  const committed = readFileSync(new URL('map.svg', mapFolder), 'utf8').replaceAll('\r\n', '\n');
  expect(committed, 'Run npm run map:render').toBe(renderMap(loadMap()));
});

test('finds a gap between districts', () => {
  const problems = problemsAfter(({ districts }) => {
    const pill = find(districts.districts, 'pill');
    pill.border = pill.border.filter((corner) => corner !== 'road:a48-8');
  });
  expect(problems).toContainEqual(expect.stringContaining('no neighbour along'));
});

test('finds landmarks on the wrong bank, in the river or in the wrong district', () => {
  const moveRodneyParade = (x: number): string[] =>
    problemsAfter(({ landmarks }) => {
      find(landmarks, 'rodney-parade').x = x;
    });
  expect(moveRodneyParade(0)).toContain('rodney-parade is not on the east bank');
  expect(moveRodneyParade(200)).toContain('rodney-parade is in the river');
  expect(moveRodneyParade(800)).toContain('rodney-parade is not inside the district riverfront');
});

test('finds dead ends unless they are tagged', () => {
  const addStub = (deadEnd?: string): string[] =>
    problemsAfter((map) => {
      addNode(map, deadEnd === undefined ? {} : { deadEnd });
      addRoad(map, 'malpas-n', 'stub');
    });
  expect(addStub()).toEqual(['Road node stub is a dead end without a reason']);
  expect(addStub('farm')).toEqual([]);
});

test('finds nodes that a one-way road cuts off', () => {
  const problems = problemsAfter((map) => {
    addNode(map, { deadEnd: 'farm' });
    addRoad(map, 'malpas-n', 'stub', { oneWay: true, lanes: { forward: 1, backward: 0 } });
  });
  expect(problems).toEqual(['No route from stub to m4-cardiff']);
});

test('finds bridges that stop short, and roads that run into the river', () => {
  expect(
    problemsAfter(({ roads }) => {
      find(roads.nodes, 'george-e').x = 240;
    }),
  ).toContain('george-bridge ends in the river, short of the bank');
  expect(
    problemsAfter((map) => {
      addRoad(map, 'octopus', 'lysaght');
    }),
  ).toContain('new enters the river without a bridge');
});

test('finds roads that cross each other or the railway on the level', () => {
  expect(
    problemsAfter(({ roads }) => {
      find(roads.roads, 'm4-7').level = 0;
    }),
  ).toContain('m4-7 and coldra-north cross without a junction or a bridge');
  expect(
    problemsAfter(({ roads }) => {
      delete find(roads.roads, 'heidenheim').rail;
    }),
  ).toEqual(['heidenheim crosses the railway on the level']);
});

test('finds slip roads that would cross the opposite carriageway', () => {
  expect(
    problemsAfter(({ roads }) => {
      const slip = find(roads.roads, 'slip-off-coldra-w');
      slip.to = 'coldra';
      slip.via = [[974, -358]];
    }),
  ).toContain('slip-off-coldra-w is on the wrong side of the motorway');
});

test('finds a ring that cannot be driven, and a centre route that does not join up', () => {
  const broken = 'The ring road is not a closed loop that can be driven';
  expect(problemsAfter(({ roads }) => { roads.ring.pop(); })).toContain(broken);
  expect(
    problemsAfter(({ roads }) => {
      const road = find(roads.roads, 'a48-1');
      [road.from, road.to] = [road.to, road.from];
      road.via?.reverse();
      road.oneWay = true;
      road.lanes = { forward: 2, backward: 0 };
    }),
  ).toContain(broken);
  expect(problemsAfter(({ roads }) => { roads.centreRoutes[1]?.roads.splice(1, 1); })).toEqual([
    'The route Chepstow Road and Newport Bridge does not join up',
  ]);
});

test('finds a railway that misses its bridge or station', () => {
  const problems = problemsAfter(({ rail }) => {
    const line = find(rail.lines, 'main-line');
    line.points = line.points.map(([x, z]) => [x, z < 0 ? z - 60 : z]);
  });
  expect(problems).toContain('main-line misses Rail bridge');
  expect(problems).toContain('The station newport-station is not on the line main-line');
});

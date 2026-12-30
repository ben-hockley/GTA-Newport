import { afterEach, describe, expect, test } from 'vitest';
import type { MapMarker } from '../../../src/engine/contracts.ts';
import { records } from '../../../src/engine/records.ts';
import { saves } from '../../../src/engine/saves.ts';
import { gameState } from '../../../src/engine/state.ts';
import { vehicles } from '../../../src/engine/vehicles.ts';
import { wallet } from '../../../src/engine/wallet.ts';
import { RaceBook } from '../../../src/gameplay/activities/book.ts';
import { COURSES } from '../../../src/gameplay/activities/courses.ts';
import { Circuit } from './circuit.ts';

let circuit: Circuit;
const NOTHING = { rivals: 0, goals: 0, running: undefined, guided: false, traffic: 1 };
const RACE = { rivals: 3, goals: 1, running: 'race', guided: true, traffic: 0.3 };

const rivalsOf = ({ town }: Circuit): number[] => {
  const found: number[] = [];
  town.world.each('mapMarker', ({ kind }, entity) => { if (kind === 'enemy') found.push(entity); });
  return found;
};

const markersOf = ({ town }: Circuit, kind: MapMarker['kind']): MapMarker[] => {
  const found: MapMarker[] = [];
  town.world.each('mapMarker', (marker) => { if (marker.kind === kind) found.push(marker); });
  return found;
};

describe('the races', () => {
  afterEach(() => { circuit.town.close(); });

  test('one through the traffic, from the light to the prize', async () => {
    circuit = await Circuit.open('bridges');
    const { town, car, course } = circuit;
    await circuit.enter();
    expect(circuit.traces).toEqual(RACE);
    const rivals = rivalsOf(circuit);
    // Nobody moves before the start.
    const at = { ...car.position };
    await town.run(2.5, () => false, () => { circuit.drive(); });
    expect(Math.hypot(car.position.x - at.x, car.position.z - at.z)).toBeLessThan(0.3);
    const money = wallet.balance;
    const seconds = await town.run(course.finish / 9, () => circuit.traces.running === undefined, () => { circuit.drive(); });
    expect(seconds).toBeLessThan(Infinity);
    expect(circuit.traces).toEqual(NOTHING);
    expect(wallet.balance).toBeGreaterThan(money);
    expect(records.sections().find(({ title }) => title === 'Street races')?.rows[0]?.[1]).toMatch(/^(1st|2nd|3rd), \d:\d\d\.\d$/);
    // The others drive off, and are gone soon.
    await town.run(22, () => false);
    expect(rivals.filter((entity) => vehicles.of(entity as never))).toEqual([]);
  }, 170_000);

  test('a time trial', async () => {
    circuit = await Circuit.open('hill', { model: 'hatchback', traffic: false, top: 20, nerve: 4 });
    await circuit.enter();
    expect(circuit.traces).toEqual({ ...RACE, rivals: 0, traffic: 1 });
    expect(await circuit.town.run(150, () => circuit.traces.running === undefined, () => { circuit.drive(); })).toBeLessThan(150);
    expect(records.sections().find(({ title }) => title === 'Time trials')?.rows[0]?.[1]).toMatch(/\d:\d\d\.\d$/);
  }, 120_000);

  test('the map shows the best medal of each, also from a saved game', async () => {
    circuit = await Circuit.open('bridges', { traffic: false });
    const medals = (kind: MapMarker['kind']): unknown[] => markersOf(circuit, kind).map(({ medal }) => medal);
    expect([medals('race'), medals('trial')]).toEqual([Array(4).fill('none'), Array(3).fill('none')]);
    const [races, trials] = (['race', 'trial'] as const).map((kind) => COURSES.filter(({ file }) => file.kind === kind).map(({ id }) => id));
    const saved = Object.fromEntries([...(races ?? []), ...(trials ?? [])].map((id, i) => [id, { seconds: 60, place: (i % 4) + 1 }]));
    saves.parts.get('races')?.write(saved);
    expect([medals('race'), medals('trial')]).toEqual([['gold', 'silver', 'bronze', 'none'], ['gold', 'silver', 'bronze']]);
    saves.parts.get('races')?.write(undefined);
    expect(medals('race')).toEqual(Array(4).fill('none'));
  }, 60_000);

  test.each([
    ['getting out', () => { circuit.town.leave(); }, 11],
    ['holding the button', () => { circuit.hold = 'crouch'; }, 1],
    ['a wreck', () => { circuit.car.wrecked = true; }, 0.1],
    ['dying', () => { gameState.set('dead'); }, 0.1],
    ['being arrested', () => { gameState.set('arrested'); }, 0.1],
    ['loading a game', () => { gameState.set('loading'); }, 0.1],
  ] as const)('%s ends one, and nothing is left', async (_, act, seconds) => {
    circuit = await Circuit.open('docks', { traffic: false });
    const { town } = circuit;
    await circuit.enter();
    await town.run(6, () => false, () => { circuit.drive(); });
    const rivals = rivalsOf(circuit);
    expect(rivals).toHaveLength(3);
    act();
    await town.run(seconds, () => false);
    expect(circuit.traces).toEqual(NOTHING);
    await town.run(21, () => false);
    expect(rivals.filter((entity) => vehicles.of(entity as never))).toEqual([]);
  }, 60_000);

  test('giving up on the grid lets the car go', async () => {
    circuit = await Circuit.open('docks', { traffic: false });
    const { town, car } = circuit;
    await circuit.enter();
    circuit.hold = 'crouch';
    await town.run(1, () => false);
    circuit.hold = undefined;
    const at = { ...car.position };
    await town.run(3, () => false, () => { circuit.drive(); });
    expect(Math.hypot(car.position.x - at.x, car.position.z - at.z)).toBeGreaterThan(3);
  }, 60_000);
});

test('the best results are saved', () => {
  const book = new RaceBook(['a', 'b']);
  expect(book.add('a', { seconds: 80.123, place: 3 })).toBeUndefined();
  book.add('a', { seconds: 90, place: 1 });
  expect(book.best('a')).toEqual({ seconds: 80.123, place: 1 });
  const again = new RaceBook(['a', 'b']);
  again.restore(JSON.parse(JSON.stringify(book.saved)));
  expect(again.best('a')).toEqual({ seconds: 80.12, place: 1 });
  for (const damaged of [null, [], { a: 5 }, { a: { seconds: 'x', place: 1 } }, { c: { seconds: 5, place: 1 } }]) {
    again.restore(damaged);
    expect(again.saved).toEqual({});
  }
});

import { afterEach, describe, expect, test } from 'vitest';
import spawns from '../../../data/vehicle-spawns.json' with { type: 'json' };
import '../../../src/ai/racing/racing.system.ts';
import '../../../src/gameplay/activities/taxi.system.ts';
import '../../../src/gameplay/activities/vigilante.system.ts';
import { Cars } from '../../../src/ai/crowd/cars.ts';
import { Pilot } from '../../../src/ai/police/pilot.ts';
import type { EntityId, InputAction } from '../../../src/engine/contracts.ts';
import { guidance } from '../../../src/engine/guidance.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { people } from '../../../src/engine/people.ts';
import { police } from '../../../src/engine/police.ts';
import { records } from '../../../src/engine/records.ts';
import { type SavedPart, saves } from '../../../src/engine/saves.ts';
import { gameState } from '../../../src/engine/state.ts';
import { type Vehicle, vehicles } from '../../../src/engine/vehicles.ts';
import { wallet } from '../../../src/engine/wallet.ts';
import { ride, STOPS } from '../../../src/gameplay/activities/fare.ts';
import { rewardOf } from '../../../src/gameplay/activities/hunt.ts';
import { running } from '../../../src/gameplay/activities/running.ts';
import { PoliceTown } from '../../ai/police/town.ts';

let town: PoliceTown;
let pilot: Pilot;
let holds: InputAction | undefined;
const cars = new Cars();

/** At the wheel, on the road by the station. */
async function open(model: string, traffic = false): Promise<Vehicle> {
  town = await PoliceTown.open(-120, -20, traffic);
  pilot = town.drive(-120, -20, model);
  Object.assign(town.world.input, { held: (action: InputAction) => action === holds });
  // The roads of those who flee come later.
  await town.run(0.5, () => false);
  return pilot.vehicle;
}

async function hold(): Promise<void> {
  holds = 'crouch';
  await town.run(0.8, () => false);
  holds = undefined;
}

const marked = (kind: string): EntityId[] => {
  const found: EntityId[] = [];
  town.world.each('mapMarker', (marker, entity) => { if (marker.kind === kind) found.push(entity); });
  return found;
};
const traces = (): object => ({ running: running.id, goals: marked('objective').length, suspects: marked('enemy').length, guided: guidance.goal !== undefined, outlaws: police.outlaws.size, deputy: police.isDeputy });
const NOTHING = { running: undefined, goals: 0, suspects: 0, guided: false, outlaws: 0, deputy: false };
const rows = (name: string): readonly string[] | undefined => records.sections().find(({ title }) => title === name)?.rows.map(([, value]) => value);

const part = (id: string): SavedPart => {
  const found = saves.parts.get(id);
  if (!found) throw new Error(`Nothing saves ${id}`);
  return found;
};

/** Records come back from a saved game, and are none in one that has none. */
function loads(id: string, saved: unknown, title: string): void {
  const before = rows(title);
  part(id).write(undefined);
  expect(rows(title)).toEqual(['0', '0', '£0']);
  part(id).write(JSON.parse(JSON.stringify(saved)));
  expect(rows(title)).toEqual(before);
}

/** Drives where the job sends them, and stops there. Returns the seconds it took. */
async function driveTo(ends: () => boolean, most: number): Promise<number> {
  let wait = 0;
  pilot.route.clear();
  return town.run(most, ends, () => {
    const { goal } = guidance;
    if (!goal) return;
    const { position } = pilot.vehicle;
    pilot.feel();
    town.look = Math.atan2(pilot.fx, -pilot.fz);
    const away = Math.hypot(goal.x - position.x, goal.z - position.z);
    if (away < 8) {
      pilot.stop();
      return;
    }
    if ((wait -= FIXED_STEP) <= 0 && (pilot.route.count === 0 || pilot.left < 4 || pilot.lost)) {
      wait = 1;
      town.roads.free = true;
      town.roads.plan(position, pilot.fx, pilot.fz, { x: goal.x, y: position.y, z: goal.z }, pilot.route);
      pilot.route.pace(18, 4, 4);
    }
    cars.look(town.world, position, 90);
    pilot.follow(FIXED_STEP, { cars: cars.near, walkers: [], walking: 0, blocked: () => false }, 18);
  });
}

test('the map shows where the cars of both jobs stand', async () => {
  await open('hatchback');
  for (const [kind, model] of [['taxi', 'taxi'], ['vigilante', 'police-car']] as const) {
    const markers = marked(kind).map((entity) => town.world.get(entity, 'mapMarker'));
    expect(markers).toHaveLength(1);
    const cars = spawns.placed.filter((car) => car.model === model);
    expect(cars.length).toBeGreaterThan(0);
    for (const { at: [x = 0, , z = 0] } of cars) {
      expect(Math.hypot((markers[0]?.position.x ?? NaN) - x, (markers[0]?.position.z ?? NaN) - z), kind).toBeLessThan(8);
    }
    expect(markers[0]?.description).toContain('hold Z');
  }
  town.close();
}, 60_000);

describe('the taxi', () => {
  afterEach(() => { town.close(); holds = undefined; });

  test('somebody is picked up, driven through the traffic, and pays', async () => {
    const car = await open('taxi', true);
    await hold();
    expect(traces()).toEqual({ ...NOTHING, running: 'taxi', goals: 1, guided: true });
    const [money, pickUp] = [wallet.balance, guidance.goal];
    expect(await driveTo(() => car.occupants[2] != null, 200)).toBeLessThan(200);
    expect(guidance.goal).not.toBe(pickUp);
    expect(await driveTo(() => car.occupants[2] == null, 250)).toBeLessThan(250);
    expect(wallet.balance).toBeGreaterThan(money);
    expect(rows('Taxi')).toEqual(['1', '1', `£${String(wallet.balance - money)}`]);
    // The next one calls.
    await town.run(3, () => false);
    expect(marked('objective')).toHaveLength(1);
    const saved = part('taxi').read();
    await hold();
    expect(traces()).toEqual(NOTHING);
    loads('taxi', saved, 'Taxi');
  }, 200_000);

  test('whoever is too late is not paid, and goes on', async () => {
    const car = await open('taxi');
    await hold();
    await driveTo(() => car.occupants[2] != null, 200);
    const money = wallet.balance;
    pilot.stop();
    expect(await town.run(200, () => car.occupants[2] == null)).toBeLessThan(200);
    expect(wallet.balance).toBe(money);
    expect(running.id).toBe('taxi');
  }, 120_000);

  test.each([
    ['getting out', () => { town.leave(); }, 21],
    ['holding the button', () => { holds = 'crouch'; }, 1],
    ['a wreck', () => { pilot.vehicle.wrecked = true; }, 0.1],
    ['dying', () => { gameState.set('dead'); }, 0.1],
    ['being arrested', () => { gameState.set('arrested'); }, 0.1],
    ['loading a game', () => { gameState.set('loading'); }, 0.1],
  ] as const)('%s ends it, with a passenger in the car', async (_, act, seconds) => {
    const car = await open('taxi');
    await hold();
    await driveTo(() => car.occupants[2] != null, 200);
    const passenger = car.occupants[2];
    expect(passenger).toBeDefined();
    pilot.stop();
    act();
    await town.run(seconds, () => false);
    expect(traces()).toEqual(NOTHING);
    expect(car.occupants.slice(1).filter((each) => each != null)).toEqual([]);
    // Nobody is left who would look after them here.
    expect(town.world.get(passenger as EntityId, 'transform')).toBeUndefined();
  }, 120_000);
});

describe('the vigilante', () => {
  afterEach(() => { town.close(); holds = undefined; });

  /** Next to a suspect, who cannot move. */
  const corner = (suspect: Vehicle): void => {
    const { x, y, z } = suspect.position;
    pilot.vehicle.place({ x: x + 4, y, z }, 0);
    suspect.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  };

  test('suspects flee, are caught, and nobody minds how', async () => {
    const car = await open('police-car');
    await hold();
    expect(await town.run(8, () => marked('enemy').length === 1)).toBeLessThan(8);
    // The map shows the way to them at once.
    town.step();
    expect(guidance.goal).toBeDefined();
    const [suspect] = marked('enemy').map((entity) => vehicles.of(entity));
    if (!suspect) throw new Error('There is no suspect');
    const from = { ...suspect.position };
    await town.run(8, () => false);
    expect(Math.hypot(suspect.position.x - from.x, suspect.position.z - from.z)).toBeGreaterThan(40);
    town.world.events.emit('crime', { type: 'hitAndRun', offender: town.world.player, victim: suspect.entity, position: car.position });
    town.world.events.emit('crime', { type: 'shooting', offender: town.world.player, victim: null, position: suspect.position });
    const money = wallet.balance;
    expect(await town.run(8, () => marked('enemy').length === 0, () => { corner(suspect); })).toBeLessThan(8);
    expect(wallet.balance - money).toBe(rewardOf(1));
    expect(police.level).toBe(0);
    expect(rows('Vigilante')).toEqual(['1', '1', `£${String(rewardOf(1))}`]);
    // The next level, and a wreck counts too.
    expect(await town.run(15, () => marked('enemy').length === 1)).toBeLessThan(15);
    const next = vehicles.of(marked('enemy')[0] as EntityId);
    if (next) next.wrecked = true;
    await town.run(0.1, () => false);
    expect(rows('Vigilante')?.slice(0, 2)).toEqual(['2', '2']);
    const saved = part('vigilante').read();
    await hold();
    loads('vigilante', saved, 'Vigilante');
    expect(traces()).toEqual(NOTHING);
    await town.run(21, () => false);
    expect(vehicles.of(suspect.entity)).toBeUndefined();
  }, 120_000);

  test.each([
    ['getting out', () => { town.leave(); }, 46],
    ['holding the button', () => { holds = 'crouch'; }, 1],
    ['running out of time', (): void => undefined, 141],
    ['a wreck', () => { pilot.vehicle.wrecked = true; }, 0.1],
    ['dying', () => { gameState.set('dead'); }, 0.1],
    ['being arrested', () => { gameState.set('arrested'); }, 0.1],
    ['loading a game', () => { gameState.set('loading'); }, 0.1],
  ] as const)('%s ends it, and nobody is left', async (_, act, seconds) => {
    await open('police-car');
    await hold();
    await town.run(8, () => marked('enemy').length === 1);
    const [suspect] = marked('enemy');
    expect(police.isDeputy).toBe(true);
    act();
    await town.run(seconds, () => false);
    expect(traces()).toEqual(NOTHING);
    await town.run(21, () => false);
    expect(vehicles.of(suspect as EntityId)).toBeUndefined();
  }, 120_000);
});

test('there is a ride from everywhere, and never back at once', () => {
  let i = 0;
  const random = (): number => {
    i = (i * 7 + 3) % 101;
    return i / 101;
  };
  for (const { road: [x, , z] } of STOPS) {
    const pair: ReturnType<typeof ride> = ride(x, z, random, STOPS[0]);
    expect(pair?.[0]).not.toBe(STOPS[0]);
    expect(pair?.[0]).not.toBe(pair?.[1]);
  }
  expect(people.ready).toBe(false);
});

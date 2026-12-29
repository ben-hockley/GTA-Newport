import { expect, it } from 'vitest';
import type { World } from '../../../src/engine/contracts.ts';
import { Arsenal } from '../../../src/gameplay/weapons/arsenal.ts';
import { Vitals } from '../../../src/gameplay/health/vitals.ts';
import { Climate } from '../../../src/render/weather/climate.ts';

const NONSENSE = [undefined, null, 3, 'x', [], {}, { carried: 3, weather: 'snow', health: 'x' }, { carried: [null, { weapon: 'laser' }] }];
const copy = (data: unknown): unknown => JSON.parse(JSON.stringify(data));

it('brings weapons back with their rounds', () => {
  const before = new Arsenal();
  before.give('pistol', 18);
  before.give('petrol-bomb', 2);
  before.hold('pistol');
  before.spend();
  const after = new Arsenal();
  after.give('shotgun', 3);
  after.restore(copy(before.saved));
  expect(after.saved).toEqual(before.saved);
  expect(after.held.id).toBe('pistol');
});

it('takes no more rounds than one can carry', () => {
  const arsenal = new Arsenal();
  arsenal.restore({ held: 'knife', carried: [{ weapon: 'pistol', loaded: 900, spare: -4 }] });
  expect(arsenal.saved).toEqual({ held: 'fists', carried: [{ weapon: 'fists', loaded: null, spare: null }, { weapon: 'pistol', loaded: 15, spare: 0 }] });
});

it('goes on with the weather that would have come', () => {
  const [before, after] = [new Climate(), new Climate('storm', 9)];
  for (let i = 0; i < 40; i++) before.advance(0.5);
  after.restore(copy(before.saved));
  expect(after.saved).toEqual(before.saved);
  for (let i = 0; i < 40; i++) {
    before.advance(0.5);
    after.advance(0.5);
    expect(after.weather).toBe(before.weather);
  }
});

it('brings health and vest back, and never a dead player', () => {
  const player = new Vitals({ player: 1 } as unknown as World, 1 as World['player'], 0, () => undefined);
  player.restore({ health: 80, armour: 40 });
  expect([player.health, player.armour]).toEqual([80, 40]);
  player.restore({ health: 0, armour: 900 });
  expect([player.health, player.armour]).toEqual([1, 100]);
});

it.each(NONSENSE)('survives %j', (data) => {
  const arsenal = new Arsenal();
  arsenal.restore(data);
  expect(arsenal.held.id).toBe('fists');
  const climate = new Climate();
  climate.restore(data);
  expect(climate.weather).toBe('brokenCloud');
});

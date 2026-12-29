import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Slot } from '../../../src/engine/saves.ts';
import { isTrial } from '../../../src/gameplay/save/address.ts';
import { checksum, decode, encode, MIGRATIONS, type Migrations, VERSION } from '../../../src/gameplay/save/format.ts';
import { SaveLibrary } from '../../../src/gameplay/save/library.ts';
import { readPlace } from '../../../src/gameplay/save/place.ts';
import type { Shelf, Stored } from '../../../src/gameplay/save/shelf.ts';

/** Two places for each slot, which a test can damage. */
class MemoryShelf implements Shelf {
  readonly slots = new Map<Slot, [unknown, unknown]>();
  full = false;

  read(slot: Slot): Promise<readonly [unknown, unknown]> {
    return Promise.resolve(this.slots.get(slot) ?? [undefined, undefined]);
  }

  write(slot: Slot, latest: Stored, before: Stored | undefined): Promise<void> {
    if (this.full) return Promise.reject(new Error('Full'));
    this.slots.set(slot, [latest, before ?? this.slots.get(slot)?.[1]]);
    return Promise.resolve();
  }

  remove(slot: Slot): Promise<void> {
    this.slots.delete(slot);
    return Promise.resolve();
  }

  damage(slot: Slot, latest: unknown): void {
    this.slots.set(slot, [latest, this.slots.get(slot)?.[1]]);
  }
}

let shelf: MemoryShelf;
let library: SaveLibrary;
const game = (money: number, savedAt = money): { savedAt: number; parts: Record<string, unknown> } => ({
  savedAt,
  parts: { money, player: { x: 10, y: 5, z: 20, heading: 1 }, clock: { day: 2, hours: 14.5 }, stats: { seconds: 600 } },
});
const moneyIn = async (slot: Slot): Promise<unknown> => (await library.read(slot))?.parts.money;

beforeEach(() => {
  shelf = new MemoryShelf();
  library = new SaveLibrary(shelf);
});

describe('versions', () => {
  const old = encode({ savedAt: 5, parts: { cash: 40 } }, 1);
  const steps: Migrations = {
    1: ({ cash, ...rest }) => ({ ...rest, money: cash }),
    2: ({ money, ...rest }) => ({ ...rest, money: Number(money) * 100 }),
  };

  it('brings an old save up to date, one version after the other', () => {
    expect(decode(old, 3, steps)).toEqual({ savedAt: 5, parts: { money: 4000 } });
  });

  it('does not touch a save of this version', () => {
    expect(decode(encode(game(7)))).toEqual(game(7));
  });

  it('knows a save from a newer game, and one that no step leads on from', () => {
    expect(decode(old, 0)).toBe('newer');
    expect(decode(old, 3, {})).toBe('damaged');
    expect(decode(old, 2, { 1: () => { throw new Error('Not what it was'); } })).toBe('damaged');
  });

  it('has a step from every version that ever was', () => {
    for (let version = 1; version < VERSION; version++) expect(MIGRATIONS[version]).toBeTypeOf('function');
  });

  it('still reads a save that the game made in every version', () => {
    for (let version = 1; version <= VERSION; version++) {
      const file = decode(readFileSync(new URL(`version-${String(version)}.json`, import.meta.url), 'utf8'));
      if (typeof file === 'string') expect.fail(`version ${String(version)} is ${file}`);
      expect(file.parts).toMatchObject({ money: 1250, weapons: { held: 'pistol' }, health: { health: 200 }, player: { x: 325, z: 285 } });
    }
    expect(readdirSync(new URL('.', import.meta.url)).filter((name) => name.endsWith('.json'))).toHaveLength(VERSION);
  });

  it.each(['', '{', 'null', '[]', '{"game":"chess"}', '{"game":"gta-port-city","version":"1","savedAt":1,"parts":{}}', '{"game":"gta-port-city","version":1,"savedAt":1,"parts":[]}'])('takes %j for damaged', (text) => {
    expect(decode(text)).toBe('damaged');
  });
});

describe('damage', () => {
  it('falls back to the last good save', async () => {
    await library.write(1, game(100));
    await library.write(1, game(200));
    expect(await moneyIn(1)).toBe(200);
    const text = encode(game(999));
    for (const bad of [undefined, 'rubbish', { text: text.slice(0, 40), sum: checksum(text) }, { text, sum: 1 }]) {
      shelf.damage(1, bad);
      expect(await moneyIn(1)).toBe(100);
    }
    expect((await library.list()).map(({ money }) => money)).toEqual([100]);
  });

  it('never keeps a damaged save in the place of the good one', async () => {
    await library.write(1, game(100));
    await library.write(1, game(200));
    shelf.damage(1, 'rubbish');
    await library.write(1, game(300));
    shelf.damage(1, 'rubbish');
    expect(await moneyIn(1)).toBe(100);
  });

  it('keeps what was there if there is no room, and works again later', async () => {
    await library.write(1, game(100));
    shelf.full = true;
    await expect(library.write(1, game(200))).rejects.toThrow('Full');
    shelf.full = false;
    expect(await moneyIn(1)).toBe(100);
    await library.write(1, game(300));
    expect(await moneyIn(1)).toBe(300);
  });

  it('puts saves made at the same moment in order', async () => {
    await Promise.all([library.write(1, game(1)), library.write(1, game(2)), library.write(1, game(3))]);
    expect(await moneyIn(1)).toBe(3);
    shelf.damage(1, undefined);
    expect(await moneyIn(1)).toBe(2);
  });
});

describe('the list', () => {
  it('has the latest first, with what the screens show', async () => {
    await library.write(2, game(50, 1000));
    await library.write('auto', game(70, 2000));
    expect(await library.list()).toEqual([
      { slot: 'auto', savedAt: 2000, x: 10, z: 20, money: 70, day: 2, hours: 14.5, seconds: 600 },
      { slot: 2, savedAt: 1000, x: 10, z: 20, money: 50, day: 2, hours: 14.5, seconds: 600 },
    ]);
    await library.remove('auto');
    expect((await library.list()).map(({ slot }) => slot)).toEqual([2]);
  });

  it('exports what it can import into another slot', async () => {
    await library.write(1, game(80));
    const text = (await library.exportFile(1)) ?? '';
    expect(await library.importFile(text, 3)).toBe('done');
    expect(await moneyIn(3)).toBe(80);
    expect(await library.importFile('nonsense', 1)).toBe('damaged');
    expect(await library.importFile(text.replace(`"version":${String(VERSION)}`, '"version":999'), 1)).toBe('newer');
    expect(await moneyIn(1)).toBe(80);
    expect(await library.exportFile(2)).toBeUndefined();
  });
});

it('only takes places that are on the map', () => {
  expect(readPlace({ x: 1, y: 2, z: 3, heading: 4 })).toEqual({ x: 1, y: 2, z: 3, heading: 4 });
  expect(readPlace({ x: 1, y: 2, z: 3 })?.heading).toBe(0);
  for (const bad of [undefined, null, {}, { x: 1e9, y: 0, z: 0 }, { x: '1', y: 0, z: 0 }, { x: NaN, y: 0, z: 0 }]) expect(readPlace(bad)).toBeUndefined();
});

it('tells an address that tries something out from a lasting one', () => {
  const trial = (query: string): boolean => isTrial(new URLSearchParams(query));
  expect(['', 'graphics=low', 'with=bloom&without=lamps'].map(trial)).toEqual([false, false, false]);
  expect(['wanted=2', 'graphics=low&time=21:00', 'hud-demo'].map(trial)).toEqual([true, true, true]);
});

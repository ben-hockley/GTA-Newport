import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { health } from '../../../src/engine/health.ts';
import { wallet } from '../../../src/engine/wallet.ts';
import { type Garment, wardrobe } from '../../../src/engine/wardrobe.ts';
import { armoury } from '../../../src/engine/weapons.ts';
import { closet, Fitting } from '../../../src/gameplay/places/closet.ts';
import { shopPage } from '../../../src/gameplay/places/counter.ts';
import { ARMS, CLOTHES, RAILS } from '../../../src/gameplay/places/goods.ts';
import { homePage, hoursUntil } from '../../../src/gameplay/places/home.ts';
import type { Choice, Outcome, Page } from '../../../src/gameplay/places/page.ts';
import { PLACES, type Shop } from '../../../src/gameplay/places/places.ts';
import { Arsenal } from '../../../src/gameplay/weapons/arsenal.ts';
import { weaponOf } from '../../../src/gameplay/weapons/catalogue.ts';

const body = { health: 200, maxHealth: 200, armour: 0 };
const customer = { entity: 1 as EntityId, body: () => body };
const rob = (): Outcome => ({ leave: true });
let arsenal: Arsenal;
let worn: Garment[];

const shop = (sells: Shop['sells']): Shop => PLACES.find((place): place is Shop => place.kind === 'shop' && place.sells === sells) ?? expect.fail();

const SHELVES = ['weapons', 'sportswear', 'club-shirts', 'smart-clothes'] as const satisfies readonly Shop['sells'][];
const page = (sells: Shop['sells'], fitting?: Fitting): Page => shopPage(shop(sells), customer, fitting, rob)();
const find = ({ choices }: Page, label: string): Choice => choices.find((choice) => choice.label.startsWith(label)) ?? expect.fail(`no ${label}`);

/** Pieces that take each other's place. */
const PLACE_OF: Readonly<Record<string, string>> = { 'field-jacket': 'top', hoodie: 'top', 'washed-jeans': 'bottom', boots: 'shoes', 'tyke-trainers': 'shoes', beanie: 'hat' };

beforeEach(() => {
  Object.assign(body, { health: 200, armour: 0 });
  arsenal = new Arsenal();
  armoury.provide({
    shoot: () => undefined,
    give: (weapon, rounds) => { arsenal.give(weapon, rounds); },
    take: (weapon) => { arsenal.take(weapon); },
    hold: (weapon) => { arsenal.hold(weapon); },
    carried: () => arsenal.carried(),
  });
  health.provide({
    heal: (_, points) => { body.health = Math.min(body.maxHealth, body.health + points); },
    protect: (_, armour) => { body.armour = Math.min(100, body.armour + armour); },
  });
  worn = [
    { piece: 'field-jacket', colours: [0x2c3036, 0] },
    { piece: 'washed-jeans', colours: [0x34415c, 0] },
    { piece: 'boots', colours: [0x3a2618, 0] },
  ];
  wardrobe.provide({
    get worn() { return worn; },
    wear: (garments) => {
      for (const garment of garments) worn = [...worn.filter(({ piece }) => PLACE_OF[piece] !== PLACE_OF[garment.piece]), garment];
    },
    remove: (piece) => { worn = worn.filter((garment) => garment.piece !== piece); },
  });
  closet.restore([]);
  wallet.restore(5000);
});

afterEach(() => {
  armoury.provide(undefined);
  health.provide(undefined);
  wardrobe.provide(undefined);
});

describe('at any counter', () => {
  test('nothing changes hands without enough money', () => {
    for (const sells of SHELVES) {
      wallet.restore(0);
      body.health = 10;
      for (const choice of page(sells, new Fitting()).choices) {
        const { refused } = choice.choose();
        expect(refused, choice.label).toBe(true);
      }
    }
    expect(wallet.balance).toBe(0);
    expect(body).toMatchObject({ health: 10, armour: 0 });
    expect(arsenal.carried()).toHaveLength(1);
    expect(closet.clothes).toHaveLength(3);
  });

  test('the price shown is the price paid', () => {
    for (const sells of SHELVES) {
      for (const { label } of page(sells, new Fitting()).choices) {
        body.health = 1;
        wallet.restore(5000);
        const choice = page(sells, new Fitting()).choices.find((each) => each.label === label);
        // Bought already, together with an earlier one.
        if (choice?.price === undefined) continue;
        expect(choice.choose().refused ?? false).toBe(false);
        expect(5000 - wallet.balance).toBe(choice.price);
      }
    }
  });

  test('the till can be robbed with a weapon in the pocket', () => {
    const rails = SHELVES.filter((sells) => sells !== 'weapons');
    for (const sells of rails) expect(page(sells).choices.some(({ label }) => label === 'Rob the till')).toBe(false);
    arsenal.give('knife');
    for (const sells of rails) expect(find(page(sells), 'Rob the till').choose()).toEqual({ leave: true });
  });

  test('every clothes shop has a till to rob, and no gun shop does', () => {
    for (const weapon of ['knife', 'pistol', 'rifle']) arsenal.give(weapon, 30);
    arsenal.hold('rifle');
    for (const place of PLACES) {
      if (place.kind !== 'shop') continue;
      const { choices } = shopPage(place, customer, undefined, rob)();
      expect(choices.some(({ label }) => /rob|till/i.test(label)), place.id).toBe(place.sells !== 'weapons');
    }
  });
});

describe('the gun shop', () => {
  test('says what everything is, and shows it', () => {
    const list = (): (string | undefined)[][] => page('weapons').choices.map(({ label, type, picture }) => [label.split(':')[0], type, picture]);
    const all = [
      ['Kitchen knife', 'Melee', 'knife'],
      ['Rounders bat', 'Melee', 'bat'],
      ['Petrol bomb', 'Thrown', 'petrol-bomb'],
      ['Severn 9', 'Pistol', 'pistol'],
      ['Wentwood pump', 'Pump shotgun', 'shotgun'],
      ['Ebbw SMG', 'Submachine gun', 'smg'],
      ['Skirrid rifle', 'Assault rifle', 'rifle'],
      ['Stab vest', 'Body armour', 'vest'],
    ];
    expect(list()).toEqual(all);
    // Also once they only sell the rounds for it.
    for (const { weapon } of ARMS) arsenal.give(weapon, 10);
    expect(list()).toEqual(all);
  });

  test('sells a gun once, and then rounds for it up to what one can carry', () => {
    const { name, gun } = weaponOf('pistol');
    find(page('weapons'), name).choose();
    const carried = (): number => {
      const { loaded, spare } = arsenal.carried().find(({ weapon }) => weapon === 'pistol') ?? {};
      return (loaded ?? 0) + (spare ?? 0);
    };
    expect(carried()).toBe(30);
    let bought = 0;
    while (!(find(page('weapons'), name).choose().refused ?? false) && bought < 50) bought++;
    expect(carried()).toBe((gun?.magazine ?? 0) + (gun?.carried ?? 0));
    const before = wallet.balance;
    find(page('weapons'), name).choose();
    expect(wallet.balance).toBe(before);
  });

  test('sells what is left to carry for a share of the price', () => {
    const [{ box } = {}] = ARMS.filter(({ weapon }) => weapon === 'pistol');
    arsenal.give('pistol', 15 + 140);
    const choice = find(page('weapons'), 'Severn 9: 10 rounds');
    expect(choice.price).toBe(Math.ceil(((box?.price ?? 0) * 10) / 30));
  });

  test('sells one bat, and as many petrol bombs as fit', () => {
    find(page('weapons'), 'Rounders bat').choose();
    expect(find(page('weapons'), 'Rounders bat').choose().refused).toBe(true);
    let bombs = 0;
    while (!(find(page('weapons'), 'Petrol bomb').choose().refused ?? false) && bombs < 50) bombs++;
    expect(bombs).toBe(weaponOf('petrol-bomb').thrown?.carried);
  });

  test('sells a vest only to someone whose own is worn', () => {
    find(page('weapons'), 'Stab vest').choose();
    expect(body.armour).toBe(100);
    expect(find(page('weapons'), 'Stab vest').choose().refused).toBe(true);
    body.armour = 60;
    expect(find(page('weapons'), 'Stab vest').choose().refused).toBeFalsy();
  });
});

describe('clothes', () => {
  test('hang in one shop each, and every shop has eight or more', () => {
    const rails = Object.values(RAILS);
    for (const rail of rails) expect(rail.length).toBeGreaterThanOrEqual(8);
    const items = rails.flat();
    for (const key of ['id', 'name'] as const) expect(new Set(items.map((item) => item[key])).size).toBe(items.length);
    // Every one of them is for sale.
    for (const { price } of items) expect(price).toBeGreaterThan(0);
  });

  test('a counter shows its own rail and nothing else', () => {
    for (const sells of ['sportswear', 'club-shirts', 'smart-clothes'] as const) {
      expect(page(sells, new Fitting()).choices.map(({ label }) => label)).toEqual(RAILS[sells].map(({ name }) => name));
    }
  });

  test('that an older save has are all still for sale or worn from the start', () => {
    const sold = [
      'jacket-ink', 'jacket-olive', 'jacket-tan', 'hoodie-black', 'hoodie-red', 'hoodie-grey', 'hoodie-amber', 'jeans-blue', 'jeans-black', 'jeans-pale',
      'boots-brown', 'boots-black', 'trainers-white', 'trainers-red', 'beanie-black', 'beanie-red', 'beanie-amber',
    ];
    closet.restore(sold);
    expect(closet.saved.sort()).toEqual(sold.sort());
  });

  test('what is only tried on goes back', () => {
    const before = worn;
    const fitting = new Fitting();
    find(page('smart-clothes', fitting), 'Beanie, red').look?.();
    expect(worn.map(({ piece }) => piece)).toContain('beanie');
    find(page('sportswear', fitting), 'Hoodie, black').look?.();
    expect(worn.map(({ piece }) => piece).sort()).toEqual(['boots', 'hoodie', 'washed-jeans']);
    fitting.end();
    expect(worn).toEqual(expect.arrayContaining(before));
    expect(worn).toHaveLength(3);
    expect(wallet.balance).toBe(5000);
  });

  test('are paid for once, worn at once, and hang at home', () => {
    const fitting = new Fitting();
    find(page('sportswear', fitting), 'Hoodie, grey').choose();
    fitting.end();
    expect(worn.some(({ piece }) => piece === 'hoodie')).toBe(true);
    const paid = 5000 - wallet.balance;
    const other = new Fitting();
    find(page('sportswear', other), 'Hoodie, black').choose();
    const before = wallet.balance;
    expect(find(page('sportswear', other), 'Hoodie, grey')).toMatchObject({ mark: 'Yours' });
    find(page('sportswear', other), 'Hoodie, grey').choose();
    expect(wallet.balance).toBe(before);
    expect(paid).toBe(30);
    const home = PLACES.find((place) => place.kind === 'home') ?? expect.fail();
    const start = homePage(home, () => ({}), (screen) => ({ next: screen(new Fitting()) }));
    const wardrobePage = find(start(), 'Change clothes').choose().next?.();
    expect(wardrobePage?.choices.map(({ label }) => label)).toEqual(CLOTHES.filter(({ price, name }) => price === 0 || /Hoodie, (grey|black)/.test(name)).map(({ name }) => name));
    expect(wardrobePage?.back?.().title).toBe(home.name);
  });

  test('a hat comes off again', () => {
    const fitting = new Fitting();
    find(page('smart-clothes', fitting), 'Beanie, black').choose();
    find(page('smart-clothes', fitting), 'Beanie, black').choose();
    fitting.end();
    expect(worn.some(({ piece }) => piece === 'beanie')).toBe(false);
    expect(closet.has('beanie-black')).toBe(true);
  });

  test('a saved wardrobe holds only clothes that exist, and always the first ones', () => {
    closet.restore(['hoodie-red', 'crown', 7]);
    expect(closet.saved.sort()).toEqual(['boots-brown', 'hoodie-red', 'jacket-ink', 'jeans-blue']);
    closet.restore('nonsense');
    expect(closet.clothes).toHaveLength(3);
  });
});

test('a night ends at the hour one asks for', () => {
  expect(hoursUntil(7, 23)).toBe(8);
  expect(hoursUntil(7, 1)).toBe(6);
  expect(hoursUntil(19, 7)).toBe(12);
  // Just woken up: until tomorrow.
  expect(hoursUntil(7, 7)).toBe(24);
  expect(hoursUntil(7, 6.8)).toBeCloseTo(24.2);
  vi.restoreAllMocks();
});

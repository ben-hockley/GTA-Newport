import { Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { crash } from '../../../src/dev/props/crash.ts';
import { PROP_LIST } from '../../../src/world/props/catalogue.ts';
import { OBJECT_FLOATS, type Placement, PropField } from '../../../src/world/props/field.ts';
import { buildMeshes } from '../../../src/world/props/library.ts';

const meshes = buildMeshes(PROP_LIST);

async function drive(placements: Placement[], speed: number, seconds = 2) {
  const field = new PropField(meshes, () => 0);
  const slots = field.add(placements);
  const start = [...field.objects.subarray(0, placements.length * OBJECT_FLOATS)];
  const run = await crash(field, new Vector3(0, 0, 8), speed);
  const crimes: string[] = [];
  let deaths = 0;
  run.world.events.on('crime', ({ type }) => crimes.push(type));
  run.world.events.on('death', () => deaths++);
  for (let i = 0; i < seconds * 60; i++) run.step();
  const moved = slots.map((slot, i) => {
    const at = slot * OBJECT_FLOATS;
    return Math.hypot((field.objects[at] ?? 0) - (start[i * OBJECT_FLOATS] ?? 0), (field.objects[at + 2] ?? 0) - (start[i * OBJECT_FLOATS + 2] ?? 0));
  });
  return { ...run, field, slots, moved, crimes, deaths: () => deaths };
}

test.each(['bin-litter', 'cone', 'sign-give-way', 'lamp-street', 'fence-timber', 'hedge-box', 'hedge-yew', 'gate-iron'] as const)('a fast car knocks a %s over and drives on', async (prop) => {
  const { moved, car, deaths, field, slots } = await drive([{ prop, x: 0, z: 0, turn: 0 }], 14);
  expect(deaths()).toBe(1);
  expect(moved[0]).toBeGreaterThan(0.5);
  expect(car.position.z).toBeLessThan(-6);
  // It stays on the ground, near by.
  const y = field.objects[(slots[0] ?? 0) * OBJECT_FLOATS + 1] ?? NaN;
  expect(y).toBeGreaterThan(-0.5);
  expect(y).toBeLessThan(4);
  expect(moved[0]).toBeLessThan(45);
});

test('a car drives through a line of things without jamming one against the next', async () => {
  const line = ['cone', 'bin-wheelie', 'aboard-barber', 'bin-litter', 'sign-give-way', 'lamp-street', 'barrier', 'bin-post'] as const;
  for (const gap of [2.2, 5]) {
    const { deaths, car } = await drive(line.map((prop, i) => ({ prop, x: (i % 3) * 0.5 - 0.5, z: -i * gap, turn: 0 })), 15, 5);
    expect(deaths()).toBe(line.length);
    expect(car.position.z).toBeLessThan(-gap * line.length);
  }
});

test('a slow car is stopped by a lamp post, and a fast one by a stone bench', async () => {
  const slow = await drive([{ prop: 'lamp-street', x: 0, z: 0, turn: 0 }], 4, 3);
  expect(slow.deaths()).toBe(0);
  expect(slow.car.position.z).toBeGreaterThan(1.9);
  const bench = await drive([{ prop: 'bench-stone', x: 0, z: 0, turn: 0 }], 14);
  expect(bench.moved[0]).toBe(0);
  expect(bench.car.position.z).toBeGreaterThan(1.5);
});

test('shelter glass shatters into pieces that go away, and breaking it is a crime', async () => {
  const run = await drive([{ prop: 'bus-shelter-glass', x: 0, z: 0, turn: 0 }], 10, 1);
  expect(run.field.isHidden(run.slots[0] ?? -1)).toBe(true);
  expect(run.crimes).toEqual(['propertyDamage']);
  const pieces = (): number => Array.from(run.field.props).filter((prop, slot) => slot < run.field.count && PROP_LIST[prop]?.range === 60 && !run.field.isHidden(slot) && slot > 0).length;
  expect(pieces()).toBeGreaterThan(8);
  for (let i = 0; i < 7 * 60; i++) run.step();
  expect(pieces()).toBe(0);
});

test('bullets break things through their Damageable', async () => {
  const { world, breakables, step } = await drive([{ prop: 'bin-litter', x: 20, z: 0, turn: 0 }], 0, 0.5);
  let found = 0;
  world.each('damageable', (target) => {
    found++;
    const hit = { amount: 30, type: 'bullet', source: null, point: new Vector3(20, 0.5, 0), impulse: new Vector3(3, 0, 0) } as const;
    target.applyDamage(hit);
    expect(target.health).toBeLessThan(target.maxHealth);
    while (target.health > 0) target.applyDamage(hit);
  });
  expect(found).toBe(1);
  step();
  expect(breakables.stats).toMatchObject({ loose: 1, broken: 1 });
});

test('everything is put back once the player has gone', async () => {
  const { field, breakables, slots, world } = await drive([{ prop: 'bin-litter', x: 0, z: 0, turn: 0.5 }], 14);
  const at = (slots[0] ?? 0) * OBJECT_FLOATS;
  expect(breakables.stats.broken).toBe(1);
  for (let i = 0; i < 30; i++) breakables.fixedUpdate(1 / 60, new Vector3(0, 0, 900));
  expect(breakables.stats).toEqual({ solid: 0, loose: 0, broken: 0 });
  expect(field.objects[at]).toBe(0);
  expect(field.objects[at + 2]).toBe(0);
  expect(field.objects[at + 5]).toBeCloseTo(Math.sin(0.25));
  let left = 0;
  world.each('damageable', () => left++);
  expect(left).toBe(0);
});

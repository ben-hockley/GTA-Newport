import { expect, it } from 'vitest';
import { CLIP_NAMES } from '../../../src/characters/animation/names.ts';
import { SOUND_NAMES } from '../../../src/engine/sounds.ts';
import { Arsenal } from '../../../src/gameplay/weapons/arsenal.ts';
import { damageAt, WEAPONS, weaponOf } from '../../../src/gameplay/weapons/catalogue.ts';
import { sectorOf } from '../../../src/gameplay/weapons/screen/wheel.ts';
import { pixels } from '../../../src/gameplay/weapons/screen/crosshair.ts';

it('begins with fists, which nobody can take away', () => {
  const arsenal = new Arsenal();
  expect(arsenal.held.id).toBe('fists');
  arsenal.take();
  expect(arsenal.carried()).toEqual([{ weapon: 'fists', loaded: null, spare: null }]);
});

it('fills a new gun first, and never carries more than its most', () => {
  const arsenal = new Arsenal();
  arsenal.give('pistol', 20);
  expect(arsenal.carried()[1]).toEqual({ weapon: 'pistol', loaded: 15, spare: 5 });
  arsenal.give('pistol', 1000);
  expect(arsenal.carried()[1]).toEqual({ weapon: 'pistol', loaded: 15, spare: 150 });
});

it('puts only the missing rounds into a magazine', () => {
  const arsenal = new Arsenal();
  arsenal.give('pistol', 18);
  arsenal.hold('pistol');
  expect(arsenal.canReload).toBe(false);
  for (let i = 0; i < 5; i++) arsenal.spend();
  arsenal.reload();
  expect([arsenal.loaded, arsenal.spare]).toEqual([13, 0]);
  expect(arsenal.canReload).toBe(false);
});

it('goes back to fists when the last bottle has been thrown', () => {
  const arsenal = new Arsenal();
  arsenal.give('petrol-bomb', 1);
  arsenal.hold('petrol-bomb');
  expect(arsenal.spend()).toBe(true);
  expect(arsenal.held.id).toBe('fists');
  expect(arsenal.hold('petrol-bomb')).toBe(false);
});

it('has eight weapons, no two of which feel or sound the same', () => {
  expect(WEAPONS).toHaveLength(8);
  const guns = WEAPONS.flatMap(({ gun }) => (gun ? [gun] : []));
  expect(guns).toHaveLength(4);
  for (const { sound, reload } of guns) {
    expect(SOUND_NAMES).toContain(sound);
    expect(CLIP_NAMES).toContain(reload.clip);
  }
  type Gun = (typeof guns)[number];
  const traits: ((gun: Gun) => unknown)[] = [({ sound }) => sound, ({ kick }) => kick.up, ({ perMinute }) => perMinute, ({ magazine }) => magazine];
  for (const trait of traits) expect(new Set(guns.map(trait)).size).toBe(4);
  for (const { melee } of WEAPONS) for (const { clip } of melee?.blows ?? []) expect(CLIP_NAMES).toContain(clip);
});

it('loses force with distance, as far as each gun reaches', () => {
  const { gun } = weaponOf('shotgun');
  if (!gun) throw new Error('no gun');
  expect(damageAt(gun, 2)).toBe(1);
  expect(damageAt(gun, (gun.full + gun.none) / 2)).toBeCloseTo((1 + gun.least) / 2);
  expect(damageAt(gun, 500)).toBeCloseTo(gun.least);
});

it('points at the weapon that the mouse moves towards', () => {
  expect(sectorOf(0, 1, 8)).toBe(0);
  expect(sectorOf(1, 0, 8)).toBe(2);
  expect(sectorOf(0, -1, 8)).toBe(4);
  expect(sectorOf(-1, 0, 8)).toBe(6);
  expect(sectorOf(-0.1, 1, 8)).toBe(0);
});

it('draws the crosshair as wide as the shots stray', () => {
  // Half of the view is 30 degrees, and so half of the picture.
  expect(pixels(Math.PI / 6, 60, 1080)).toBeCloseTo(540);
  expect(pixels(0, 60, 1080)).toBe(0);
});

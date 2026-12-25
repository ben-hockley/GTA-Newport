import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import { FLOODLIGHTS, spectators } from '../../../src/world/landmarks/riverfront/ground.ts';
import { attendance, floodlit, isMatchDay } from '../../../src/world/landmarks/riverfront/match.ts';
import { lie, MOORINGS } from '../../../src/world/landmarks/riverfront/moorings.ts';
import { HIGH_WATER, LOW_WATER } from '../../../src/world/terrain/format.ts';
import type { DistrictFiles } from '../../../tools/districts/files.ts';
import { terrain } from '../roads/data.ts';
import { type Area, buildSite, inWorld, placeOf, readLandmark, trianglesOf, walkAll } from './site.ts';

describe('match nights at Rodney Parade', () => {
  test('fill the ground before kick-off and empty it afterwards', () => {
    expect(attendance(0, 17)).toBe(0);
    expect(attendance(0, 19)).toBeGreaterThan(0.3);
    expect(attendance(0, 19)).toBeLessThan(1);
    expect(attendance(0, 20)).toBe(1);
    expect(attendance(0, 21.5)).toBeCloseTo(0.5);
    expect(attendance(0, 23)).toBe(0);
  });

  test('are on some evenings and not on others', () => {
    const days = Array.from({ length: 12 }, (_, day) => day);
    expect(days.filter(isMatchDay)).toHaveLength(4);
    for (const day of days) {
      expect(attendance(day, 20) > 0).toBe(isMatchDay(day));
      expect(floodlit(day, 20)).toBe(isMatchDay(day));
      expect(floodlit(day, 12)).toBe(false);
    }
  });

  test('never leave people in the dark', () => {
    for (let hours = 0; hours < 24; hours += 0.05) if (attendance(0, hours) > 0) expect(floodlit(0, hours), String(hours)).toBe(true);
  });

  const python = (file: string, name: string): number[] => {
    const [, text] = new RegExp(`^${name} = (.+)$`, 'm').exec(readFileSync(`tools/blender/landmarks/riverfront/${file}.py`, 'utf8')) ?? expect.fail(`${file}.py has no ${name}`);
    return (text?.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  };

  test('seat everyone in a row of the models', () => {
    const people = spectators(1877);
    expect(people.length).toBeGreaterThan(2500);
    expect(spectators(1877)).toEqual(people);
    const [front = 0, rows = 0, deep = 0, rise = 0] = python('stand_east', 'FRONT, ROWS, DEEP, RISE');
    const [base = 0] = python('stand_east', 'BASE');
    for (const { x, y } of people.filter((person) => person.x > 37 && !person.standing)) {
      const row = (x - front) / deep - 0.5;
      expect(row).toBeCloseTo(Math.round(row), 6);
      expect(row).toBeLessThan(rows);
      expect(y).toBeCloseTo(base + rise * (Math.round(row) + 1), 6);
    }
    const [seatX = 0, seatY = 0, seatRows = 0, seatDeep = 0, seatRise = 0] = python('stand_west', 'SEAT_X, SEAT_Y, SEAT_ROWS, SEAT_DEEP, SEAT_RISE');
    for (const { x, y } of people.filter((person) => person.x < -37 && !person.standing)) {
      const row = (seatX - 0.2 - x) / seatDeep - 0.5;
      expect(row).toBeCloseTo(Math.round(row), 6);
      expect(row).toBeLessThan(seatRows);
      expect(y).toBeCloseTo(seatY + seatRise * (Math.round(row) + 1), 6);
    }
  });

  test('shine from the lamp heads on the stands', async () => {
    const heads: Vector3[] = [];
    for (const model of ['stand-east', 'stand-west']) {
      const { levels: [nearest] } = await readLandmark(`riverfront/${model}`);
      if (!nearest) throw new Error(`${model} is empty`);
      const { points } = trianglesOf(nearest, (slot) => slot === 'painted-metal #cfd4d6');
      for (let i = 0; i < points.length; i += 3) heads.push(new Vector3(points[i], points[i + 1], points[i + 2]));
    }
    for (const { x, y, z, out } of FLOODLIGHTS) {
      const own = heads.filter((head) => Math.hypot(head.x - x, head.z - z) < 3);
      expect(own.length).toBeGreaterThan(0);
      const [low, high] = [Math.min(...own.map((head) => head.y)), Math.max(...own.map((head) => head.y))];
      expect((low + high) / 2).toBeCloseTo(y, 1);
      expect(own[0]?.x).toBeCloseTo(x, 1);
      expect(Math.sign(-x)).toBe(out);
    }
  });
});

describe('the moorings', () => {
  test('float at high water and rest on the mud at low water', () => {
    for (const { x, z } of MOORINGS) {
      const mud = terrain.heightAt(x, z);
      expect(lie(HIGH_WATER, mud), `${String(x)}, ${String(z)}`).toEqual({ y: HIGH_WATER, afloat: true });
      expect(lie(LOW_WATER, mud).y).toBeGreaterThan(mud);
    }
    expect(MOORINGS.some(({ x, z }) => !lie(LOW_WATER, terrain.heightAt(x, z)).afloat)).toBe(true);
  });
});

describe('someone on foot', () => {
  let physics: PhysicsWorld;
  let district: DistrictFiles;
  beforeAll(async () => { ({ physics, district } = await buildSite('riverfront')); }, 120_000);

  const near = (reached: readonly Vector3[], x: number, z: number): boolean => reached.some((at) => Math.hypot(at.x - x, at.z - z) < 1.2 && at.y > -2.2);

  /** Each stretch begins where the one before it ends. */
  test.each<[string, [number, number, number], Area, [number, number][]]>([
    ['the west bank, from Newport Bridge to the theatre', [46, 2, 24], [40, 22, 100, 190], [[57, 70], [95, 180]]],
    ['the west bank, past the theatre', [95, 1, 180], [92, 178, 150, 345], [[114, 230], [146, 340]]],
    ['the west bank, past the university to George Street Bridge', [146, 1, 340], [140, 338, 165, 500], [[155, 420], [158, 496]]],
    ['the east bank, along the wharf', [190, 2, 28], [184, 24, 252, 192], [[214, 100], [246, 188]]],
    ['the east bank, over the grass', [246, 1, 188], [244, 186, 312, 350], [[270, 250], [299, 342]]],
    ['the east bank, to George Street Bridge', [299, 1, 342], [288, 340, 330, 512], [[299, 420], [316, 504]]],
  ])('walks along %s', (_, start, area, goals) => {
    const { reached } = walkAll(physics, new Vector3(...start), area);
    for (const [x, z] of goals) expect(near(reached, x, z), `${String(x)}, ${String(z)}`).toBe(true);
  }, 120_000);

  test('crosses the footbridge and comes back', () => {
    const { reached, stuck } = walkAll(physics, new Vector3(146, 1, 353), [144, 300, 300, 362]);
    expect(near(reached, 294, 310)).toBe(true);
    const deck = inWorld(placeOf(district, 'riverfront/footbridge'), 73, 3, 0);
    expect(reached.some((at) => at.distanceTo(deck) < 1.5)).toBe(true);
    // From a ledge at the foot of a mast one has to jump.
    expect(stuck.filter(({ y }) => y > -1.2).length).toBeLessThan(3);
  }, 120_000);

  /** Whether a walk gets to a place in the metres of the pitch. */
  const visits = (reached: readonly Vector3[], x: number, y: number, z: number): boolean => {
    const at = inWorld(placeOf(district, 'riverfront/pitch'), x, y, z);
    return reached.some((place) => place.distanceTo(at) < 1.6);
  };

  test('comes through the gates on to the pitch and the terraces, and out again', () => {
    const { reached, stuck } = walkAll(physics, new Vector3(327, 1, 216), [324, 206, 402, 262]);
    expect(visits(reached, 0, 0, -40)).toBe(true);
    expect(visits(reached, 0, 1, -65)).toBe(true);
    expect(visits(reached, -39, 0.7, -40)).toBe(true);
    expect(stuck).toEqual([]);
  }, 120_000);

  test('climbs from the pitch into the east stand and comes down again', () => {
    const start = inWorld(placeOf(district, 'riverfront/pitch'), 30, 1.5, 56);
    const { reached, stuck } = walkAll(physics, start, [420, 320, 452, 362]);
    expect(visits(reached, 42.6, 3.8, 46)).toBe(true);
    expect(stuck).toEqual([]);
  }, 120_000);
});

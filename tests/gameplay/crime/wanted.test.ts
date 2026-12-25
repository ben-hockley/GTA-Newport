import { describe, expect, test } from 'vitest';
import type { WantedLevel } from '../../../src/engine/events.ts';
import { Incidents } from '../../../src/gameplay/crime/incidents.ts';
import { FINES, HIDE, levelOf, LEVELS, OFFENCES } from '../../../src/gameplay/crime/rules.ts';
import { Wanted } from '../../../src/gameplay/crime/wanted.ts';

const HERE = { x: 0, y: 0, z: 0 };
const FAR = { x: 1000, y: 0, z: 0 };
const STARS = [1, 2, 3, 4, 5, 6] as const;

function pass(wanted: Wanted, seconds: number, at = HERE, disguised = false): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) wanted.step(1 / 60, at, disguised);
}

describe('the rules', () => {
  test('each star asks for more, and makes it harder to get away', () => {
    for (const level of STARS) {
      for (const key of ['points', 'radius', 'escape'] as const) expect(LEVELS[level][key]).toBeGreaterThan(LEVELS[level - 1]?.[key] ?? Infinity);
      expect(FINES[level]).toBeGreaterThan(FINES[level - 1] ?? Infinity);
      expect(levelOf(LEVELS[level].points)).toBe(level);
      expect(levelOf(LEVELS[level].points - 1)).toBe(level - 1);
    }
  });

  test('a search area is always smaller than the city', () => {
    expect(2 * LEVELS[6].radius).toBeLessThan(2350);
  });
});

describe('escalation', () => {
  test('one of each offence', () => {
    const stars = Object.fromEntries(Object.keys(OFFENCES).map((offence) => {
      const wanted = new Wanted();
      wanted.add(offence as keyof typeof OFFENCES, false, HERE);
      return [offence, wanted.level];
    }));
    expect(stars).toEqual({ trespass: 1, propertyDamage: 0, vehicleTheft: 1, assault: 1, hitAndRun: 1, robbery: 2, shooting: 1, murder: 2, explosion: 2 });
  });

  test('murder leads through all six stars', () => {
    const wanted = new Wanted();
    const reached = new Set<WantedLevel>();
    for (let i = 0; i < 10; i++) {
      wanted.add('murder', false, HERE);
      reached.add(wanted.level);
    }
    expect([...reached]).toEqual([2, 3, 4, 5, 6]);
  });

  test('small offences stop at their own most, and take nothing away', () => {
    for (const [offence, { most }] of Object.entries(OFFENCES)) {
      const wanted = new Wanted();
      for (let i = 0; i < 200; i++) wanted.add(offence as keyof typeof OFFENCES, false, HERE);
      expect(wanted.level, offence).toBe(most);
    }
    const wanted = new Wanted();
    wanted.raise(5, HERE);
    wanted.add('trespass', false, HERE);
    expect(wanted.level).toBe(5);
    expect(wanted.points).toBe(LEVELS[5].points);
  });

  test('an officer counts for more', () => {
    for (const [offence, stars] of [['assault', 2], ['hitAndRun', 2], ['murder', 3]] as const) {
      const wanted = new Wanted();
      wanted.add(offence, true, HERE);
      expect(wanted.level).toBe(stars);
    }
  });

  test('broken bins are forgotten after a while', () => {
    const wanted = new Wanted();
    for (let i = 0; i < 2; i++) wanted.add('propertyDamage', false, HERE);
    pass(wanted, 90);
    wanted.add('propertyDamage', false, HERE);
    expect(wanted.level).toBe(0);
  });
});

describe('getting away', () => {
  test.each(STARS)('%i stars: outside the area, unseen, for long enough', (level) => {
    const wanted = new Wanted();
    wanted.raise(level, HERE);
    wanted.spot(HERE);
    const outside = { x: LEVELS[level].radius + 1, y: 0, z: 0 };
    // They still know where the player is just after a look.
    pass(wanted, LEVELS[level].escape + 0.5, outside);
    expect(wanted.level).toBe(level);
    expect(wanted.escaping).toBe(true);
    pass(wanted, 0.5, outside);
    expect(wanted.level).toBe(0);
    expect(wanted.area).toBeUndefined();
  });

  test('being seen again moves the area and starts it all over', () => {
    const wanted = new Wanted();
    wanted.raise(1, HERE);
    pass(wanted, LEVELS[1].escape - 1, FAR);
    wanted.spot(FAR);
    expect(wanted.seen).toBe(true);
    expect(wanted.escaping).toBe(false);
    expect(wanted.area?.centre.x).toBe(FAR.x);
    pass(wanted, 20, FAR);
    expect(wanted.level).toBe(1);
  });

  test('going back inside starts the time again', () => {
    const wanted = new Wanted();
    wanted.raise(1, HERE);
    pass(wanted, 7, FAR);
    pass(wanted, 0.1, HERE);
    pass(wanted, 7, FAR);
    expect(wanted.level).toBe(1);
  });

  test('takes half as long in a vehicle that nobody looks for', () => {
    const wanted = new Wanted();
    wanted.raise(4, HERE);
    pass(wanted, LEVELS[4].escape / 2 + 0.1, FAR, true);
    expect(wanted.level).toBe(0);
  });

  test('hiding inside the area costs the police a star at a time', () => {
    const wanted = new Wanted();
    wanted.raise(3, HERE);
    pass(wanted, HIDE + 0.1);
    expect(wanted.level).toBe(2);
    expect(wanted.area?.radius).toBe(LEVELS[2].radius);
    pass(wanted, 2 * HIDE);
    expect(wanted.level).toBe(0);
  });

  test('a late call does not draw the police back from where they have seen the player since', () => {
    const wanted = new Wanted();
    wanted.raise(1, HERE);
    wanted.spot(FAR);
    pass(wanted, 5, FAR);
    wanted.add('murder', false, HERE, 20);
    expect(wanted.level).toBeGreaterThan(1);
    expect(wanted.area?.centre.x).toBe(FAR.x);
    wanted.add('murder', false, HERE, 2);
    expect(wanted.area?.centre.x).toBe(0);
  });
});

describe('what the player has done', () => {
  const victim = 7 as never;

  test('more of the same is one offence', () => {
    const incidents = new Incidents();
    const first = incidents.record('assault', victim, HERE, 0);
    expect(incidents.record('assault', victim, FAR, 10)).toBe(first);
    expect(incidents.record('assault', 8 as never, HERE, 10)).not.toBe(first);
    expect(incidents.record('murder', victim, HERE, 10)).not.toBe(first);
    expect(incidents.record('assault', victim, HERE, 25)).not.toBe(first);
  });

  test('two callers about one crime tell of it once, and two crimes need two calls', () => {
    const incidents = new Incidents();
    const first = incidents.record('shooting', null, HERE, 0);
    const second = incidents.record('shooting', null, HERE, 9);
    for (const each of [first, second]) {
      const told = incidents.told('shooting', { x: 6, y: 0, z: 0 }, 20);
      expect(told).toBe(each);
      if (told) told.known = true;
    }
    expect(incidents.told('shooting', HERE, 21)).toBeUndefined();
  });

  test('late callers change nothing once it has been paid for', () => {
    const incidents = new Incidents();
    incidents.record('murder', victim, HERE, 0);
    incidents.settle();
    expect(incidents.told('murder', HERE, 10)).toBeUndefined();
  });
});

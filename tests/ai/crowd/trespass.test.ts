import { afterEach, describe, expect, test, vi } from 'vitest';
import { Guards, PREMISES, within } from '../../../src/ai/crowd/guards.ts';
import type { Pedestrian } from '../../../src/ai/crowd/pedestrian.ts';
import { type Answer, GRACE, Trespass } from '../../../src/ai/crowd/trespass.ts';
import { barks } from '../../../src/engine/barks.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { police, type PoliceSource } from '../../../src/engine/police.ts';
import { gameState } from '../../../src/engine/state.ts';
import { apart, openStreet, type Street } from './street.ts';

const [docks] = PREMISES;
if (!docks) throw new Error('the docks have no premises');

describe('what the guards do about a trespasser', () => {
  /** Every answer in so many seconds, with the time of each. */
  const watch = (trespass: Trespass, seconds: number, inside: boolean, seen: boolean): [number, Answer][] => {
    const answers: [number, Answer][] = [];
    for (let i = 0; i < seconds * 4; i++) {
      const answer = trespass.step(0.25, inside, seen);
      if (answer) answers.push([Math.round(i / 4), answer]);
    }
    return answers;
  };

  test('they warn, insist and then call the police, once', () => {
    expect(watch(new Trespass(), GRACE + 30, true, true)).toEqual([[0, 'warn'], [12, 'insist'], [GRACE, 'report']]);
  });

  test('nobody who leaves in time is reported', () => {
    const trespass = new Trespass();
    watch(trespass, GRACE - 5, true, true);
    expect(watch(trespass, 60, false, false)).toEqual([]);
    expect(trespass.active).toBe(false);
  });

  test('nobody who was never seen is warned, and hiding after a warning does not stop the clock', () => {
    const trespass = new Trespass();
    expect(watch(trespass, 120, true, false)).toEqual([]);
    watch(trespass, 1, true, true);
    expect(watch(trespass, GRACE, true, false)).toEqual([]);
    expect(watch(trespass, 1, true, true)).toEqual([[0, 'report']]);
  });

  test('stepping out for a moment does not earn a second warning', () => {
    const trespass = new Trespass();
    watch(trespass, GRACE - 1, true, true);
    watch(trespass, 5, false, false);
    expect(watch(trespass, 2, true, true)).toEqual([[1, 'report']]);
  });
});

test('the docks are private inside the fence, and the A48 and the Transporter Bridge are not', () => {
  for (const [x, z] of [[-165, 1303], [-190, 1424], [-104, 1236], [0, 1300], [-30, 1400]] as const) expect(within(docks.outline, x, z)).toBe(true);
  for (const [x, z] of [[-187, 1116], [-59, 1098], [-280, 1120], [60, 1230], [158, 1230], [-60, 1060]] as const) expect(within(docks.outline, x, z)).toBe(false);
});

describe('in the docks', () => {
  let street: Street;
  const reports: string[] = [];
  afterEach(() => {
    street.dispose();
    police.provide(undefined);
    reports.length = 0;
    vi.restoreAllMocks();
    barks.provide(undefined);
  });

  async function patrol(x: number, z: number): Promise<{ guards: Guards; all: Pedestrian[]; said: string[] }> {
    street = await openStreet(x, z);
    vi.spyOn(gameState, 'current', 'get').mockReturnValue('playing');
    police.provide({ report: (offence) => { reports.push(offence); } } as Partial<PoliceSource> as PoliceSource);
    const guards = new Guards(street.world, street.town);
    const said: string[] = [];
    barks.provide({ say: (_who, about) => { said.push(about); return true; } });
    for (let place = guards.vacancy({ x, y: 0, z }, 150, () => true); place; place = guards.vacancy({ x, y: 0, z }, 150, () => true)) {
      const each = street.add('security');
      each.beat = place.beat;
      expect(each.start(place.joint, place.to)).toBe(true);
      place.fill(each);
    }
    return { guards, all: street.people, said };
  }

  test('a guard walks up and down each beat, and stays on it', async () => {
    const { all } = await patrol(-165, 1303);
    expect(all.length).toBeGreaterThan(0);
    const beat = all.find(({ position }) => position.z > 1220 && position.z < 1320);
    if (!beat) throw new Error('nobody on the north quay');
    const seen = { west: Infinity, east: -Infinity };
    street.run(300, () => {
      seen.west = Math.min(seen.west, beat.position.x);
      seen.east = Math.max(seen.east, beat.position.x);
    });
    expect(street.people).toContain(beat);
    expect(seen.west).toBeLessThan(-215);
    expect(seen.east).toBeGreaterThan(-112);
  });

  test('a guard who sees the player warns them, comes closer and then reports them once', async () => {
    // The crowd gathers round the player, so the middle has to be close.
    const { guards, all, said } = await patrol(-110, 1262);
    const guard = all.find(({ position }) => position.z > 1220 && position.z < 1320);
    if (!guard) throw new Error('nobody on the north quay');
    street.run(1);
    const { town } = street;
    // In front of them, at the far end of what they make out.
    const place = (metres: number): void => { town.player.set(guard.position.x - Math.sin(guard.heading) * metres, guard.position.y, guard.position.z - Math.cos(guard.heading) * metres); };
    (street.world as { player: EntityId }).player = 5000 as EntityId;
    place(12);
    const started = apart(guard.position, town.player);
    street.run(GRACE - 2, () => { guards.step(1 / 30, all); });
    expect(guard.mode).toBe('challenge');
    expect(apart(guard.position, town.player)).toBeLessThan(started - 5);
    expect(reports).toEqual([]);
    expect(said.filter((about) => about !== 'chat')).toEqual(['warn', 'insist']);
    street.run(6, () => { guards.step(1 / 30, all); });
    expect(reports).toEqual(['trespass']);
    // Off the premises they are left alone, and the guard goes back to work.
    town.player.set(-187, 0, 1100);
    street.run(10, () => { guards.step(1 / 30, all); });
    expect(guard.mode).toBe('walk');
    expect(reports).toHaveLength(1);
  });

  test('someone else takes over from a guard who was hurt, but not at once', async () => {
    const { guards, all } = await patrol(-165, 1303);
    const [guard] = all;
    if (!guard) throw new Error('nobody');
    guard.die();
    guards.gone(guard);
    const middle = { x: -165, y: 0, z: 1303 };
    expect(guards.vacancy(middle, 150, () => true)).toBeUndefined();
    for (let i = 0; i < 200; i++) guards.step(1, []);
    expect(guards.vacancy(middle, 150, () => true)).toBeDefined();
  });
});

import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Medal } from '../../../src/engine/contracts.ts';
import { pace } from '../../../src/engine/pace.ts';
import { records } from '../../../src/engine/records.ts';
import { saves } from '../../../src/engine/saves.ts';
import type { Vehicle } from '../../../src/engine/vehicles.ts';
import { wallet } from '../../../src/engine/wallet.ts';
import { JumpBook } from '../../../src/gameplay/activities/book.ts';
import { Flight, forwardOf, HALF_WIDTH, HEIGHT, type Jumper, JUMPS, onRamp } from '../../../src/gameplay/activities/jumps.ts';
import { FIRST } from '../../../src/gameplay/activities/jumps.system.ts';
import { notices } from '../../../src/gameplay/activities/notices.ts';
import { Track } from './scene.ts';

const jump = JUMPS.find(({ id }) => id === 'lock') ?? expect.fail('There is no jump over the lock');
const ahead = forwardOf(jump);

test('there are fifteen, and the map can tell them apart', () => {
  expect(JUMPS).toHaveLength(15);
  expect(new Set(JUMPS.map(({ id }) => id)).size).toBe(15);
  expect(new Set(JUMPS.map(({ name }) => name)).size).toBe(15);
});

test('a ramp is as wide as it is on both sides, and ends at the edge', () => {
  const at = { x: 0, y: 0, z: 0 };
  expect(onRamp(jump, 10, 0, HEIGHT, at)).toMatchObject({ x: jump.x, z: jump.z });
  onRamp(jump, 10, HALF_WIDTH, 0, at);
  expect(Math.hypot(at.x - jump.x, at.z - jump.z)).toBeCloseTo(HALF_WIDTH);
});

describe('what counts as a jump', () => {
  const wheels = (grounded: boolean): Jumper['wheels'] => [grounded, grounded, grounded, grounded].map((each) => ({ grounded: each }));
  const level = { x: 0, y: 0, z: 0, w: 1 };
  const at = (metres: number, grounded: boolean, change: Partial<Jumper> = {}): Jumper => ({
    position: { x: jump.x + ahead.x * metres, y: jump.lip + HEIGHT, z: jump.z + ahead.z * metres },
    rotation: level,
    velocity: { x: ahead.x * 20, y: 0, z: ahead.z * 20 },
    wheels: wheels(grounded),
    ...change,
  });
  const land = (flight: Flight, vehicle: Jumper): unknown => {
    let outcome: unknown;
    for (let i = 0; i < 120 && !outcome; i++) outcome = flight.step(1 / 60, vehicle);
    return outcome;
  };

  test('from the edge to where it lands', () => {
    const flight = new Flight();
    flight.step(1 / 60, at(0, false));
    expect(flight.jump).toBe(jump);
    expect(land(flight, at(31, true))).toEqual({ kind: 'landed', jump, metres: expect.closeTo(31) as number });
    expect(flight.jump).toBeUndefined();
  });

  test('not on the roof', () => {
    const flight = new Flight();
    flight.step(1 / 60, at(0, false));
    expect(land(flight, at(25, false, { rotation: { x: 0, y: 0, z: 1, w: 0 }, velocity: { x: 0, y: 0, z: 0 } }))).toEqual({ kind: 'crashed', jump });
  });

  test.each([
    ['too slowly', at(0, false, { velocity: { x: ahead.x * 4, y: 0, z: ahead.z * 4 } })],
    ['the wrong way', at(0, false, { velocity: { x: -ahead.x * 20, y: 0, z: -ahead.z * 20 } })],
    ['beside it', at(0, false, { position: { x: jump.x + 6, y: jump.lip + HEIGHT, z: jump.z } })],
    ['high above it', at(0, false, { position: { x: jump.x, y: jump.lip + 20, z: jump.z } })],
    ['on the ramp', at(0, true)],
  ])('not %s', (_, vehicle) => {
    const flight = new Flight();
    flight.step(1 / 60, vehicle);
    expect(flight.jump).toBeUndefined();
  });

  test('not a hop off the edge', () => {
    const flight = new Flight();
    flight.step(1 / 60, at(0, false));
    expect(land(flight, at(5, true))).toBeUndefined();
  });
});

describe('the records', () => {
  test('keep the longest', () => {
    const book = new JumpBook(['a', 'b']);
    expect([book.add('a', 30), book.add('a', 20), book.add('a', 40.26)]).toEqual(['first', 'nothing', 'record']);
    expect([book.done, book.all, book.best('a'), book.best('b')]).toEqual([1, 2, 40.26, undefined]);
    const copy = new JumpBook(['a', 'b']);
    copy.restore(JSON.parse(JSON.stringify(book.saved)));
    expect(copy.best('a')).toBe(40.3);
  });

  test.each([undefined, null, 3, 'a', [], { a: 'far', b: NaN, c: 5 }, { a: -4 }])('take %j for nothing', (data) => {
    const book = new JumpBook(['a', 'b']);
    book.add('a', 30);
    book.restore(data);
    expect(book.done).toBe(0);
  });
});

describe('in the game', () => {
  let track: Track;
  let car: Vehicle;
  const medal = (): Medal | undefined => {
    let found: Medal | undefined;
    track.world.each('mapMarker', (marker) => { if (marker.kind === 'jump' && marker.label.endsWith(jump.name)) found = marker.medal; });
    return found;
  };
  beforeEach(async () => {
    wallet.restore(0);
    notices.clear();
    track = await Track.create('gameplay/jumps', jump.x, jump.lip, jump.z);
    const back = 10 + 90;
    car = track.fleet.spawn('sports', { x: jump.x - ahead.x * back, y: jump.lip + 0.1, z: jump.z - ahead.z * back }, jump.heading);
    track.board(car);
    car.setControls({ throttle: 1, brake: 0, steer: 0, handbrake: false });
  });
  afterEach(() => { track.end(); });

  test('the world slows down in the air, and the jump is paid for, kept and saved', () => {
    expect(track.run(20, () => pace.scale < 1)).toBe(true);
    expect(track.views).toHaveLength(1);
    car.setControls({ throttle: 0, brake: 0, steer: 0, handbrake: false });
    expect(track.run(10, () => pace.scale === 1)).toBe(true);
    expect(track.views).toHaveLength(0);
    car.setControls({ throttle: 0, brake: 0.5, steer: 0, handbrake: false });
    expect(track.run(3, () => wallet.balance > 0)).toBe(true);
    expect(wallet.balance).toBe(FIRST);
    const saved = saves.parts.get('jumps')?.read() as Record<string, number>;
    expect(saved.lock).toBeGreaterThan(20);
    const [section] = records.sections().filter(({ title }) => title === 'Stunt jumps');
    expect(section?.rows.filter(([, value]) => value !== 'Not yet')).toEqual([[jump.name, `${(saved.lock ?? 0).toFixed(1)} m, ${medal() ?? ''}`]]);
    expect(medal()).toMatch(/^(bronze|silver|gold)$/);
    // A saved game brings its medal back, and another game begins without any.
    saves.parts.get('jumps')?.write({ lock: jump.medals[1] });
    expect(medal()).toBe('silver');
    saves.parts.get('jumps')?.write(undefined);
    expect(medal()).toBe('none');
    expect(saves.parts.get('jumps')?.read()).toEqual({});
  });

  test.each([
    ['who gets out in the air', () => { track.leave(car); track.run(0.1); }],
    ['whose game is loaded', () => { saves.parts.get('jumps')?.write({}); }],
    ['when the game ends', () => { track.system.dispose(); }],
  ])('nothing stays slow for someone %s', (_, stop) => {
    expect(track.run(20, () => pace.scale < 1)).toBe(true);
    stop();
    expect(pace.scale).toBe(1);
    expect(track.views).toHaveLength(0);
  });
});

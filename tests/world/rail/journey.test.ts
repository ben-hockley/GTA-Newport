import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { railwayOf } from '../../../src/world/rail/load.ts';
import { HOUR, lastBefore, makeTrain, TIMETABLE } from '../../../src/world/rail/timetable.ts';
import { CLEAR, type Train } from '../../../src/world/rail/train.ts';

const railway = railwayOf(JSON.parse(readFileSync('data/terrain/profiles.json', 'utf8')) as Parameters<typeof railwayOf>[0]);
const DT = 1 / 20;

function ride(train: Train, seconds: number, each: (time: number) => void, outlook: () => Parameters<Train['step']>[1] = () => CLEAR): void {
  for (let time = 0; time < seconds && !train.gone; time += DT) {
    train.step(DT, outlook());
    each(time);
  }
}

describe.each([['passenger', 1], ['passenger', -1], ['freight', 1], ['freight', -1]] as const)('a %s train, way %i', (kind, way) => {
  it('crosses the whole map before the next one comes, without jolts or tipping over', () => {
    const train = makeTrain(railway, { kind, way });
    let [before, worst, lean, last, opened] = [train.speed, 0, 0, 0, 0];
    train.onDoors = (open) => { if (open) opened++; };
    ride(train, 900, (time) => {
      // The last crawl to its mark is too slow to feel.
      if (Math.max(train.speed, before) > 0.3) worst = Math.max(worst, Math.abs(train.speed - before) / DT);
      before = train.speed;
      for (let d = 0; d < train.length; d += 20) lean = Math.max(lean, train.speed ** 2 * Math.abs(train.path.bend(train.along(d))));
      if (train.doors > 0) expect(train.speed).toBe(0);
      last = time;
    });
    expect(train.gone).toBe(true);
    expect(opened).toBe(kind === 'passenger' ? 3 : 0);
    expect(worst).toBeLessThan(1.6);
    expect(lean).toBeLessThan(2.1);
    // The next train of the same way comes only once this one has left.
    const times = TIMETABLE.filter((service) => service.way === way).sort((a, b) => a.at - b.at);
    times.forEach((service, i) => {
      if (service.kind === kind) expect(((times[i + 1]?.at ?? (times[0]?.at ?? 0) + 24) - service.at) * HOUR).toBeGreaterThan(last);
    });
  });

  it('never takes the player off the map', () => {
    const train = makeTrain(railway, { kind, way });
    train.at = train.journey.keep.from + train.length + 50;
    let turns = 0;
    train.onEnd = () => { turns++; };
    ride(train, 1500, () => {
      for (const d of [0, train.length]) {
        const middle = train.path.middle(train.along(d));
        expect(middle).toBeGreaterThan(railway.map.from + 20);
        expect(middle).toBeLessThan(railway.map.to - 20);
      }
    }, () => ({ ...CLEAR, aboard: true }));
    expect(turns).toBeGreaterThan(1);
  });
});

it('stops for a person and waits, and pushes a car aside', () => {
  const train = makeTrain(railway, { kind: 'passenger', way: 1 });
  const wall = train.at + 600;
  let horns = 0;
  train.onHorn = () => { horns++; };
  ride(train, 90, () => undefined, () => ({ ...CLEAR, blocked: wall - train.at, person: true }));
  expect(train.speed).toBe(0);
  expect(train.at).toBeLessThan(wall - 4);
  expect(horns).toBeGreaterThan(1);
  ride(train, 60, () => undefined, () => ({ ...CLEAR, blocked: Math.max(0, wall - train.at) }));
  expect(train.at).toBeGreaterThan(wall);
});

it('cannot stop for what is close', () => {
  const train = makeTrain(railway, { kind: 'passenger', way: 1 });
  ride(train, 12, () => undefined);
  const wall = train.at + 60;
  ride(train, 3.5, () => undefined, () => ({ ...CLEAR, blocked: Math.max(0, wall - train.at) }));
  expect(train.at).toBeGreaterThan(wall);
  expect(train.speed).toBeGreaterThan(10);
});

it('knows the last train of each way at any hour', () => {
  expect(lastBefore(24 + 7.5, 1).service).toMatchObject({ at: 7.5, kind: 'passenger' });
  expect(lastBefore(0.1, 1).service.at).toBe(22.5);
  expect(lastBefore(0.1, 1).ago).toBeCloseTo(1.6);
});

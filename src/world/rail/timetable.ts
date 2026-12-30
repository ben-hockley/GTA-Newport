/** When trains come. Hours are the game's: one of them lasts two minutes. */
import { HALTS } from './halts.ts';
import type { Railway } from './line.ts';
import { type Journey, type ServiceKind, SETS, type Stop, Train } from './train.ts';
import { CARS } from './cars.ts';

export interface Service {
  /** When it comes onto the line, about a kilometre outside the map. */
  readonly at: number;
  readonly kind: ServiceKind;
  readonly way: 1 | -1;
}

/** Eastwards and westwards trains take turns, and there is never more than one of each on the line. */
export const TIMETABLE: readonly Service[] = [
  { at: 0, kind: 'passenger', way: -1 }, { at: 1.5, kind: 'freight', way: 1 }, { at: 3, kind: 'freight', way: -1 }, { at: 4.5, kind: 'passenger', way: 1 },
  { at: 6, kind: 'passenger', way: -1 }, { at: 7.5, kind: 'passenger', way: 1 }, { at: 9, kind: 'passenger', way: -1 }, { at: 10.5, kind: 'passenger', way: 1 },
  { at: 12, kind: 'passenger', way: -1 }, { at: 13.5, kind: 'freight', way: 1 }, { at: 15, kind: 'freight', way: -1 }, { at: 16.5, kind: 'passenger', way: 1 },
  { at: 18, kind: 'passenger', way: -1 }, { at: 19.5, kind: 'passenger', way: 1 }, { at: 21, kind: 'passenger', way: -1 }, { at: 22.5, kind: 'passenger', way: 1 },
];

/** Seconds in one hour of the game. */
export const HOUR = 120;
/** Metres from the edge of the map at which a train with the player on it turns back. */
const EDGE = 25;

/** Passenger trains use the outer tracks, which have platforms everywhere, and freight trains the inner ones. */
export function journeyOf(railway: Railway, { kind, way }: Pick<Service, 'kind' | 'way'>): Journey {
  const track = kind === 'passenger' ? (way > 0 ? 3 : 0) : way > 0 ? 2 : 1;
  const path = railway.tracks[track];
  if (!path) throw new Error('There is no such track');
  /** From the middle of the railway to metres along the train's way. */
  const own = (middle: number): number => {
    const s = path.fromMiddle(middle);
    return way > 0 ? s : path.length - s;
  };
  const { map, platforms } = railway;
  const stops: Stop[] = [];
  if (kind === 'passenger') {
    const length = SETS.passenger.reduce((sum, car) => sum + CARS[car].pitch, 0);
    const middles = [...HALTS.map(({ name, from, to }) => ({ name, middle: map.from + (from + to) / 2 })), { name: 'Port City', middle: (platforms.from + platforms.to) / 2 }];
    // Trains run on the left, so all platforms beside the outer tracks are on their left.
    stops.push(...middles.map(({ name, middle }): Stop => ({ name, at: own(middle) + length / 2, side: -1 })).sort((a, b) => a.at - b.at));
  }
  const ends = [own(map.from + EDGE), own(map.to - EDGE)].sort((a, b) => a - b) as [number, number];
  return { kind, track, way, stops, keep: { from: ends[0], to: ends[1] } };
}

export const makeTrain = (railway: Railway, service: Pick<Service, 'kind' | 'way'>): Train => {
  const journey = journeyOf(railway, service);
  const path = railway.tracks[journey.track];
  if (!path) throw new Error('There is no such track');
  return new Train(journey, path);
};

/** Hours since the last service of this way came onto the line, and which one it was. `total` counts hours without end. */
export function lastBefore(total: number, way: 1 | -1): { service: Service; ago: number; key: number } {
  const hours = ((total % 24) + 24) % 24;
  let best: { service: Service; ago: number } | undefined;
  for (const service of TIMETABLE) {
    if (service.way !== way) continue;
    const ago = (((hours - service.at) % 24) + 24) % 24;
    if (!best || ago < best.ago) best = { service, ago };
  }
  if (!best) throw new Error('No train goes that way');
  return { ...best, key: Math.round((total - best.ago) * 100) };
}

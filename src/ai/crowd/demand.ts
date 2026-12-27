/** How many people are out, who they are and where they would rather be. */
import type { Weather } from '../../engine/events.ts';
import type { PersonRole } from '../../engine/people.ts';
import type { Random } from './random.ts';

/** People for each metre of pavement at the busiest time. */
const BUSY: Readonly<Partial<Record<string, number>>> = {
  centre: 0.055, riverfront: 0.03, stowhill: 0.014, pill: 0.015, docks: 0.004, maindee: 0.019,
  ring: 0.0015, spytty: 0.011, steelworks: 0.003, caerleon: 0.008, celtic: 0.006, tredegar: 0.006,
};
const ELSEWHERE = 0.006;

/** Share of the busiest time, by the hour. */
const DAY: readonly (readonly [hour: number, share: number])[] = [
  [0, 0.12], [3, 0.03], [5.5, 0.04], [7, 0.3], [8.5, 0.7], [10, 0.8], [12.5, 1], [15, 0.95], [17.3, 1], [19, 0.6], [21, 0.4], [23, 0.28], [24, 0.12],
];
/** Pubs and clubs keep these busy after dark. */
const NIGHT: readonly (readonly [hour: number, share: number])[] = [[0, 0.25], [2.5, 0.15], [3.5, 0], [19, 0], [21, 0.15], [23, 0.2], [24, 0.25]];
const LATE = new Set(['centre', 'riverfront']);

const RAIN: Readonly<Record<Weather, number>> = { clear: 1, brokenCloud: 1, overcast: 0.95, drizzle: 0.8, heavyRain: 0.5, fog: 0.8, storm: 0.3 };

/** From the names in `data/map/districts.json` to how they dress. */
const ROLES: Readonly<Partial<Record<string, readonly (readonly [role: PersonRole, share: number])[]>>> = {
  shoppers: [['civilian', 0.86], ['pensioner', 0.14]],
  workers: [['civilian', 0.8], ['shopWorker', 0.2]],
  students: [['student', 1]],
  residents: [['civilian', 0.72], ['pensioner', 0.2], ['student', 0.08]],
  dockers: [['dockWorker', 1]],
  steelworkers: [['dockWorker', 1]],
  security: [['security', 1]],
};

function read(curve: typeof DAY, hour: number): number {
  for (let i = 1; i < curve.length; i++) {
    const [a, b] = [curve[i - 1], curve[i]];
    if (a && b && hour <= b[0]) return a[1] + ((b[1] - a[1]) * (hour - a[0])) / (b[0] - a[0]);
  }
  return 0;
}

/** People for each metre of pavement. */
export function density(district: string, hour: number, weather: Weather): number {
  const share = read(DAY, hour) + (LATE.has(district) ? read(NIGHT, hour) : 0);
  return (BUSY[district] ?? ELSEWHERE) * share * RAIN[weather];
}

function choose<T>(shares: readonly (readonly [T, number])[], random: Random): T | undefined {
  let left = random() * shares.reduce((sum, [, share]) => sum + share, 0);
  for (const [value, share] of shares) if ((left -= share) <= 0) return value;
  return shares[0]?.[0];
}

/** Who someone is. `crowd` holds a district's shares from `data/map/districts.json`. */
export function roleIn(crowd: Readonly<Record<string, number>>, hour: number, random: Random): PersonRole {
  const late = hour >= 20 || hour < 5;
  const shares = Object.entries(crowd).map(([name, share]): readonly [string, number] => [name, name === 'nightlife' ? (late ? share * 5 : 0) : share]);
  const group = ROLES[choose(shares, random) ?? ''];
  return (group && choose(group, random)) ?? 'civilian';
}

/** Medals, as the map and the records show them. */
import type { Medal } from '../../engine/contracts.ts';

/** From the best. */
const ORDER = ['gold', 'silver', 'bronze'] as const;

/** For a place in a race or a trial, from 1, as `RaceBook` keeps it. */
export const medalOf = (place: number | undefined): Medal => ORDER[(place ?? 0) - 1] ?? 'none';

/** For a jump of this many metres. `medals` are the metres for gold, silver and bronze. */
export function medalOfJump(metres: number | undefined, medals: readonly number[]): Medal {
  return medalOf(medals.findIndex((least) => metres !== undefined && metres >= least) + 1);
}

/** Such as "Silver needs 54 m.", or nothing after gold. */
export function nextJump(metres: number | undefined, medals: readonly number[]): string {
  const medal = medalOfJump(metres, medals);
  const next = medal === 'none' ? ORDER.length - 1 : ORDER.indexOf(medal) - 1;
  const [name, least] = [ORDER[next], medals[next]];
  return name === undefined || least === undefined ? '' : `${name.charAt(0).toUpperCase()}${name.slice(1)} needs ${String(least)} m.`;
}

/** What the signals show, from where the trains are. */
import type { Signal } from './wires.ts';

export type Aspect = 'red' | 'yellow' | 'green';

/** A train on a track, in metres along the middle of the railway. */
export interface Occupied {
  track: number;
  from: number;
  to: number;
}

/** Every train on the line. `trains.system.ts` keeps it. */
export const occupied: Occupied[] = [];

/** Red while a train is between a signal and the next one, and yellow before a red one. */
export function aspectsOf(signals: readonly Signal[], trains: readonly Readonly<Occupied>[]): Aspect[] {
  /** The next signal for the same track and way. */
  const next = signals.map(({ track, way, along }) => {
    let best = -1;
    signals.forEach((other, i) => {
      if (other.track !== track || other.way !== way || (other.along - along) * way <= 0) return;
      const now = signals[best];
      if (!now || (other.along - now.along) * way < 0) best = i;
    });
    return best;
  });
  // Trains on the outer tracks go over to the inner ones where these end.
  const same = (track: number, other: number): boolean => track === other || (track < 2) === (other < 2);
  const red = signals.map(({ track, along, way }, i) => {
    const end = signals[next[i] ?? -1]?.along ?? way * Infinity;
    const [low, high] = [Math.min(along, end), Math.max(along, end)];
    return trains.some((train) => (train.track === track || (low > 3300 && same(train.track, track))) && train.to > low && train.from < high);
  });
  return signals.map((_, i) => (red[i] ? 'red' : red[next[i] ?? -1] ? 'yellow' : 'green'));
}

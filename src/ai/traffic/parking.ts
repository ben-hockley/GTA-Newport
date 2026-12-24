/** Bays beside the kerb, where cars stand and others pull in and out. */
import type { PlaceFile } from '../../../tools/roads/types.ts';
import type { Car } from './car.ts';
import { createSpot, type Network, type Track } from './network.ts';

export interface Bay {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Radians, clockwise from north, facing the way that the traffic goes. */
  readonly heading: number;
  readonly track: Track;
  /** Where it is along the lane, and how far from its middle: to the left, so less than 0. */
  readonly s: number;
  readonly side: number;
  /** The bays after it in the same row, and those before it. */
  readonly ahead: Bay[];
  readonly behind: Bay[];
  /** Whoever stands in it, or is on the way to it. */
  car: Car | undefined;
  /** Something else stands there. */
  taken: boolean;
}

/** Bays on either side that a car needs to swing in or out, and the most metres between two in a row. */
const [ROOM, ROW] = [2, 7.5];

const free = ({ car, taken }: Bay): boolean => car === undefined && !taken;

export class Parking {
  readonly bays: readonly Bay[];
  readonly #byTrack = new Map<Track, Bay[]>();

  constructor(network: Network, { parking }: Pick<PlaceFile, 'parking'>) {
    const roads = new Map<string, Track[]>();
    for (const track of network.tracks) {
      if (track.road === undefined || track.bus) continue;
      const list = roads.get(track.road);
      if (list) list.push(track);
      else roads.set(track.road, [track]);
    }
    const spot = createSpot();
    this.bays = parking.flatMap(({ road, at: [x, y, z], turn }): Bay[] => {
      const [fx, fz] = [-Math.sin(turn), -Math.cos(turn)];
      let found: Bay | undefined;
      for (const track of roads.get(road) ?? []) {
        const s = track.nearest(x, z, track.length / 2, track.length);
        const side = track.aside(x, z, s, spot);
        if (side > -1.4 || side < -4.5 || spot.tx * fx + spot.tz * fz < 0.95 || s < 14 || s > track.length - 16) continue;
        if (Math.hypot(x - spot.x, z - spot.z) > 4.6 || (found && found.side > side)) continue;
        found = { x, y, z, heading: -turn, track, s, side, ahead: [], behind: [], car: undefined, taken: false };
      }
      return found ? [found] : [];
    });
    for (const bay of this.bays) {
      const row = this.#byTrack.get(bay.track);
      if (row) row.push(bay);
      else this.#byTrack.set(bay.track, [bay]);
    }
    for (const row of this.#byTrack.values()) {
      row.sort((a, b) => a.s - b.s);
      row.forEach((bay, i) => {
        for (let k = i + 1; k <= i + ROOM && (row[k]?.s ?? Infinity) - (row[k - 1]?.s ?? 0) < ROW; k++) {
          const next = row[k];
          if (!next) break;
          bay.ahead.push(next);
          next.behind.push(bay);
        }
      });
    }
  }

  isFreeAhead(bay: Bay): boolean {
    return bay.ahead.every(free);
  }

  /** A bay on this lane that a car can pull in to, at least `from` metres along it. */
  find(track: Track, from: number): Bay | undefined {
    return this.#byTrack.get(track)?.find((bay) => bay.s > from && free(bay) && bay.behind.every(free));
  }
}

/** Every number that decides how hard the police are to shake off. */
import type { WantedLevel } from '../../engine/events.ts';

export interface Response {
  /** Patrol cars that are after the player at once. */
  readonly cars: number;
  /** How many of those bring armed officers. The others have batons and stun guns. */
  readonly armed: number;
  /** Metres a second on a straight road. */
  readonly top: number;
  /** m/s² to the side that drivers dare in bends. The tyres hold about 9 on a dry road. */
  readonly nerve: number;
  /** Seconds between two cars that are sent. */
  readonly every: number;
  /** Whether they drive into the player's car on purpose. */
  readonly rams: boolean;
  /** Whether junctions ahead of the player are blocked, and seconds between two road blocks. */
  readonly blocks: number | undefined;
  readonly helicopter: boolean;
  /** Whether the bridges over the Usk are closed. */
  readonly bridges: boolean;
}

const response = (cars: number, armed: number, top: number, nerve: number, every: number, more: Partial<Response> = {}): Response =>
  ({ cars, armed, top, nerve, every, rams: false, blocks: undefined, helicopter: false, bridges: false, ...more });

export const RESPONSES: Readonly<Record<WantedLevel, Response>> = {
  0: response(0, 0, 14, 3, 9),
  1: response(1, 0, 21, 3.8, 9),
  2: response(2, 0, 28, 4.8, 8),
  3: response(3, 1, 30, 5.2, 7, { rams: true, blocks: 32 }),
  4: response(4, 2, 34, 5.8, 6, { rams: true, blocks: 26, helicopter: true }),
  5: response(5, 3, 37, 6.4, 5, { rams: true, blocks: 22, helicopter: true, bridges: true }),
  6: response(6, 5, 40, 7, 4, { rams: true, blocks: 18, helicopter: true, bridges: true }),
};

/** Metres from the player at which cars come into the world, and beyond which those nobody needs are taken away. */
export const SPAWN = { near: 110, far: 260, gone: 330, spare: 70 } as const;
/** Metres that officers in a car see, ahead and behind, by day and in clear weather. */
export const CAR_SIGHT = { ahead: 95, behind: 22 } as const;

/** Officers on foot. */
export const FOOT = {
  /** Metres a second. The player runs at 4.6 and sprints at 6.4. */
  run: 5.5,
  walk: 1.7,
  /** Metres from the player at which a car stops to let them out. */
  leaveCar: 17,
  /** Metres to the player beyond which they go back to their car. */
  giveUp: 80,
} as const;

/** Metres, seconds, and the least share of hits. */
export const STUN = { range: 6, aim: { easy: 1.5, hard: 0.85 }, again: 9, hits: 0.75 } as const;
export const BATON = { reach: 1.5, every: 1.3, damage: 13, push: 95 } as const;
export const GUN = {
  range: 48,
  /** Seconds between seeing the player and the first shot, shots in a burst, and seconds between bursts. */
  warn: 1.3,
  burst: { pistol: [2, 3], rifle: [3, 5] },
  rest: [1.1, 2.4],
  /** Degrees by which shots stray at a player who stands still, and more for each m/s they move across. */
  spread: 1.5,
  perSpeed: 0.38,
} as const;

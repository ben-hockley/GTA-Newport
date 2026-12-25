/** When Rodney Parade plays, from the time in the game. */

/** One evening in three, the first one included. */
export const isMatchDay = (day: number): boolean => day % 3 === 0;

/** The gates open, the match starts, it ends, and the last people are out. */
const GATES = 18.25;
const KICK_OFF = 19.5;
const FULL_TIME = 21.25;
const EMPTY = 21.75;
/** The ground staff switch the floodlights on and off. */
const LIGHTS_ON = 16.75;
const LIGHTS_OFF = 22.5;

/** How full the ground is, from 0 to 1. */
export function attendance(day: number, hours: number): number {
  if (!isMatchDay(day) || hours <= GATES || hours >= EMPTY) return 0;
  if (hours < KICK_OFF) return (hours - GATES) / (KICK_OFF - GATES);
  if (hours <= FULL_TIME) return 1;
  return (EMPTY - hours) / (EMPTY - FULL_TIME);
}

export const floodlit = (day: number, hours: number): boolean => isMatchDay(day) && hours >= LIGHTS_ON && hours < LIGHTS_OFF;

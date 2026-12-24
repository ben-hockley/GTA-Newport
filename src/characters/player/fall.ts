import { HARD_LANDING } from './motor.ts';

/** Health points lost for each m/s above the speed of a hard landing. */
const PER_SPEED = 19;
/** A roll takes this much of it away. */
const ROLL = 0.35;

/** Health points that a landing costs. Someone with 200 of them survives a fall of about 14 m. */
export function fallDamage(speed: number, rolling: boolean): number {
  return Math.max(0, speed - HARD_LANDING) * PER_SPEED * (rolling ? 1 - ROLL : 1);
}

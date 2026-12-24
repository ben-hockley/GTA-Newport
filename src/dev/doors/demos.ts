/** Keys pressed at set times, so that the shot tool can take pictures of every movement. Time starts as F goes down. */
export interface Demo {
  /** Where the player stands, and which vehicle of the row they are at. */
  readonly at: readonly [x: number, z: number];
  readonly keys: readonly (readonly [key: string, from: number, to: number])[];
  readonly car: number;
}

const F = 'KeyF';
const W = 'KeyW';
const ever = 99;
/** Seconds by which someone who starts beside the door is at the wheel. */
const IN = 4.5;
const enter = [F, 0, 0.1] as const;

export const DEMOS: Readonly<Record<string, Demo>> = {
  enter: { at: [-12.4, 1.5], car: 0, keys: [enter] },
  exit: { at: [-12.4, 1.5], car: 0, keys: [enter, [F, 5, 5.1]] },
  smash: { at: [-6.2, 1.5], car: 1, keys: [enter] },
  van: { at: [2.4, 1.5], car: 2, keys: [enter] },
  'van-exit': { at: [2.4, 1.5], car: 2, keys: [enter, [F, 5, 5.1]] },
  pull: { at: [8.4, 1.5], car: 3, keys: [enter] },
  passenger: { at: [11.4, 2], car: 4, keys: [enter] },
  'passenger-exit': { at: [11.4, 2], car: 4, keys: [enter, [F, 7, 7.1]] },
  left: { at: [-12.4, 1.5], car: 0, keys: [enter, [W, IN, ever], ['KeyA', 6, ever]] },
  right: { at: [-12.4, 1.5], car: 0, keys: [enter, [W, IN, ever], ['KeyD', 6, ever]] },
  fast: { at: [-12.4, 1.5], car: 0, keys: [enter, [W, IN, ever]] },
  bail: { at: [-12.4, 1.5], car: 0, keys: [enter, [W, IN, 8], [F, 8, 8.1]] },
};

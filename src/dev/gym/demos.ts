/** Keys pressed at set times, so that the shot tool can take pictures of every movement. */
export interface Demo {
  readonly at: readonly [x: number, y: number, z: number];
  readonly keys: readonly (readonly [key: string, from: number, to: number])[];
  /** Where the side camera is, from the player's feet. */
  readonly side?: readonly [x: number, y: number, z: number];
}

const W = 'KeyW';
const RUN = 'ShiftLeft';
const JUMP = 'Space';
const ever = 99;

export const DEMOS: Readonly<Record<string, Demo>> = {
  stand: { at: [0, 0, 14], keys: [] },
  walk: { at: [0, 0, 28], keys: [[W, 0, ever]] },
  sprint: { at: [0, 0, 30], keys: [[W, 0, ever], [RUN, 0, ever]] },
  crouch: { at: [0.5, 0, -16], keys: [['KeyZ', 0, 0.1], [W, 0.2, ever]] },
  stairs: { at: [8.4, 0, -6], keys: [[W, 0, ever]], side: [-4.5, 1.1, 0] },
  'stairs-sprint': { at: [8.4, 0, -3], keys: [[W, 0, ever], [RUN, 0, ever]], side: [-4.5, 1.1, 0] },
  'stairs-down': { at: [8.4, 3.06, -15], keys: [['KeyS', 0, ever]], side: [-4.5, 1.1, 0] },
  'stairs-down-sprint': { at: [8.4, 3.06, -16.5], keys: [['KeyS', 0, ever], [RUN, 0, ever]], side: [-4.5, 1.1, 0] },
  'high-stairs': { at: [14.6, 0, -6], keys: [[W, 0, ever]], side: [4.5, 1.1, 0] },
  slope: { at: [-18.3, 0, -9], keys: [[W, 0, ever]] },
  jump: { at: [0, 0, 14], keys: [[JUMP, 0.5, 0.6]] },
  leap: { at: [19.5, 3, 18], keys: [[W, 0, ever], [RUN, 0, ever], [JUMP, 1.25, 1.35]], side: [-5, 1.1, 0] },
  vault: { at: [-0.9, 0, 5.5], keys: [[W, 0, ever], [RUN, 0, ever], [JUMP, 0.72, 0.8]] },
  climb: { at: [2.5, 0, -1], keys: [[W, 0, 0.8], [JUMP, 0.8, 0.9]], side: [4.5, 1.6, 0.6] },
  hop: { at: [-7.7, 0, -1], keys: [[W, 0, 0.8], [JUMP, 0.8, 0.9]], side: [-4.5, 1.2, 0.6] },
  ladder: { at: [27, 0, -6], keys: [[W, 0, ever]], side: [-3.5, 1.4, 2] },
  swim: { at: [-20, 0, 26.5], keys: [[W, 0, ever]], side: [3.5, 2.4, 0.5] },
  tread: { at: [-20, 0, 20], keys: [], side: [3.5, 2.4, 0.5] },
  fall: { at: [27, 6.4, -17], keys: [[W, 0, 1.2]], side: [-4.5, 1.1, 0] },
  alley: { at: [-4.25, 0, -16], keys: [[W, 0, ever]] },
  wall: { at: [0, 0, 30.5], keys: [[W, 0, 0.1]] },
};

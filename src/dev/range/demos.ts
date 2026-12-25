/** Keys pressed at set times, so that the shot tool can take pictures of every weapon. */
export interface Demo {
  /** Where the player stands and looks: x, z, then radians to the left of north, and up. */
  readonly at: readonly [x: number, z: number, yaw: number, pitch: number];
  readonly weapon: string;
  /** Mouse0 shoots and Mouse2 aims. */
  readonly keys: readonly (readonly [key: string, from: number, to: number])[];
  /** Turns the camera at a moment, like `at`. */
  readonly looks?: readonly (readonly [time: number, yaw: number, pitch: number])[];
}

const ever = 99;
const FIRE = 'Mouse0';
const AIM = ['Mouse2', 0, ever] as const;
const shots = (...times: readonly number[]): Demo['keys'] => times.map((time) => [FIRE, time, time + 0.05] as const);
/** The camera goes up a little to look over what they hide behind. */
const LOW = [8, 1.6] as const;
const TALL = [14.3, 1.6] as const;

export const DEMOS: Readonly<Record<string, Demo>> = {
  pistol: { at: [0, 0, 0, 0], weapon: 'pistol', keys: [AIM, ...shots(0.8, 1.2, 1.6)] },
  smg: { at: [0, 0, 0, 0], weapon: 'smg', keys: [AIM, [FIRE, 0.8, 2]] },
  shotgun: { at: [0, 0, 0.3, 0], weapon: 'shotgun', keys: [AIM, ...shots(0.8, 1.8)] },
  rifle: { at: [0, 0, 0, 0], weapon: 'rifle', keys: [AIM, [FIRE, 0.8, 2]] },
  hip: { at: [0, 0, 0.2, 0], weapon: 'rifle', keys: [[FIRE, 0.4, 2]] },
  walk: { at: [0, 0, 0, 0], weapon: 'pistol', keys: [AIM, ['KeyA', 0.4, ever]] },
  run: { at: [0, 0, 0, 0], weapon: 'rifle', keys: [['KeyW', 0, ever]] },
  reload: { at: [0, 0, 0, 0], weapon: 'pistol', keys: [...shots(0.3), ['KeyR', 1.4, 1.5]] },
  'reload-rifle': { at: [0, 0, 0, 0], weapon: 'rifle', keys: [...shots(0.3), ['KeyR', 1.4, 1.5]] },
  fists: { at: [-2, -4.2, 0, 0], weapon: 'fists', keys: shots(0.2, 0.9, 1.6) },
  bat: { at: [-2, -3.7, 0, 0], weapon: 'bat', keys: shots(0.2, 1.4) },
  knife: { at: [-2, -4.1, 0, 0], weapon: 'knife', keys: shots(0.2, 1.4) },
  bomb: { at: [0, 0, 0.1, -0.13], weapon: 'petrol-bomb', keys: [AIM, ...shots(0.6)] },
  cover: { at: [...LOW, 0, 0], weapon: 'pistol', keys: [['KeyQ', 0.1, 0.2]] },
  peek: { at: [...LOW, 0, 0], weapon: 'pistol', keys: [['KeyQ', 0.1, 0.2], ['Mouse2', 1.8, ever], ...shots(2.8, 3.2)] },
  blind: { at: [...LOW, 0, 0], weapon: 'smg', keys: [['KeyQ', 0.1, 0.2], [FIRE, 1.8, 4]] },
  corner: { at: [...TALL, 0, 0], weapon: 'rifle', keys: [['KeyQ', 0.1, 0.2]] },
  'cover-rifle': { at: [...LOW, 0, 0], weapon: 'rifle', keys: [['KeyQ', 0.1, 0.2]] },
  'crouch-rifle': { at: [0, 0, 0, 0], weapon: 'rifle', keys: [['KeyZ', 0.1, 0.2]] },
  'corner-peek': { at: [...TALL, 0, 0], weapon: 'rifle', keys: [['KeyQ', 0.1, 0.2], ['Mouse2', 1.8, ever], [FIRE, 2.8, 3.4]] },
  'corner-blind': { at: [...TALL, 0, 0], weapon: 'smg', keys: [['KeyQ', 0.1, 0.2], [FIRE, 1.8, 4]] },
  'car-cover': { at: [-9.5, 1.6, 0, 0], weapon: 'pistol', keys: [['KeyQ', 0.1, 0.2], ['Mouse2', 1.8, ever], ...shots(2.8)] },
  'drive-by': { at: [-18.6, 1.4, 0, 0], weapon: 'smg', keys: [['KeyF', 0, 0.1], ['Mouse2', 5, ever], [FIRE, 6, 7]], looks: [[5, -1.5, 0]] },
  'drive-by-left': { at: [-18.6, 1.4, 0, 0], weapon: 'pistol', keys: [['KeyF', 0, 0.1], ['Mouse2', 5, ever], ...shots(6)], looks: [[5, 1.5, 0]] },
  wheel: { at: [0, 0, 0, 0], weapon: 'rifle', keys: [['Tab', 0.2, ever]] },
  marks: { at: [1.4, -2.6, 0, 0], weapon: 'pistol', keys: [AIM, ...shots(0.8, 1.4, 2)] },
};

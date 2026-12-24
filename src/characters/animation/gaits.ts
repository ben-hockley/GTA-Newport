/** The clips for standing and moving in each way. Their cycles are in step, so any two can be mixed. */
import type { ClipName } from './names.ts';

export interface Move {
  clip: ClipName;
  /** Metres a second, where the feet do not tell. */
  speed?: number;
}

export interface Gait {
  /** For standing still. Without one, the first move stands still in the middle of a step. */
  idle?: ClipName;
  /** Slowest first. */
  moves: readonly Move[];
  /** Taken over by the chest and arms, whatever the legs do. */
  upper?: ClipName;
  /** Goes with speed up and down, not along the ground. */
  vertical?: boolean;
  /** Keeps going a little when the character does not, such as treading water. */
  natural?: boolean;
}

export const GAITS = {
  none: { idle: 'idle', moves: [{ clip: 'walk' }, { clip: 'run' }, { clip: 'sprint' }] },
  crouch: { idle: 'crouch-idle', moves: [{ clip: 'sneak' }] },
  pistol: { idle: 'pistol-idle', moves: [{ clip: 'pistol-walk' }, { clip: 'pistol-run' }] },
  rifle: { idle: 'rifle-idle', moves: [{ clip: 'rifle-walk' }, { clip: 'rifle-run' }] },
  rifleAim: { idle: 'rifle-aim', moves: [{ clip: 'rifle-walk' }, { clip: 'rifle-run' }], upper: 'rifle-aim' },
  // Down on the haunches, with the weapon up.
  crouchPistol: { idle: 'crouch-idle', moves: [{ clip: 'sneak' }], upper: 'pistol-idle' },
  crouchRifle: { idle: 'crouch-idle', moves: [{ clip: 'sneak' }], upper: 'rifle-aim' },
  fists: { idle: 'fight-idle', moves: [{ clip: 'walk' }, { clip: 'run' }, { clip: 'sprint' }] },
  carry: { idle: 'idle', moves: [{ clip: 'carry' }] },
  panic: { idle: 'crouch-idle', moves: [{ clip: 'panic-run' }, { clip: 'sprint' }] },
  swim: { idle: 'swim-idle', moves: [{ clip: 'swim', speed: 1.1 }], natural: true },
  ladder: { moves: [{ clip: 'ladder-up', speed: 0.8 }], vertical: true },
  coverLeft: { idle: 'cover-idle', moves: [{ clip: 'cover-left' }] },
  coverRight: { idle: 'cover-idle', moves: [{ clip: 'cover-right' }] },
  // Against something as tall as they are.
  coverTallLeft: { idle: 'idle', moves: [{ clip: 'cover-left' }] },
  coverTallRight: { idle: 'idle', moves: [{ clip: 'cover-right' }] },
  // With a gun that takes both hands, held low across the body.
  crouchReady: { idle: 'crouch-idle', moves: [{ clip: 'sneak' }], upper: 'rifle-idle' },
  coverLeftReady: { idle: 'cover-idle', moves: [{ clip: 'cover-left' }], upper: 'rifle-idle' },
  coverRightReady: { idle: 'cover-idle', moves: [{ clip: 'cover-right' }], upper: 'rifle-idle' },
  coverTallLeftReady: { idle: 'rifle-idle', moves: [{ clip: 'cover-left' }], upper: 'rifle-idle' },
  coverTallRightReady: { idle: 'rifle-idle', moves: [{ clip: 'cover-right' }], upper: 'rifle-idle' },
  drive: { idle: 'drive', moves: [] },
  fall: { idle: 'fall', moves: [] },
} as const satisfies Record<string, Gait>;

export type GaitName = keyof typeof GAITS;

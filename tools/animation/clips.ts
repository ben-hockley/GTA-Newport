/** Which parts of which downloads become the game's clips. Frame numbers count at 30 a second. */

export interface ClipPlan {
  /** Folder in `assets/raw/mixamo/`, or a clip in one of Quaternius' libraries. */
  from: string;
  /** First and last frame to keep. All of them if left out. */
  range?: readonly [first: number, last: number];
  /**
   * `walk`: a cycle that is turned round to begin when the left foot lands, so that all of them stay in step.
   * `blend`: any piece of a long clip; its end is blended into what came before its beginning.
   */
  loop?: 'closed' | 'walk' | 'blend';
  /**
   * What the character's position takes over from the hips. `steady` is a constant speed, `path` is wherever
   * they go, and `turn` is only their turning.
   */
  root?: 'steady' | 'path' | 'turn';
  /** With `path`: degrees to the left that the character has turned by the end. */
  turned?: number;
  /** Degrees by which to turn the whole download, for one that faces the wrong way. */
  face?: number;
  /** Takes the leap out of the hips' height between the marks `leave` and `land`, because the game moves the character. */
  leap?: boolean;
  /** Plays the same turn twice over, for half a circle out of a quarter. */
  twice?: boolean;
  /** Feet are not on the ground, or not all the time, so do not move the hips to put them there. */
  loose?: boolean;
  /** Moments to tell the game about, counted from the start of the download. Footsteps are found automatically. */
  marks?: Readonly<Record<string, number>>;
}

export const MIXAMO: Readonly<Record<string, ClipPlan>> = {
  idle: { from: 'idle', loop: 'closed' },
  'idle-bored': { from: 'idle-bored', loop: 'closed' },
  walk: { from: 'walk', loop: 'walk' },
  run: { from: 'run', loop: 'walk' },
  sprint: { from: 'sprint', loop: 'walk', root: 'steady' },
  sneak: { from: 'sneak', loop: 'walk' },
  'panic-run': { from: 'panic-run', loop: 'walk', root: 'steady' },
  // Both end as a left foot lands. The start leaves out the half second before anything moves.
  'walk-start': { from: 'walk-start', range: [15, 60], root: 'path' },
  'walk-stop': { from: 'walk-stop', range: [0, 66], root: 'path' },
  'turn-left': { from: 'turn-left', root: 'turn', turned: 90 },
  'turn-right': { from: 'turn-right', root: 'turn', turned: -90 },
  'turn-back-left': { from: 'turn-left', root: 'turn', turned: 90, twice: true },
  'turn-back-right': { from: 'turn-right', root: 'turn', turned: -90, twice: true },

  jump: { from: 'jump', range: [6, 34], loose: true, leap: true, marks: { leave: 15, land: 33 } },
  'running-jump': { from: 'running-jump', range: [0, 24], loose: true, leap: true, marks: { leave: 1, land: 21 } },
  fall: { from: 'fall-loop', loop: 'closed', loose: true },
  'land-hard': { from: 'land-hard', range: [3, 60], marks: { land: 3 } },
  'land-roll': { from: 'land-roll', range: [3, 50], root: 'path', loose: true, marks: { land: 3 } },
  vault: { from: 'vault', range: [4, 62], root: 'path', loose: true, marks: { hand: 14, land: 42 } },
  'climb-up': { from: 'climb-up', loop: 'closed', loose: true },
  'ladder-up': { from: 'ladder-up', face: 180, loop: 'closed', loose: true },
  swim: { from: 'swim', loop: 'closed', loose: true },

  'car-enter': { from: 'car-enter', root: 'path', turned: 90, loose: true, marks: { open: 38, seat: 100, close: 133 } },
  'car-exit': { from: 'car-exit', root: 'path', turned: 90, loose: true, marks: { open: 42, stand: 80, close: 150 } },
  drive: { from: 'car-drive', loop: 'closed', loose: true },
  'pull-out': { from: 'car-pull-out', loop: 'closed', root: 'steady' },
  'car-dive': { from: 'car-dive', range: [24, 110], root: 'path', loose: true },

  'cover-enter': { from: 'cover-enter', root: 'path', turned: 180 },
  'cover-exit': { from: 'cover-exit', root: 'path', turned: 180 },
  'cover-idle': { from: 'cover-idle', loop: 'closed' },
  'cover-left': { from: 'cover-move-left', loop: 'closed', root: 'steady' },
  'cover-right': { from: 'cover-move-right', loop: 'closed', root: 'steady', face: 180 },

  'pistol-idle': { from: 'pistol-idle', loop: 'closed' },
  'pistol-walk': { from: 'pistol-walk', loop: 'walk' },
  'pistol-run': { from: 'pistol-run', loop: 'walk' },
  'pistol-reload': { from: 'pistol-reload', range: [6, 104], root: 'steady', marks: { magazineOut: 28, magazineIn: 52, ready: 88 } },
  'rifle-idle': { from: 'rifle-idle', loop: 'closed' },
  'rifle-walk': { from: 'rifle-walk', loop: 'walk', root: 'steady' },
  'rifle-run': { from: 'rifle-run', loop: 'walk' },
  'rifle-aim': { from: 'rifle-fire', range: [0, 0] },
  'rifle-fire': { from: 'rifle-fire', marks: { fire: 0 } },
  'rifle-reload': { from: 'rifle-reload', marks: { magazineOut: 22, magazineIn: 40, ready: 72 } },
  throw: { from: 'throw', range: [14, 84], marks: { release: 58 } },

  'fight-idle': { from: 'fight-idle', loop: 'closed' },
  'punch-left': { from: 'punch-left', range: [3, 42], marks: { hit: 14 } },
  'punch-right': { from: 'punch-right', range: [14, 48], marks: { hit: 32 } },
  kick: { from: 'kick', range: [14, 56], marks: { hit: 35 } },
  'bat-swing': { from: 'bat-swing', range: [18, 72], marks: { hit: 40 } },
  'knife-stab': { from: 'knife-stab', marks: { hit: 23 } },
  block: { from: 'block', range: [28, 66], marks: { block: 37 } },
  'hit-head': { from: 'hit-head' },
  'hit-body': { from: 'hit-body' },
  'hit-shoulder': { from: 'hit-shoulder' },
  stagger: { from: 'stagger', root: 'path', loose: true, marks: { fall: 40 } },
  'knocked-down': { from: 'knocked-down', root: 'path', loose: true, marks: { fall: 36 } },
  'get-up-back': { from: 'get-up-back', range: [0, 70], root: 'path', loose: true },
  'get-up-front': { from: 'get-up-front', range: [20, 200], root: 'path', loose: true },
  'death-front': { from: 'death-front', root: 'path', loose: true, marks: { fall: 66 } },
  'death-back': { from: 'death-back', root: 'path', loose: true, marks: { fall: 28 } },
  dodge: { from: 'dodge', root: 'path', loose: true },

  'phone-talk': { from: 'phone-talk', range: [180, 420], loop: 'blend' },
  'phone-text': { from: 'phone-text', range: [120, 330], loop: 'blend' },
  smoke: { from: 'smoke', range: [30, 330], loop: 'blend' },
  talk: { from: 'talk', loop: 'closed' },
  argue: { from: 'argue', range: [190, 440], loop: 'blend' },
  laugh: { from: 'laugh', range: [20, 200] },
  wave: { from: 'wave', loop: 'closed' },
  point: { from: 'point' },
  cheer: { from: 'cheer', loop: 'closed' },
  'hands-up': { from: 'hands-up', range: [26, 52], loop: 'blend' },
  'sit-down': { from: 'sit-down', range: [8, 67], loose: true },
  sit: { from: 'sit-idle', loop: 'closed', loose: true },
  'stand-up': { from: 'sit-stand', range: [8, 62], loose: true },
  'crawl-back': { from: 'cower', loop: 'closed', root: 'steady', loose: true },
};

/** For what Mixamo's list lacks. */
export const QUATERNIUS: Readonly<Record<string, ClipPlan>> = {
  'crouch-idle': { from: 'Crouch_Idle_Loop', loop: 'closed' },
  'swim-idle': { from: 'Swim_Idle_Loop', loop: 'closed', loose: true },
  'pistol-fire': { from: 'Pistol_Shoot', marks: { fire: 0 } },
  'fold-arms': { from: 'Idle_FoldArms_Loop', loop: 'closed' },
  'lean-rail': { from: 'Idle_Rail_Loop', loop: 'closed' },
  carry: { from: 'Walk_Carry_Loop', loop: 'walk' },
  kneel: { from: 'Fixing_Kneeling', loose: true },
  use: { from: 'Interact', marks: { use: 24 } },
  'pick-up': { from: 'PickUp_Table', marks: { take: 12 } },
  push: { from: 'Push_Loop', loop: 'walk' },
  drink: { from: 'Consume' },
  'sit-talk': { from: 'Sitting_Talking_Loop', loop: 'closed', loose: true },
  dance: { from: 'Dance_Loop', loop: 'closed' },
};

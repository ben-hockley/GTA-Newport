/** Why the game cannot start, and what the player can do about it. */
export class Problem extends Error {
  readonly advice: readonly string[];

  constructor(title: string, advice: readonly string[]) {
    super(title);
    this.advice = advice;
  }
}

/** `known`: the browser has WebGPU, but no graphics card for it. `secure`: whether browsers offer it at this address at all. */
export function noGraphics(known: boolean, secure: boolean): Problem {
  if (!secure) {
    return new Problem('Open the game at localhost', [
      'Browsers allow WebGPU, which the game draws with, only at addresses that begin with http://localhost or https.',
      'On the computer that runs the game, open http://localhost:5173.',
    ]);
  }
  if (!known) {
    return new Problem('This browser has no WebGPU', [
      'The game draws with WebGPU. Open it in Google Chrome or Microsoft Edge on a desktop or laptop.',
      'If this is one of them, update it: open its menu, then Help, then About.',
    ]);
  }
  return new Problem('WebGPU cannot reach the graphics card', [
    'In the browser’s settings, under System, turn on graphics acceleration and restart the browser.',
    'Update the driver of your graphics card, then restart the computer.',
    'Update the browser: open its menu, then Help, then About.',
  ]);
}

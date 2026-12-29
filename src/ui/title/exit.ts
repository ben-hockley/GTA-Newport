/** The way back from a game to the title screen. `src/main.ts` sets it, because it puts the two together. */
export interface Exit {
  /** Whether this game has an autosave. One that tries something out has none. */
  readonly autosaves: boolean;
  /** Leaves the game as it is. Whoever calls it has saved before. */
  leave(): void;
}

/** `way` is undefined where there is no title screen, as on the pages under `/dev/`. */
export const exit: { way: Exit | undefined } = { way: undefined };

/** Why the game would not be saved on the way out, in words for the player. Undefined if it would be. */
export function lossOf(objection: string | undefined, autosaves: boolean, failed: boolean): string | undefined {
  // Before the objection: this game is never saved over the autosave, whatever the police do.
  if (!autosaves) return 'This game does not save by itself.';
  if (objection !== undefined) return objection;
  return failed ? 'The browser could not save.' : undefined;
}

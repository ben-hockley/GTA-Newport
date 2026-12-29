/** Settings in the address that a player may use for good. All others are for trying something out. */
const LASTING: ReadonlySet<string> = new Set(['graphics', 'with', 'without']);

/**
 * Whether the address sets up something to try, such as `?wanted=2` or `?time=21:00`. That game starts afresh, and must
 * not replace the player's own autosave.
 */
export function isTrial(query: URLSearchParams): boolean {
  return [...query.keys()].some((name) => !LASTING.has(name));
}

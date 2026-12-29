/** What a saved game looks like as text, and how one from an older version of the game is brought up to date. */

export type Parts = Readonly<Record<string, unknown>>;

export interface SaveFile {
  /** Milliseconds since 1970. */
  readonly savedAt: number;
  /** By the ids that `saves.add` was given. */
  readonly parts: Parts;
}

/**
 * Goes up only when the meaning of data that is saved already changes. A new part, or a new value in one, needs nothing:
 * `write` does without it.
 */
export const VERSION = 1;

/** Turns the parts of a version into those of the next. */
export type Migrations = Readonly<Record<number, (parts: Parts) => Parts>>;

/** The key is the version that it starts from. Add one whenever `VERSION` goes up, and never change it afterwards. */
export const MIGRATIONS: Migrations = {};

const GAME = 'gta-port-city';

export function encode({ savedAt, parts }: SaveFile, version = VERSION): string {
  return JSON.stringify({ game: GAME, version, savedAt, parts });
}

const isRecord = (data: unknown): data is Record<string, unknown> => typeof data === 'object' && data !== null && !Array.isArray(data);

/** `newer` is from a later version of the game than this one. */
export function decode(text: string, version = VERSION, migrations = MIGRATIONS): SaveFile | 'damaged' | 'newer' {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return 'damaged';
  }
  if (!isRecord(data) || data.game !== GAME) return 'damaged';
  const { version: from, savedAt, parts } = data;
  if (!Number.isInteger(from) || typeof from !== 'number' || from < 1 || !isRecord(parts)) return 'damaged';
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt)) return 'damaged';
  if (from > version) return 'newer';
  let current: Parts = parts;
  for (let step = from; step < version; step++) {
    const migrate = migrations[step];
    if (!migrate) return 'damaged';
    try {
      current = migrate(current);
    } catch {
      return 'damaged';
    }
  }
  return { savedAt, parts: current };
}

/** FNV-1a. Tells whether a text is still what was written. */
export function checksum(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

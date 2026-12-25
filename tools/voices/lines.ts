/** What people say, from `data/barks/`, and how each line is spoken. docs/voices.md explains it. */
import type { Occasion } from '../../src/engine/barks.ts';
import bampy from '../../data/barks/bampy.json' with { type: 'json' };
import gossip from '../../data/barks/gossip.json' with { type: 'json' };
import grafter from '../../data/barks/grafter.json' with { type: 'json' };
import lad from '../../data/barks/lad.json' with { type: 'json' };
import lass from '../../data/barks/lass.json' with { type: 'json' };
import mam from '../../data/barks/mam.json' with { type: 'json' };
import moaner from '../../data/barks/moaner.json' with { type: 'json' };
import nan from '../../data/barks/nan.json' with { type: 'json' };
import list from '../../data/barks/occasions.json' with { type: 'json' };

/** `data/barks/occasions.json` has these for each occasion. */
export interface OccasionRules {
  /** Whoever has something more important to say may interrupt. */
  readonly matters: number;
  /** How often anyone says something about it at all, from 0 to 1. */
  readonly chance: number;
  /** Seconds until anyone else says something about the same thing. */
  readonly rest: number;
  /** Only from the first hour up to the second. */
  readonly hours?: readonly number[];
  /** Shouted. */
  readonly loud?: boolean;
  /** Before the subtitle, instead of who they usually are. */
  readonly speaker?: string;
}

export interface Line {
  readonly text: string;
  /** What a line in Welsh means. */
  readonly english?: string;
  /** Only from the first hour up to the second. */
  readonly hours?: readonly [from: number, to: number];
  /** Only while it rains. */
  readonly rain?: boolean;
  /** Only near one of `data/barks/places.json`. */
  readonly near?: string;
}

export interface Voice {
  /** Before the subtitle. */
  readonly speaker: string;
  readonly woman: boolean;
  /** Who has this voice: roles from `src/engine/people.ts`. */
  readonly roles: readonly string[];
  readonly lines: Readonly<Partial<Record<Occasion, readonly Line[]>>>;
}

interface RawVoice extends Omit<Voice, 'lines'> {
  readonly lines: Readonly<Record<string, readonly unknown[]>>;
}

/** Most lines are nothing but their text. */
function read(raw: RawVoice): Voice {
  return { ...raw, lines: Object.fromEntries(Object.entries(raw.lines).map(([about, lines]) => [about, lines.map((line) => (typeof line === 'string' ? { text: line } : line) as Line)])) };
}

export const OCCASIONS: Readonly<Record<Occasion, OccasionRules>> = list;
export const VOICES = {
  nan: read(nan), bampy: read(bampy), lad: read(lad), lass: read(lass), grafter: read(grafter), mam: read(mam), moaner: read(moaner), gossip: read(gossip),
} as const satisfies Readonly<Record<string, Voice>>;
export type VoiceName = keyof typeof VOICES;
export const VOICE_NAMES = Object.keys(VOICES) as VoiceName[];

/** Where a clip is in its voice's file: first byte, number of bytes, seconds, and what it was made from. */
export type ClipPlace = readonly [start: number, bytes: number, seconds: number, take: string];
/** Clips of each voice by their text. */
export type VoiceIndex = Readonly<Record<string, Readonly<Record<string, ClipPlace>>>>;

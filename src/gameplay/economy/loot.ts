/** The numbers behind money that lies about. No state. */
import type { DamageType } from '../../engine/contracts.ts';
import type { PersonRole } from '../../engine/people.ts';
import { seeded } from '../weapons/random.ts';

/** Seconds that dropped money lies there. */
export const LASTS = 150;
/** Metres along the ground, and up or down, from which the player picks it up. */
export const [REACH, STEP] = [1.15, 1.6];
/** Hours of the game's clock until hidden money is there again, and until a till is worth robbing. */
export const DAY = 24;

/** The share of people who carry money, and how much, in pounds. */
const PURSES: Readonly<Partial<Record<PersonRole, readonly [share: number, least: number, most: number]>>> = {
  student: [0.6, 5, 15],
  pensioner: [0.95, 20, 60],
  police: [0.8, 10, 40],
  armedPolice: [0.8, 15, 50],
};
const USUAL = [0.75, 5, 45] as const;

const HIDDEN = [40, 120] as const;
const TILL = [90, 240] as const;

/** Rounded to a note. */
const between = (random: () => number, [least, most]: readonly [number, number]): number => Math.round((least + random() * (most - least)) / 5) * 5;

/** What someone drops when they die, or 0. The river keeps what is theirs. */
export function purseOf(entity: number, role: PersonRole, cause: DamageType): number {
  if (cause === 'drowning') return 0;
  const random = seeded(entity * 7919 + 40);
  const [share, least, most] = PURSES[role] ?? USUAL;
  return random() < share ? between(random, [least, most]) : 0;
}

/** Always the same for a place. */
export function hiddenIn(id: string): number {
  return between(seeded(hash(id)), HIDDEN);
}

/** What is in a till on this day. */
export function tillOf(id: string, day: number): number {
  return between(seeded(hash(id) + day * 104729), TILL);
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

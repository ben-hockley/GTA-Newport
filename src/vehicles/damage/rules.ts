/** The numbers behind damage. No state. */
import { BURNS_BELOW } from '../../engine/vehicles.ts';
import type { Handling } from '../physics/handling.ts';
import { LOOKS, type LoosePart, type ModelName, OPENING, BUMPERS } from '../visual/catalogue.ts';

export const FULL = 1000;
/** Health below which it smokes, then runs badly under dark smoke, and then burns until it explodes. */
export const STAGES = { smokes: 450, fails: 250, burns: BURNS_BELOW } as const;
/** Points a second that its own fire takes. */
export const BURNING = 14;
/** The blast of an exploding vehicle. */
export const BLAST = { radius: 8, damage: 320 } as const;
/** Changes of speed, in m/s, from which metal gives way and from which the people inside are hurt. */
export const [BUMP, JOLT] = [1.3, 8];

/** Where a vehicle's nose and tail are along z. The body of a trailer is not midway between its axles. */
export const endsOf = ({ size, shift = 0 }: Pick<Handling, 'size' | 'shift'>): readonly [front: number, rear: number] => [shift - size.length / 2, shift + size.length / 2];

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Health lost in a crash that changes its speed by `change` m/s. `along` is from -1 for the nose to 1 for the tail. */
export function crashLoss(change: number, along: number): number {
  if (change <= 2) return 0;
  return (change - 2) ** 1.35 * 9 * (along < -0.45 ? 1.15 : along > 0.45 ? 0.8 : 1);
}

/** Metres that the metal is pushed in. A post goes in deeper than a wall: `across` is the width of what it hit. */
export function dentDepth(change: number, across: number): number {
  if (change <= BUMP) return 0;
  const narrow = 1 + 0.5 * clamp(1 - across / 0.9, 0, 1);
  return 0.62 * (1 - Math.exp(-(change - BUMP) / 13)) * narrow;
}

/** What is left of the power of the engine. */
export function powerAt(health: number): number {
  if (health <= 0) return 0;
  if (health >= STAGES.smokes) return 1;
  if (health <= STAGES.burns) return 0.22;
  return 0.35 + (0.65 * (health - STAGES.burns)) / (STAGES.smokes - STAGES.burns);
}

/** Share of the pull of bent wheels that is felt: none until it smokes, and all of it once the engine fails. */
export function pullAt(health: number): number {
  return clamp((STAGES.smokes - health) / (STAGES.smokes - STAGES.fails), 0, 1);
}

/** What multiplies each kind of harm that is meant for people. */
export const HARSH = { bullet: 0.9, engine: 1.6, melee: 0.35, fire: 3.5, explosion: 7 } as const;

/** Share of a blast that is felt at so many metres. */
export function blastShare(distance: number, radius: number): number {
  return clamp(1 - distance / radius, 0, 1);
}

export interface PartPlace {
  readonly part: LoosePart;
  /** Its middle, roughly. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Every part of a model that can come off, and where it is. */
export function partsOf(model: ModelName, { size, cabin }: Pick<Handling, 'size' | 'cabin'>): PartPlace[] {
  const { joints, bumpers } = LOOKS[model];
  const [side, end] = [size.width / 2, size.length / 2];
  const places: PartPlace[] = BUMPERS.filter((part) => bumpers[part]).map((part) => ({ part, x: 0, y: 0.45, z: part === 'bumper-front' ? -end : end }));
  for (const part of OPENING) {
    const joint = joints[part];
    if (!joint) continue;
    const right = part.endsWith('right') ? 1 : -1;
    const y = cabin.base * 0.65;
    if (part === 'bonnet') places.push({ part, x: 0, y: cabin.base, z: (cabin.front - end) / 2 });
    else if (part === 'boot') places.push({ part, x: 0, y: cabin.base, z: end - 0.15 });
    else if (part.startsWith('door-back')) places.push({ part, x: right * side * 0.5, y: size.height / 2, z: end });
    else if (joint.kind === 'slide') places.push({ part, x: right * side, y: size.height / 2, z: 0.4 });
    else places.push({ part, x: right * side, y, z: joint.at.z + 0.5 });
  }
  return places;
}

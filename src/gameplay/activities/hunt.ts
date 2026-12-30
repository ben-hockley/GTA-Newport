/** One level of the vigilante: those who flee, and how they are caught. */
import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import { police } from '../../engine/police.ts';
import { type Suspect, suspects } from '../../engine/suspects.ts';

/** They drive these, and better ones later. */
const MODELS = ['hatchback', 'saloon', 'estate', 'saloon', 'hot-hatch', 'executive', 'hot-hatch', 'sports'] as const;
/** Metres a second of the first level, and more for each one, up to the most. */
const [TOP, FASTER, MOST] = [17, 1, 29];
/** Metres from the player at which someone gives up who cannot move, how slowly that is, and for how many seconds. */
const [NEAR, STILL, CORNERED] = [11, 1.4, 2.5];
const [ALLOWED, EACH] = [100, 40];

export const suspectsOf = (level: number): number => 1 + (level > 3 ? 1 : 0) + (level > 7 ? 1 : 0);
/** Seconds. */
export const timeOf = (level: number): number => ALLOWED + EACH * suspectsOf(level);
/** Pounds. */
export const rewardOf = (level: number): number => 150 + 100 * level;

interface Quarry {
  readonly suspect: Suspect;
  readonly pardon: (() => void)[];
  /** Whoever drives, once they are known. */
  driver: EntityId | undefined;
  cornered: number;
  caught: boolean;
}

export class Hunt {
  readonly level: number;
  left: number;
  readonly all: number;
  caught = 0;
  readonly #world: World;
  readonly #quarries: Quarry[] = [];

  constructor(world: World, level: number) {
    this.#world = world;
    this.level = level;
    this.left = timeOf(level);
    this.all = suspectsOf(level);
  }

  /** The nearest of those who still flee. */
  nearest({ x, z }: Readonly<Vec3>): Readonly<Vec3> | undefined {
    let [least, best]: [number, Readonly<Vec3> | undefined] = [Infinity, undefined];
    for (const { suspect: { vehicle: { position } }, caught } of this.#quarries) {
      const away = Math.hypot(position.x - x, position.z - z);
      if (caught || away >= least) continue;
      [least, best] = [away, position];
    }
    return best;
  }

  /** Once per fixed step. Returns how many were caught in it. */
  step(dt: number, at: Readonly<Vec3>): number {
    if (this.#quarries.length < this.all) this.#send(at);
    // Nobody can catch those who are not there yet.
    if (this.#quarries.length > 0) this.left = Math.max(0, this.left - dt);
    let caught = 0;
    for (const quarry of this.#quarries) {
      if (quarry.caught) continue;
      const { suspect } = quarry;
      const { vehicle: { position, speed }, person } = suspect;
      if (person && quarry.driver === undefined) {
        quarry.driver = person.entity;
        quarry.pardon.push(police.outlaw(person.entity));
      }
      const held = Math.abs(speed) < STILL && person && Math.hypot(position.x - at.x, position.z - at.z) < NEAR;
      quarry.cornered = held ? quarry.cornered + dt : 0;
      if (!suspect.out && quarry.cornered < CORNERED) continue;
      if (!suspect.out) suspect.yield();
      quarry.caught = true;
      this.#world.detach(suspect.vehicle.entity, 'mapMarker');
      this.caught++;
      caught++;
    }
    return caught;
  }

  #send(near: Readonly<Vec3>): void {
    const { level } = this;
    const model = MODELS[(level - 1 + this.#quarries.length * 3) % MODELS.length] ?? 'saloon';
    const suspect = suspects.send({ model, near, top: Math.min(MOST, TOP + FASTER * level), nerve: Math.min(6, 3.6 + level * 0.2) });
    if (!suspect) return;
    const { vehicle: { entity, position } } = suspect;
    this.#world.attach(entity, 'mapMarker', { kind: 'enemy', label: 'Suspect', position });
    this.#quarries.push({ suspect, pardon: [police.outlaw(entity)], driver: undefined, cornered: 0, caught: false });
  }

  end(): void {
    for (const { suspect, pardon, caught } of this.#quarries) {
      if (!caught) this.#world.detach(suspect.vehicle.entity, 'mapMarker');
      for (const each of pardon) each();
      suspect.release();
    }
    this.#quarries.length = 0;
  }
}

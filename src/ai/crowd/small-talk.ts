/** What people say when nothing happens: they greet the player, and talk about the weather, gulls, rugby and where they are. */
import { barks, type Occasion } from '../../engine/barks.ts';
import type { EntityId } from '../../engine/contracts.ts';
import { police } from '../../engine/police.ts';
import type { Pedestrian } from './pedestrian.ts';
import type { Town } from './town.ts';

/** Seconds between two looks round. */
const LOOK = 0.5;
/** Metres within which someone says hello, and within which anyone is worth listening to. */
const [HELLO, EARSHOT] = [3.6, 10];
/** Metres a second of a player who is in too much of a hurry. */
const HURRY = 3.5;
/** How likely each is to come up. */
const TOPICS: readonly (readonly [Occasion, number])[] = [['place', 5], ['rain', 3], ['chat', 2], ['gulls', 1.5], ['rugby', 1]];

/** Says something about whatever comes to mind. `phone` is one side of a call. */
export function natter(who: EntityId, random: () => number): boolean {
  let left = random() * TOPICS.reduce((sum, [, share]) => sum + share, 0);
  const first = TOPICS.findIndex(([, share]) => (left -= share) <= 0);
  // If there is nothing to say about it here, then about the next thing.
  for (let i = 0; i < TOPICS.length; i++) {
    const [about] = TOPICS[(Math.max(0, first) + i) % TOPICS.length] ?? [];
    if (about && barks.say(who, about)) return true;
  }
  return false;
}

export class SmallTalk {
  readonly #town: Town;
  #sinceLook = 0;
  /** Those who have said hello already. */
  readonly #met = new WeakSet<Pedestrian>();

  constructor(town: Town) {
    this.#town = town;
  }

  step(dt: number, crowd: readonly Pedestrian[]): void {
    if ((this.#sinceLook += dt) < LOOK) return;
    this.#sinceLook = 0;
    const { player, playerWalks, playerVelocity, random } = this.#town;
    // Nobody is in the mood while the police are after someone.
    if (!playerWalks || police.level > 0) return;
    const slow = Math.hypot(playerVelocity.x, playerVelocity.z) < HURRY;
    let [someone, count]: [Pedestrian | undefined, number] = [undefined, 0];
    for (const each of crowd) {
      const far = each.position.distanceTo(player);
      if (far > EARSHOT || !each.idle) continue;
      if (slow && far < HELLO && !this.#met.has(each) && each.faces(player) && barks.say(each.entity, 'greet')) {
        this.#met.add(each);
        each.greet();
        return;
      }
      if (random() * ++count < 1) someone = each;
    }
    if (someone) natter(someone.entity, random);
  }
}

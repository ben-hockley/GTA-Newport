import { actors } from '../../engine/actors.ts';
import type { System, World } from '../../engine/contracts.ts';
import { records } from '../../engine/records.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { sounds } from '../../engine/sounds.ts';
import { gameState } from '../../engine/state.ts';
import { wallet } from '../../engine/wallet.ts';
import { Finds } from './book.ts';
import { type Dragon, dragonAt, DRAGONS } from './dragons.ts';
import { notices } from './notices.ts';
import type { Statues } from './statues.ts';

/** Pounds for each dragon, and for the last one besides. */
export const [EACH, EVERY] = [250, 25_000];

/** Thirty dragons to find on foot. docs/activities.md explains them. */
class Dragons implements System {
  #world: World | undefined;
  readonly #finds = new Finds(DRAGONS.map(({ id }) => id));
  #statues: Statues | undefined;
  #stop: (() => void)[] = [];
  readonly #isThere = ({ id }: Dragon): boolean => !this.#finds.has(id);

  async init(world: World): Promise<void> {
    this.#world = world;
    const finds = this.#finds;
    this.#stop = [
      saves.add('dragons', {
        read: () => finds.saved,
        write: (data) => {
          finds.restore(data);
        },
      }),
      records.add('dragons', () => ({
        title: 'Hidden dragons',
        text: `${String(finds.found)} of ${String(finds.all)} found. One hides near each of these places, where you can walk to it.`,
        rows: DRAGONS.map(({ id, place }) => [place, finds.has(id) ? 'Found' : 'Not yet'] as const),
      })),
    ];
    if (typeof document === 'undefined') return;
    const { Statues } = await import('./statues.ts');
    this.#statues = new Statues(DRAGONS.length);
    world.scene.add(this.#statues.mesh);
  }

  fixedUpdate(): void {
    const player = this.#world && actors.of(this.#world.player);
    if (!player || player.held || gameState.current !== 'playing') return;
    const dragon = dragonAt(player.feet, this.#isThere);
    if (!dragon || !this.#finds.add(dragon.id)) return;
    const { found, all } = this.#finds;
    wallet.earn(EACH);
    sounds.play('church-bells', { volume: 0.35, rate: 2.4 }).stop(1.6);
    notices.say({ about: 'Hidden dragon', title: `${String(found)} of ${String(all)}`, text: `${dragon.place}. You earn £${String(EACH)}.` });
    if (found < all) return;
    wallet.earn(EVERY);
    notices.say({ about: 'Hidden dragons', title: 'Dragon keeper', text: `You found every one of them. You earn £${EVERY.toLocaleString('en-GB')}.`, seconds: 7 });
  }

  update(dt: number): void {
    if (this.#world) this.#statues?.update(dt, DRAGONS, this.#isThere, this.#world.camera.camera.position);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#statues?.dispose();
  }
}

systems.register({ id: 'gameplay/dragons', order: SystemOrder.gameplay + 51, create: () => new Dragons() });

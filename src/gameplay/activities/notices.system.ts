import type { System } from '../../engine/contracts.ts';
import { pace } from '../../engine/pace.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { gameState } from '../../engine/state.ts';
import { notices } from './notices.ts';
import type { NoticeBoard } from './screen/board.ts';

/** Shows the news of the activities. */
class NoticesSystem implements System {
  #board: NoticeBoard | undefined;
  #stop: (() => void) | undefined;

  async init(): Promise<void> {
    this.#stop = gameState.onChange((state) => {
      if (state !== 'playing' && state !== 'paused') notices.clear();
    });
    if (typeof document === 'undefined') return;
    const { NoticeBoard } = await import('./screen/board.ts');
    this.#board = new NoticeBoard();
  }

  update(dt: number): void {
    // Nobody reads slower because the world does.
    notices.step(dt / pace.scale);
    this.#board?.show(gameState.current === 'playing' ? notices.now : undefined);
  }

  dispose(): void {
    this.#stop?.();
    notices.clear();
    this.#board?.dispose();
  }
}

systems.register({ id: 'gameplay/notices', order: SystemOrder.gameplay + 60, create: () => new NoticesSystem() });

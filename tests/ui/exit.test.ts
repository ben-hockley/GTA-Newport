import { afterEach, expect, test } from 'vitest';
import type { CameraRig, CameraView } from '../../src/engine/contracts.ts';
import { type SaveSource, saves } from '../../src/engine/saves.ts';
import { gameState } from '../../src/engine/state.ts';
import { lossOf } from '../../src/ui/title/exit.ts';

afterEach(() => {
  saves.provide(undefined);
});

test('the exit asks only if the game would not be saved', () => {
  expect(lossOf(undefined, true, false)).toBeUndefined();
  expect(lossOf('The police!', true, false)).toBe('The police!');
  expect(lossOf(undefined, true, true)).toContain('could not save');
  expect(lossOf(undefined, false, false)).toContain('does not save by itself');
  expect(lossOf('The police!', false, false)).toContain('does not save by itself');
});

test('the title comes up at once over a new game, or else as soon as the player stands', async () => {
  const { whenStanding } = await import('../../src/ui/title/title-screen.ts');
  const views: CameraView[] = [];
  const camera = { pushView: (view: CameraView) => {
    views.push(view);
    return () => views.pop();
  } } as unknown as CameraRig;
  let objection: string | undefined;
  saves.provide({ get objection() { return objection; } } as SaveSource);
  gameState.set('loading');
  gameState.set('playing');

  let times = 0;
  const count = (): void => { times++; };
  whenStanding({ camera }, count);
  expect(times).toBe(1);
  expect(views).toHaveLength(0);

  objection = 'Not yet';
  whenStanding({ camera }, count);
  views[0]?.update({} as never, 0, 0);
  expect(times).toBe(1);
  objection = undefined;
  views[0]?.update({} as never, 0, 0);
  expect(times).toBe(2);
  expect(views).toHaveLength(0);
});

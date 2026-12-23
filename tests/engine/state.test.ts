import { expect, test, vi } from 'vitest';
import { GameStateMachine } from '../../src/engine/state.ts';

function playing(): GameStateMachine {
  const state = new GameStateMachine();
  state.set('loading');
  state.set('playing');
  return state;
}

test('starts in boot and reaches playing through loading', () => {
  const state = new GameStateMachine();
  expect(state.current).toBe('boot');
  expect(state.set('playing')).toBe(false);
  expect(state.set('loading')).toBe(true);
  expect(state.simulating).toBe(false);
  expect(state.set('playing')).toBe(true);
  expect(state.simulating).toBe(true);
});

test('refuses changes that make no sense and tells nobody', () => {
  const state = playing();
  state.set('dead');
  const handler = vi.fn();
  state.onChange(handler);
  expect(state.set('arrested')).toBe(false);
  expect(state.set('paused')).toBe(false);
  expect(state.current).toBe('dead');
  expect(handler).not.toHaveBeenCalled();
});

test('the world moves but the controls are locked when dead or arrested', () => {
  for (const end of ['dead', 'arrested'] as const) {
    const state = playing();
    expect(state.controlsLocked).toBe(false);
    state.set(end);
    expect(state.simulating).toBe(true);
    expect(state.controlsLocked).toBe(true);
    expect(state.set('playing')).toBe(true);
  }
});

test('tells handlers the new and old state until they unsubscribe', () => {
  const state = playing();
  const handler = vi.fn();
  const unsubscribe = state.onChange(handler);
  state.set('paused');
  expect(handler).toHaveBeenCalledExactlyOnceWith('paused', 'playing');
  unsubscribe();
  state.set('playing');
  expect(handler).toHaveBeenCalledOnce();
});

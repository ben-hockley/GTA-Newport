import { beforeEach, expect, test } from 'vitest';
import { DEFAULT_BINDINGS } from '../../../src/engine/input/bindings.ts';
import { readGamepads, type PadState } from '../../../src/engine/input/gamepad.ts';
import { Input } from '../../../src/engine/input/input.ts';
import { settings } from '../../../src/engine/settings.ts';

const DT = 1 / 60;
let input: Input;

beforeEach(() => {
  input = new Input(DEFAULT_BINDINGS, settings);
});

function step<T>(read: () => T): T {
  input.beginStep();
  const result = read();
  input.endStep();
  return result;
}

interface PadOptions {
  readonly buttons?: Readonly<Record<number, number>>;
  readonly axes?: readonly number[];
  readonly mapping?: string;
}

function pad({ buttons = {}, axes = [0, 0, 0, 0], mapping = 'standard' }: PadOptions): PadState {
  return {
    connected: true,
    mapping,
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: buttons[i] ?? 0 })),
  };
}

test('the keys the issue asks for', () => {
  const keys = {
    ShiftLeft: 'sprint',
    Space: 'jump',
    KeyF: 'enterVehicle',
    Mouse2: 'aim',
    KeyR: 'reload',
    KeyQ: 'cover',
    KeyV: 'changeCamera',
  } as const;
  for (const [key, action] of Object.entries(keys)) {
    input.set(key, 1);
    expect(input.held(action), key).toBe(true);
    input.set(key, 0);
  }
  input.set('Space', 1);
  expect(input.held('handbrake')).toBe(true);
});

test('knows every key it uses, for actions and for axes', () => {
  for (const key of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'Tab']) {
    expect(input.isBound(key), key).toBe(true);
  }
  expect(input.isBound('F5')).toBe(false);
});

test('WASD walks, and opposite keys cancel out', () => {
  input.set('KeyW', 1);
  input.set('KeyA', 1);
  expect(input.axis('moveY')).toBe(1);
  expect(input.axis('moveX')).toBe(-1);
  expect(input.axis('accelerate')).toBe(1);
  expect(input.axis('steer')).toBe(-1);
  input.set('KeyD', 1);
  expect(input.axis('moveX')).toBe(0);
});

test('a press is seen by one frame and one step, even when several steps follow', () => {
  input.set('KeyR', 1);
  input.beginFrame(DT);
  const pressed = (): boolean => input.pressed('reload');
  expect(pressed()).toBe(true);
  expect([step(pressed), step(pressed)]).toEqual([true, false]);
  input.beginFrame(DT);
  expect(pressed()).toBe(false);
  expect(input.held('reload')).toBe(true);
});

test('a press waits for the next step when frames have none', () => {
  input.set('KeyR', 1);
  input.beginFrame(DT);
  input.beginFrame(DT);
  expect(step(() => input.pressed('reload'))).toBe(true);
});

test('a tap shorter than a frame is not lost', () => {
  input.set('Mouse0', 1);
  input.set('Mouse0', 0);
  input.beginFrame(DT);
  expect(input.held('fire')).toBe(true);
  expect(step(() => input.pressed('fire') && input.held('fire') && input.released('fire'))).toBe(
    true,
  );
  input.beginFrame(DT);
  expect(input.held('fire')).toBe(false);
});

test('two controls for one action count as one press', () => {
  input.set('KeyR', 1);
  input.beginFrame(DT);
  input.set('Pad1', 1);
  input.beginFrame(DT);
  expect(input.pressed('reload')).toBe(false);
  input.set('KeyR', 0);
  input.beginFrame(DT);
  expect(input.held('reload')).toBe(true);
  expect(input.released('reload')).toBe(false);
});

test('presses made while paused do nothing afterwards', () => {
  input.set('KeyR', 1);
  input.beginFrame(DT);
  input.skipSteps();
  expect(step(() => input.pressed('reload'))).toBe(false);
});

test('the mouse turns the view once, right and up positive', () => {
  input.look(100, 50);
  input.beginFrame(DT);
  expect(input.axis('lookX')).toBeGreaterThan(0);
  expect(input.axis('lookY')).toBeCloseTo(-input.axis('lookX') / 2);
  input.beginFrame(DT);
  expect(input.axis('lookX')).toBe(0);
});

test('blocking hides input from the game only, and releasing twice is harmless', () => {
  input.set('KeyW', 1);
  const first = input.block();
  const second = input.block();
  first();
  first();
  expect(input.gameplay.axis('moveY')).toBe(0);
  expect(input.axis('moveY')).toBe(1);
  second();
  expect(input.gameplay.axis('moveY')).toBe(1);
});

test('a gamepad can be plugged in and pulled out during play', () => {
  const pressed = pad({ buttons: { 0: 1, 7: 0.6 }, axes: [0, -1, 1, 0] });

  readGamepads([null, null], input);
  input.beginFrame(DT);
  expect(input.held('sprint')).toBe(false);

  readGamepads([null, pressed], input);
  input.beginFrame(DT);
  expect(input.pressed('sprint')).toBe(true);
  expect(input.axis('moveY')).toBe(1);
  expect(input.axis('accelerate')).toBe(0.6);
  expect(input.axis('lookX')).toBeGreaterThan(0);

  readGamepads([null, null], input);
  input.beginFrame(DT);
  expect(input.released('sprint')).toBe(true);
  expect(input.axis('moveY')).toBe(0);
  expect(input.axis('accelerate')).toBe(0);
  expect(input.axis('lookX')).toBe(0);
});

test('a resting gamepad does not disturb the keyboard', () => {
  input.set('KeyW', 1);
  readGamepads([pad({ axes: [0.08, 0.1, 0, 0] })], input);
  expect(input.axis('moveY')).toBe(1);
  expect(input.axis('moveX')).toBe(0);
});

test('gamepads with an unknown layout are ignored', () => {
  readGamepads([pad({ buttons: { 0: 1 }, mapping: '' })], input);
  expect(input.held('sprint')).toBe(false);
});

test('leaving the window lets go of everything', () => {
  input.set('KeyW', 1);
  input.set('Mouse0', 1);
  input.look(10, 10);
  input.beginFrame(DT);
  input.releaseAll();
  input.beginFrame(DT);
  expect(input.axis('moveY')).toBe(0);
  expect(input.held('fire')).toBe(false);
  expect(input.released('fire')).toBe(true);
  expect(input.axis('lookX')).toBe(0);
});

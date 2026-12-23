import type { InputAction, InputAxis, InputState, Settings } from '../contracts.ts';
import type { AxisBinding, Bindings, Control } from './bindings.ts';

/** How far a trigger must be pulled to count as a pressed button. */
const PRESS_POINT = 0.3;
const MOUSE_RADIANS_PER_PIXEL = 0.0022;
/** Turning speed at full stick, in radians per second. */
const STICK_LOOK_X = 3.6;
const STICK_LOOK_Y = 2.4;

/** Presses and releases, kept until the frame or fixed step that should see them. */
class Edges {
  pressed = false;
  released = false;
  #nextPressed = false;
  #nextReleased = false;

  press(): void {
    this.#nextPressed = true;
  }

  release(): void {
    this.#nextReleased = true;
  }

  /** Makes what happened since the last call visible. */
  latch(): void {
    this.pressed = this.#nextPressed;
    this.released = this.#nextReleased;
    this.#nextPressed = false;
    this.#nextReleased = false;
  }
}

class ActionState {
  /** How many of the action's controls are down. */
  down = 0;
  readonly frame = new Edges();
  readonly step = new Edges();
}

/**
 * Turns controls into named actions. Devices call `set` and `look`; the game calls `beginFrame`,
 * `beginStep` and `endStep`.
 *
 * Frames and fixed steps see presses separately. A press made between two frames is seen by one
 * frame and by one step, even if that frame has no step or several.
 */
export class Input implements InputState {
  readonly #settings: Settings;
  readonly #bindings: Bindings;
  readonly #actions = new Map<InputAction, ActionState>();
  readonly #all: readonly ActionState[];
  /** The actions each control triggers. */
  readonly #byControl = new Map<Control, ActionState[]>();
  readonly #values = new Map<Control, number>();
  readonly #bound = new Set<Control>();

  #inStep = false;
  #blocks = 0;
  #mouseX = 0;
  #mouseY = 0;
  #lookX = 0;
  #lookY = 0;

  /**
   * What the game's systems use: the same input, except that nothing is pressed while it is
   * blocked.
   */
  readonly gameplay: InputState = {
    held: (action) => this.#blocks === 0 && this.held(action),
    pressed: (action) => this.#blocks === 0 && this.pressed(action),
    released: (action) => this.#blocks === 0 && this.released(action),
    axis: (axis) => (this.#blocks === 0 ? this.axis(axis) : 0),
  };

  constructor(bindings: Bindings, settings: Settings) {
    this.#bindings = bindings;
    this.#settings = settings;
    for (const [action, controls] of Object.entries(bindings.actions)) {
      const state = new ActionState();
      this.#actions.set(action as InputAction, state);
      for (const control of controls) {
        const states = this.#byControl.get(control);
        if (states) states.push(state);
        else this.#byControl.set(control, [state]);
      }
    }
    this.#all = [...this.#actions.values()];

    for (const control of this.#byControl.keys()) this.#bound.add(control);
    for (const { negative = [], positive = [], stick } of Object.values<AxisBinding>(bindings.axes)) {
      for (const control of [...negative, ...positive]) this.#bound.add(control);
      if (stick !== undefined) this.#bound.add(stick);
    }
  }

  // --- Reading ---------------------------------------------------------------------------------

  /** A tap counts as held for the step or frame that sees it, however short it was. */
  held(action: InputAction): boolean {
    return this.#state(action).down > 0 || this.pressed(action);
  }

  pressed(action: InputAction): boolean {
    return this.#edges(action).pressed;
  }

  released(action: InputAction): boolean {
    return this.#edges(action).released;
  }

  axis(axis: InputAxis): number {
    if (axis === 'lookX') return this.#lookX;
    if (axis === 'lookY') return this.#lookY;
    return this.#combine(this.#bindings.axes[axis]);
  }

  /** Hides input from the game's systems until the returned function is called. */
  block(): () => void {
    this.#blocks++;
    let active = true;
    return () => {
      if (active) this.#blocks--;
      active = false;
    };
  }

  // --- For devices -----------------------------------------------------------------------------

  /** Whether an action or an axis uses this control. */
  isBound(control: Control): boolean {
    return this.#bound.has(control);
  }

  /** `value` is 0 to 1 for buttons and -1 to 1 for sticks. */
  set(control: Control, value: number): void {
    const before = this.#values.get(control) ?? 0;
    if (value === before) return;
    this.#values.set(control, value);

    const wasDown = before >= PRESS_POINT;
    const isDown = value >= PRESS_POINT;
    if (wasDown === isDown) return;
    const states = this.#byControl.get(control);
    if (!states) return;
    for (const state of states) {
      if (isDown) {
        if (state.down++ === 0) {
          state.frame.press();
          state.step.press();
        }
      } else if (--state.down === 0) {
        state.frame.release();
        state.step.release();
      }
    }
  }

  /** Adds mouse movement in pixels, as browsers report it: down is positive. */
  look(x: number, y: number): void {
    this.#mouseX += x;
    this.#mouseY += y;
  }

  /** Lets go of everything, because the page will not hear about it. */
  releaseAll(): void {
    for (const control of this.#values.keys()) this.set(control, 0);
    this.#mouseX = 0;
    this.#mouseY = 0;
  }

  // --- For the game ----------------------------------------------------------------------------

  /** `dt` is the frame time in seconds, also while paused. */
  beginFrame(dt: number): void {
    for (const state of this.#all) state.frame.latch();

    const { lookSensitivity, invertLookY } = this.#settings.controls;
    const { lookX, lookY } = this.#bindings.axes;
    const mouse = MOUSE_RADIANS_PER_PIXEL * lookSensitivity;
    const stick = dt * lookSensitivity;
    this.#lookX = this.#mouseX * mouse + curve(this.#combine(lookX)) * STICK_LOOK_X * stick;
    const up = -this.#mouseY * mouse + curve(this.#combine(lookY)) * STICK_LOOK_Y * stick;
    this.#lookY = invertLookY ? -up : up;
    this.#mouseX = 0;
    this.#mouseY = 0;
  }

  beginStep(): void {
    this.#inStep = true;
    for (const state of this.#all) state.step.latch();
  }

  endStep(): void {
    this.#inStep = false;
  }

  /** Forgets presses that no step has seen, so that those made while paused do nothing later. */
  skipSteps(): void {
    for (const state of this.#all) state.step.latch();
  }

  #state(action: InputAction): ActionState {
    const state = this.#actions.get(action);
    if (!state) throw new Error(`No binding for "${action}"`);
    return state;
  }

  #edges(action: InputAction): Edges {
    const state = this.#state(action);
    return this.#inStep ? state.step : state.frame;
  }

  #combine(binding: AxisBinding): number {
    let value = binding.stick === undefined ? 0 : this.#value(binding.stick);
    if (binding.positive) value += this.#strongest(binding.positive);
    if (binding.negative) value -= this.#strongest(binding.negative);
    return Math.max(-1, Math.min(1, value));
  }

  #strongest(controls: readonly Control[]): number {
    let strongest = 0;
    for (const control of controls) strongest = Math.max(strongest, this.#value(control));
    return strongest;
  }

  #value(control: Control): number {
    return this.#values.get(control) ?? 0;
  }
}

/** Makes small stick movements finer. */
function curve(value: number): number {
  return value * Math.abs(value);
}

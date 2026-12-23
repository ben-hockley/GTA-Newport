import type { InputAction, InputAxis } from '../contracts.ts';

/**
 * Names of controls: a `KeyboardEvent.code`; `Mouse0` left, `Mouse1` middle, `Mouse2` right;
 * `Pad0` to `Pad16` for the buttons of a standard gamepad; and `LeftStickX`, `LeftStickY`,
 * `RightStickX` and `RightStickY`, which run from -1 to 1 with up and right positive.
 */
export type Control = string;

export interface AxisBinding {
  readonly negative?: readonly Control[];
  readonly positive?: readonly Control[];
  /** Controls that go both ways. */
  readonly stick?: Control;
}

export interface Bindings {
  readonly actions: Readonly<Record<InputAction, readonly Control[]>>;
  /** The look axes also always follow the mouse. */
  readonly axes: Readonly<Record<InputAxis, AxisBinding>>;
}

/**
 * GTA V's defaults on PC and on an Xbox controller, with one exception. GTA crouches with Ctrl, but
 * browsers close the tab on Ctrl+W and do not let a page prevent it, so here it is Z.
 */
export const DEFAULT_BINDINGS: Bindings = {
  actions: {
    sprint: ['ShiftLeft', 'Pad0'],
    jump: ['Space', 'Pad2'],
    crouch: ['KeyZ', 'Pad10'],
    cover: ['KeyQ', 'Pad5'],
    interact: ['KeyE', 'Pad15'],
    enterVehicle: ['KeyF', 'Pad3'],
    fire: ['Mouse0', 'Pad7'],
    aim: ['Mouse2', 'Pad6'],
    reload: ['KeyR', 'Pad1'],
    weaponWheel: ['Tab', 'Pad4'],
    handbrake: ['Space', 'Pad5'],
    horn: ['KeyE', 'Pad10'],
    headlights: ['KeyH', 'Pad15'],
    radioWheel: ['KeyQ', 'Pad14'],
    lookBack: ['KeyC', 'Pad11'],
    changeCamera: ['KeyV', 'Pad8'],
    pause: ['Escape', 'KeyP', 'Pad9'],
    map: ['KeyM', 'Pad13'],
  },
  axes: {
    moveX: { negative: ['KeyA'], positive: ['KeyD'], stick: 'LeftStickX' },
    moveY: { negative: ['KeyS'], positive: ['KeyW'], stick: 'LeftStickY' },
    lookX: { stick: 'RightStickX' },
    lookY: { stick: 'RightStickY' },
    steer: { negative: ['KeyA'], positive: ['KeyD'], stick: 'LeftStickX' },
    accelerate: { positive: ['KeyW', 'Pad7'] },
    brake: { positive: ['KeyS', 'Pad6'] },
  },
};

import type { InputAction, InputAxis } from '../../engine/contracts.ts';
import { DEFAULT_BINDINGS, type Control } from '../../engine/input/bindings.ts';
import { add } from '../dom.ts';

const ON_FOOT: readonly (readonly [string, InputAction])[] = [
  ['Sprint', 'sprint'],
  ['Jump', 'jump'],
  ['Crouch', 'crouch'],
  ['Take cover', 'cover'],
  ['Use', 'interact'],
  ['Get in a vehicle', 'enterVehicle'],
];
const DRIVING: readonly (readonly [string, InputAction])[] = [
  ['Handbrake', 'handbrake'],
  ['Horn', 'horn'],
  ['Headlights', 'headlights'],
  ['Radio', 'radioWheel'],
  ['Get out', 'enterVehicle'],
];
const ALWAYS: readonly (readonly [string, InputAction])[] = [
  ['Fire', 'fire'],
  ['Aim', 'aim'],
  ['Reload', 'reload'],
  ['Weapons, and show money and time', 'weaponWheel'],
  ['Look back', 'lookBack'],
  ['Change camera', 'changeCamera'],
  ['Map', 'map'],
  ['Pause', 'pause'],
];

const NAMES: Readonly<Record<Control, string>> = {
  ShiftLeft: 'Left Shift',
  Escape: 'Esc',
  Mouse0: 'Left mouse button',
  Mouse1: 'Middle mouse button',
  Mouse2: 'Right mouse button',
  Pad0: 'A',
  Pad1: 'B',
  Pad2: 'X',
  Pad3: 'Y',
  Pad4: 'LB',
  Pad5: 'RB',
  Pad6: 'LT',
  Pad7: 'RT',
  Pad8: 'View',
  Pad9: 'Menu',
  Pad10: 'Left stick press',
  Pad11: 'Right stick press',
  Pad12: 'D-pad up',
  Pad13: 'D-pad down',
  Pad14: 'D-pad left',
  Pad15: 'D-pad right',
  LeftStickX: 'Left stick',
  LeftStickY: 'Left stick',
  RightStickX: 'Right stick',
  RightStickY: 'Right stick',
};

export function controlName(control: Control): string {
  return NAMES[control] ?? control.replace(/^(Key|Digit)/, '');
}

function isPad(control: Control): boolean {
  return control.startsWith('Pad') || control.includes('Stick');
}

function describe(controls: readonly Control[], pad: boolean): string {
  const names = controls.filter((control) => isPad(control) === pad).map(controlName);
  return [...new Set(names)].join(' or ');
}

/** The controls for one way along an axis, such as `-moveX` for left. */
function ways(...names: (InputAxis | `-${InputAxis}`)[]): Control[] {
  return names.flatMap((name) => {
    const back = name.startsWith('-');
    const axis = DEFAULT_BINDINGS.axes[(back ? name.slice(1) : name) as InputAxis];
    const keys = (back ? axis.negative : axis.positive) ?? [];
    return axis.stick === undefined ? keys : [...keys, axis.stick];
  });
}

/** Every control, straight from the bindings, so that the list is always right. */
export function buildControls(parent: HTMLElement): void {
  const table = (title: string, rows: readonly (readonly [string, readonly Control[]])[]): void => {
    const section = add(parent, 'section');
    add(section, 'h2', '', title);
    const body = add(section, 'table', 'ui-table');
    const head = add(body, 'tr');
    for (const name of ['', 'Keyboard and mouse', 'Gamepad']) add(head, 'th', '', name);
    for (const [label, controls] of rows) {
      const row = add(body, 'tr');
      add(row, 'td', '', label);
      const keys = label === 'Look' ? 'Mouse' : describe(controls, false);
      add(row, 'td', 'ui-key', label === 'Move' || label === 'Steer' ? keys.replaceAll(' or ', ' ') : keys);
      add(row, 'td', 'ui-key', describe(controls, true));
    }
  };
  const actions = (
    list: readonly (readonly [string, InputAction])[],
  ): (readonly [string, readonly Control[]])[] =>
    list.map(([label, action]) => [label, DEFAULT_BINDINGS.actions[action]]);

  table('On foot', [['Move', ways('moveY', '-moveX', '-moveY', 'moveX')], ...actions(ON_FOOT)]);
  table('In a vehicle', [
    ['Steer', ways('-steer', 'steer')],
    ['Accelerate', ways('accelerate')],
    ['Brake and reverse', ways('brake')],
    ...actions(DRIVING),
  ]);
  table('Always', [['Look', ways('lookX', 'lookY')], ...actions(ALWAYS)]);
}

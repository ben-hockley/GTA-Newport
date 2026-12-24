/** Sliders for every number in the handling. */
import type { Handling } from '../../vehicles/physics/handling.ts';

const TITLES: Readonly<Record<string, string>> = {
  centreOfMass: 'Weight', suspension: 'Suspension', tyres: 'Tyres', engine: 'Engine', gearbox: 'Gearbox', brakes: 'Brakes', steering: 'Steering',
};
/** Shapes: they need new colliders, not a slider. */
const FIXED = new Set(['name', 'seats', 'size', 'clearance', 'cabin', 'wheelbase', 'track', 'wheelRadius']);
const OPEN = new Set(['Suspension', 'Tyres', 'Steering']);

type Node = Record<string, unknown>;

/** Numbers that are a part of something go from 0 to 1, others from a third to three times their value. */
function range(key: string, value: number): { min: number; max: number; step: number } {
  if (/share|frontdrive|rollcentre|assist|slide$|bump|rebound|loadsens/i.test(key)) return { min: 0, max: 1, step: 0.01 };
  if (/grip/i.test(key)) return { min: 0.4, max: 1.6, step: 0.01 };
  const max = value * 3 || 1;
  return { min: value / 3, max, step: Number((max / 200).toPrecision(1)) };
}

const words = (key: string): string => key.replace(/([A-Z])/g, ' $1').toLowerCase();

/** Fills `parent` with sliders that write to `handling`, and calls `changed` after each. */
export function showTuning(parent: HTMLElement, handling: Handling, changed: () => void): void {
  parent.replaceChildren();
  const groups = new Map<string, HTMLDetailsElement>();
  const group = (title: string): HTMLDetailsElement => {
    let made = groups.get(title);
    if (!made) {
      made = document.createElement('details');
      made.open = OPEN.has(title);
      made.append(Object.assign(document.createElement('summary'), { textContent: title }));
      groups.set(title, made);
      parent.append(made);
    }
    return made;
  };
  const slider = (title: string, label: string, owner: Node, key: string, value: number, path: string): void => {
    const line = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'range', ...range(path, value), value: String(value) });
    // The browser would round the value to a step, so show the real one.
    const output = Object.assign(document.createElement('output'), { textContent: String(value) });
    input.addEventListener('input', () => {
      owner[key] = Number(input.value);
      output.textContent = input.value;
      changed();
    });
    // The keyboard belongs to the car.
    input.addEventListener('change', () => { input.blur(); });
    line.append(label, input, output);
    group(title).append(line);
  };
  const walk = (node: Node, title: string, path: string): void => {
    for (const [key, value] of Object.entries(node)) {
      if (path === '' && FIXED.has(key)) continue;
      const own = path === '' ? key : `${path}.${key}`;
      const label = words(own.split('.').slice(title === 'General' ? 0 : 1).join(' '));
      if (typeof value === 'number') slider(title, label, node, key, value, own);
      else if (typeof value === 'boolean') {
        const line = document.createElement('label');
        const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: value });
        input.addEventListener('change', () => {
          node[key] = input.checked;
          input.blur();
          changed();
        });
        line.append(label, input);
        group(title).append(line);
      } else if (key !== 'torque' && typeof value === 'object' && value !== null) walk(value as Node, TITLES[key] ?? title, own);
    }
  };
  walk(handling as unknown as Node, 'General', '');
}

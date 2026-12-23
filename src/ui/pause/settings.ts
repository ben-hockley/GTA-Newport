import { settings } from '../../engine/settings.ts';
import { add } from '../dom.ts';

const percent = (value: number): string => `${String(Math.round(value * 100))}%`;

/**
 * The settings that already have an effect. Issue #41 adds the others and keeps them between
 * sessions, in `src/ui/settings/`.
 */
export function buildSettings(parent: HTMLElement): void {
  const section = (title: string): HTMLElement => {
    const created = add(parent, 'section');
    add(created, 'h2', '', title);
    return created;
  };
  const row = (parentSection: HTMLElement, label: string): HTMLLabelElement => {
    const created = add(parentSection, 'label', 'ui-setting');
    add(created, 'span', '', label);
    return created;
  };
  const slider = (
    where: HTMLElement,
    label: string,
    [min, max, step]: readonly [number, number, number],
    value: number,
    change: (value: number) => void,
  ): void => {
    const line = row(where, label);
    const input = add(line, 'input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const shown = add(line, 'output', '', percent(value));
    input.addEventListener('input', () => {
      change(input.valueAsNumber);
      shown.textContent = percent(input.valueAsNumber);
    });
  };
  const toggle = (
    where: HTMLElement,
    label: string,
    value: boolean,
    change: (value: boolean) => void,
  ): void => {
    const line = row(where, label);
    const input = add(line, 'input');
    input.type = 'checkbox';
    input.checked = value;
    const shown = add(line, 'output', '', value ? 'On' : 'Off');
    input.addEventListener('change', () => {
      change(input.checked);
      shown.textContent = input.checked ? 'On' : 'Off';
    });
  };

  const { accessibility, camera, controls } = settings;
  const reading = section('Reading');
  slider(reading, 'Text size', [0.8, 1.6, 0.1], accessibility.textScale, (value) => {
    accessibility.textScale = value;
  });
  toggle(reading, 'Subtitles', accessibility.subtitles, (value) => {
    accessibility.subtitles = value;
  });
  const looking = section('Camera');
  slider(looking, 'Look sensitivity', [0.2, 3, 0.1], controls.lookSensitivity, (value) => {
    controls.lookSensitivity = value;
  });
  toggle(looking, 'Invert up and down', controls.invertLookY, (value) => {
    controls.invertLookY = value;
  });
  slider(looking, 'Camera shake', [0, 1, 0.1], camera.shake, (value) => {
    camera.shake = value;
  });
  add(parent, 'p', 'ui-note', 'Settings go back to these values when you close the game.');
}

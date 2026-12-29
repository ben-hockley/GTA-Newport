/** The list of settings, for the pause screen and the title screen. */
import { add } from '../dom.ts';
import { type Field, SECTIONS } from './fields.ts';
import { preferences } from './preferences.ts';

export function buildSettings(parent: HTMLElement): void {
  /** Shows what is in force, after something else has changed it. */
  const refresh: (() => void)[] = [];
  for (const [title, fields] of SECTIONS) {
    const section = add(parent, 'section');
    add(section, 'h2', '', title);
    for (const field of fields) refresh.push(buildField(section, field));
  }
  const end = add(parent, 'section');
  const buttons = add(end, 'div', 'ui-buttons');
  const reset = add(buttons, 'button', '', 'Put the defaults back');
  reset.type = 'button';
  reset.addEventListener('click', () => {
    preferences.reset();
    for (const each of refresh) each();
  });
  add(end, 'p', 'ui-note', 'Every change counts at once, and is kept for the next time. The defaults leave the quality as it is.');
}

function buildField(section: HTMLElement, field: Field): () => void {
  // A label for one control, but a group for several buttons.
  const line = add(section, field.kind === 'choice' ? 'div' : 'label', 'ui-setting');
  const name = add(line, 'span', '', field.label);
  let refresh: () => void;
  if (field.kind === 'choice') {
    name.id = `ui-setting-${field.id}`;
    const group = add(line, 'div', 'ui-choices');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', name.id);
    const buttons = field.choices.map(([value, label]) => {
      const button = add(group, 'button', '', label);
      button.type = 'button';
      button.addEventListener('click', () => {
        preferences.set(field, value);
        refresh();
      });
      return { value, button };
    });
    refresh = () => {
      const now = preferences.get(field);
      for (const { value, button } of buttons) button.setAttribute('aria-pressed', String(value === now));
    };
  } else {
    const input = add(line, 'input');
    const shown = add(line, 'output');
    if (field.kind === 'number') {
      const [least, most, step] = field.range;
      input.type = 'range';
      input.min = String(least);
      input.max = String(most);
      input.step = String(step);
      input.addEventListener('input', () => {
        preferences.set(field, input.valueAsNumber);
        shown.textContent = field.show(input.valueAsNumber);
      });
      refresh = () => {
        const now = Number(preferences.get(field));
        input.value = String(now);
        shown.textContent = field.show(now);
      };
    } else {
      input.type = 'checkbox';
      input.addEventListener('change', () => {
        preferences.set(field, input.checked);
        refresh();
      });
      refresh = () => {
        input.checked = preferences.get(field) === true;
        shown.textContent = input.checked ? 'On' : 'Off';
      };
    }
  }
  if (field.note) add(line, 'small', 'ui-note', field.note);
  refresh();
  return refresh;
}

import type { InputState } from '../../engine/contracts.ts';
import { clampFrame } from '../../engine/loop.ts';
import { type RecordSection, records } from '../../engine/records.ts';
import { add } from '../dom.ts';
import type { Guide } from '../nav/guide.ts';
import { buildControls } from './controls.ts';
import { MapScreen, type PlayerPlace } from './map-screen.ts';
import { buildSettings } from '../settings/screen.ts';
import { SavesScreen } from './saves.ts';
import type { Stats } from './stats.ts';
import { nextBox } from './steer.ts';

const TABS = ['Map', 'Saves', 'Settings', 'Controls', 'Stats'] as const;
export type Tab = (typeof TABS)[number];

/** How far the stick must move to step through a menu, and how far back before the next step. */
const STEP_AT = 0.6;
const REST_AT = 0.3;

/** The screen shown while the game is paused. */
export class PauseScreen {
  readonly root: HTMLElement;
  readonly map: MapScreen;
  readonly #saves: SavesScreen;
  readonly #stats: Stats;
  readonly #resume: () => void;
  readonly #tabs = new Map<Tab, { button: HTMLButtonElement; panel: HTMLElement }>();
  #tab: Tab = 'Map';
  #time = 0;
  #stickMoved = false;

  constructor(parent: HTMLElement, guide: Guide, stats: Stats, resume: () => void) {
    this.#stats = stats;
    this.#resume = resume;
    this.root = add(parent, 'div', 'ui-pause');
    this.root.hidden = true;
    this.root.tabIndex = -1;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Paused');

    const top = add(this.root, 'div', 'ui-top');
    const list = add(top, 'div', 'ui-tabs');
    list.setAttribute('role', 'tablist');
    const back = add(top, 'button', 'ui-resume', 'Resume');
    back.type = 'button';
    back.addEventListener('click', resume);

    for (const tab of TABS) {
      const button = add(list, 'button', '', tab);
      button.type = 'button';
      button.id = `ui-tab-${tab}`;
      button.setAttribute('role', 'tab');
      button.addEventListener('click', () => {
        this.show(tab);
      });
      const panel = add(this.root, 'div', `ui-panel ui-panel-${tab.toLowerCase()}`);
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id);
      this.#tabs.set(tab, { button, panel });
    }
    list.addEventListener('keydown', (event) => {
      if (event.code === 'ArrowRight') this.#turn(1);
      else if (event.code === 'ArrowLeft') this.#turn(-1);
      else return;
      this.#tabs.get(this.#tab)?.button.focus();
    });

    this.map = new MapScreen(this.#panel('Map'), guide);
    this.#saves = new SavesScreen(this.#panel('Saves'));
    buildSettings(this.#panel('Settings'));
    buildControls(this.#panel('Controls'));

    this.root.addEventListener('keydown', (event) => {
      if (/^F\d+$/.test(event.code)) return;
      if (event.code === 'Escape' || event.code === 'KeyP' || event.code === 'KeyM') {
        // The game listens to these by itself, except while a slider or box has the keyboard.
        if (!(event.target instanceof HTMLInputElement)) return;
        resume();
      }
      // The game would keep Tab and Space from working on the buttons.
      event.stopPropagation();
    });
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(player: PlayerPlace, tab: Tab = this.#tab): void {
    this.root.hidden = false;
    this.#time = performance.now();
    this.map.open(player);
    this.#fillStats();
    this.#saves.open();
    this.show(tab);
    if (tab === 'Map') this.map.focus();
    else this.#tabs.get(tab)?.button.focus();
  }

  close(): void {
    this.root.hidden = true;
  }

  show(tab: Tab): void {
    this.#tab = tab;
    for (const [name, { button, panel }] of this.#tabs) {
      const chosen = name === tab;
      button.setAttribute('aria-selected', String(chosen));
      button.tabIndex = chosen ? 0 : -1;
      panel.hidden = !chosen;
    }
  }

  /** Runs every frame while open. Only a gamepad reaches `input`; the page handles the rest. */
  update(input: InputState): void {
    const now = performance.now();
    const dt = clampFrame((now - this.#time) / 1000);
    this.#time = now;
    if (input.pressed('weaponWheel')) this.#turn(-1);
    if (input.pressed('cover')) this.#turn(1);
    if (input.pressed('reload')) {
      this.#resume();
      return;
    }
    if (this.#tab === 'Map') {
      this.map.update(input, dt);
      if (input.pressed('sprint')) this.map.chooseMiddle();
    } else {
      this.#navigate(input);
    }
  }

  dispose(): void {
    this.map.dispose();
  }

  #panel(tab: Tab): HTMLElement {
    const found = this.#tabs.get(tab);
    if (!found) throw new Error(`No panel for ${tab}`);
    return found.panel;
  }

  #turn(by: number): void {
    const index = TABS.indexOf(this.#tab) + by;
    this.show(TABS[(index + TABS.length) % TABS.length] ?? 'Map');
  }

  /** Left stick: between buttons and settings, and left and right to change a slider. A presses. */
  #navigate(input: InputState): void {
    const x = input.axis('moveX');
    const y = input.axis('moveY');
    const size = Math.max(Math.abs(x), Math.abs(y));
    if (size < REST_AT) this.#stickMoved = false;
    const fields = [...this.#panel(this.#tab).querySelectorAll<HTMLInputElement | HTMLButtonElement>('input:not([hidden]), button:enabled')];
    const index = fields.findIndex((field) => field === document.activeElement);
    const current = fields[index];
    if (input.pressed('sprint') && current && current.type !== 'range') current.click();
    if (size < STEP_AT || this.#stickMoved) return;
    this.#stickMoved = true;
    const upright = Math.abs(y) > Math.abs(x);
    if (!upright && current instanceof HTMLInputElement && current.type === 'range') {
      if (x > 0) current.stepUp();
      else current.stepDown();
      current.dispatchEvent(new Event('input'));
      return;
    }
    if (fields.length === 0) this.#panel(this.#tab).scrollBy(0, -Math.sign(y) * 120);
    const boxes = fields.map((field) => field.getBoundingClientRect());
    fields[nextBox(boxes, index, upright ? 0 : Math.sign(x), upright ? -Math.sign(y) : 0)]?.focus();
  }

  #fillStats(): void {
    const panel = this.#panel('Stats');
    panel.replaceChildren();
    const list = add(panel, 'div', 'ui-stats');
    const show = ({ title, text, rows }: RecordSection): void => {
      const section = add(list, 'section');
      add(section, 'h2', '', title);
      if (text !== undefined) add(section, 'p', '', text);
      const table = add(section, 'table', 'ui-table');
      for (const [label, value] of rows) {
        const row = add(table, 'tr');
        add(row, 'td', '', label);
        add(row, 'td', 'ui-value', value);
      }
    };
    show({ title: 'This game', rows: this.#stats.rows() });
    records.sections().forEach(show);
  }
}

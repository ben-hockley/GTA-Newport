/** Saving, loading and looking after the saved games. */
import { graphics } from '../../engine/graphics.ts';
import { type SavedGame, type SavedGames, saves, type Slot, SLOTS } from '../../engine/saves.ts';
import { add } from '../dom.ts';
import { clock, duration, money } from '../format.ts';
import { areaAt } from '../map/city.ts';
import { exit, lossOf } from '../title/exit.ts';

const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export const slotName = (slot: Slot): string => (slot === 'auto' ? 'Autosave' : `Slot ${String(slot)}`);
export const placeOf = ({ x, z }: SavedGame): string => areaAt(x, z)?.english ?? 'Port City';

const LEAVE = 'You lose what you have done since you last saved.';
const FAILED = 'The browser could not save. Its storage may be full or switched off.';
const REFUSED = {
  damaged: 'That file is not a saved game, or it is damaged.',
  newer: 'That file comes from a newer version of the game. Update the game first.',
  failed: FAILED,
} as const;

export class SavesScreen {
  readonly #message: HTMLElement;
  readonly #rows: HTMLElement;
  readonly #begin: HTMLButtonElement;
  readonly #exit: HTMLButtonElement;
  readonly #file: HTMLInputElement;
  /** The slot that the chosen file goes into. */
  #into: Slot = 1;
  /** The button that waits for a second press. */
  #asked: { button: HTMLButtonElement; label: string; line: HTMLElement; before: string } | undefined;
  /** Counts the times that the list was asked for. Only the last answer is shown. */
  #asking = 0;
  #leaving = false;
  /** The browser could not save on the way out, so the next press asks whether to leave all the same. */
  #unsaved = false;

  constructor(parent: HTMLElement) {
    const section = add(parent, 'section', 'ui-saves');
    this.#rows = add(section, 'div');
    const line = add(section, 'div', 'ui-saves-end');
    const end = add(line, 'div', 'ui-buttons');
    this.#message = add(line, 'p', 'ui-saves-message');
    this.#message.setAttribute('role', 'status');
    this.#begin = this.#button(end, 'New game', () => {
      this.#go((games) => games.begin());
    }, `${LEAVE} The new game soon replaces the autosave.`);
    this.#exit = this.#button(end, 'Exit game', () => void this.#leave(), () => {
      const loss = this.#loss();
      return loss && `${loss} ${LEAVE}`;
    });
    this.#file = add(section, 'input');
    this.#file.type = 'file';
    this.#file.accept = '.json,application/json';
    this.#file.hidden = true;
    this.#file.addEventListener('change', () => {
      const file = this.#file.files?.[0];
      if (file) void this.#import(file);
    });
    add(section, 'p', 'ui-note', 'The game saves over the autosave every two minutes, when you exit the game or close the page, and when you sleep in a safehouse. You load where you stood, on foot. Cars are kept in the lock-up garage only.');
  }

  open(): void {
    this.#leaving = false;
    this.#unsaved = false;
    this.#exit.hidden = exit.way === undefined;
    // Or the gamepad would stop at it.
    this.#exit.disabled = this.#exit.hidden;
    this.#message.textContent = saves.games?.objection ?? '';
    void this.#refresh();
  }

  async #refresh(focus?: string): Promise<void> {
    const asking = ++this.#asking;
    const list = (await saves.games?.list()) ?? [];
    if (asking !== this.#asking) return;
    this.#asked = undefined;
    this.#rows.replaceChildren();
    for (const slot of SLOTS) this.#row(slot, list.find((game) => game.slot === slot));
    if (focus !== undefined) this.#rows.querySelector<HTMLElement>(`[data-id="${focus}"]`)?.focus();
  }

  #row(slot: Slot, game: SavedGame | undefined): void {
    const row = add(this.#rows, 'div', 'ui-save');
    const about = add(row, 'div', 'ui-save-about');
    add(about, 'h2', '', slotName(slot));
    let line: HTMLElement;
    if (game) {
      add(about, 'p', '', `${placeOf(game)}, ${money(game.money)}`);
      line = add(about, 'p', 'ui-note', `Day ${String(game.day + 1)}, ${clock(game.hours)}. Played for ${duration(game.seconds)}. Saved on ${date.format(game.savedAt)}.`);
    } else line = add(about, 'p', 'ui-note', slot === 'auto' ? 'Nothing yet' : 'Empty');

    const buttons = add(row, 'div', 'ui-buttons');
    const name = slotName(slot);
    const button = (label: string, act: () => void, ask?: string, look = ''): HTMLButtonElement => {
      const created = this.#button(buttons, label, act, ask, line);
      if (look) created.classList.add(look);
      created.dataset.id = `${label}-${String(slot)}`;
      created.setAttribute('aria-label', `${label}: ${name}`);
      return created;
    };
    if (game) {
      button('Load', () => {
        this.#go((games) => games.load(slot));
      }, LEAVE, 'ui-main');
    }
    if (slot !== 'auto') {
      button('Save', () => void this.#save(slot), game && `This replaces the game in ${name.toLowerCase()}.`).disabled = saves.games?.objection !== undefined;
    }
    if (game) button('Export', () => void this.#export(slot, game), undefined, 'ui-less');
    if (slot !== 'auto') {
      button('Import', () => {
        this.#into = slot;
        // Or choosing the same file again would do nothing.
        this.#file.value = '';
        this.#file.click();
      }, game && `This replaces the game in ${name.toLowerCase()}.`, 'ui-less');
    }
    if (game) button('Delete', () => void this.#remove(slot), `This deletes ${slot === 'auto' ? 'the autosave' : name.toLowerCase()} for good.`, 'ui-less');
  }

  /** With `ask`, it needs a second press. Until then `line` says what will happen. A function decides at each press. */
  #button(parent: HTMLElement, label: string, act: () => void, ask?: string | (() => string | undefined), line = this.#message): HTMLButtonElement {
    const button = add(parent, 'button', '', label);
    button.type = 'button';
    button.addEventListener('click', () => {
      const sure = this.#asked?.button === button;
      this.#calm();
      const warning = typeof ask === 'function' ? ask() : ask;
      if (warning === undefined || sure) {
        act();
        return;
      }
      this.#asked = { button, label, line, before: line === this.#message ? '' : line.textContent };
      button.textContent = `${label}?`;
      line.textContent = warning;
      line.classList.add('ui-warns');
      button.classList.add('ui-asks');
    });
    button.addEventListener('blur', () => {
      if (this.#asked?.button === button) this.#calm();
    });
    return button;
  }

  #calm(): void {
    if (!this.#asked) return;
    const { button, label, line, before } = this.#asked;
    this.#asked = undefined;
    line.textContent = before;
    line.classList.remove('ui-warns');
    button.textContent = label;
    button.classList.remove('ui-asks');
  }

  // --- What the buttons do ------------------------------------------------------------------------

  /** Into another game. The pause ends by itself. */
  #go(enter: (games: SavedGames) => Promise<unknown>): void {
    const { games } = saves;
    if (!games) return;
    // While the click still counts, or the browser refuses.
    graphics.renderer.domElement.requestPointerLock().catch(() => undefined);
    const failed = (): void => {
      // The pause goes on, and needs the mouse.
      document.exitPointerLock();
      this.#say('That game could not be loaded.');
    };
    enter(games).then((entered) => {
      if (entered === false) failed();
    }, (error: unknown) => {
      console.error(error);
      failed();
    });
  }

  #loss(): string | undefined {
    return lossOf(saves.games?.objection, exit.way?.autosaves ?? false, this.#unsaved);
  }

  /** To the title screen, where Continue goes on from here. */
  async #leave(): Promise<void> {
    if (this.#leaving) return;
    this.#leaving = true;
    if (this.#loss() === undefined && !(await saves.games?.save('auto'))) {
      this.#leaving = false;
      this.#unsaved = true;
      this.#say(FAILED);
      return;
    }
    exit.way?.leave();
  }

  async #save(slot: Slot): Promise<void> {
    const saved = (await saves.games?.save(slot)) ?? false;
    this.#say(saved ? `Saved in ${slotName(slot).toLowerCase()}.` : (saves.games?.objection ?? FAILED));
    await this.#refresh(`Save-${String(slot)}`);
  }

  async #export(slot: Slot, { savedAt }: SavedGame): Promise<void> {
    const text = await saves.games?.exportFile(slot);
    if (text === undefined) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = `port-city-${new Date(savedAt).toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    this.#say('The file is with your downloads.');
  }

  async #import(file: File): Promise<void> {
    const slot = this.#into;
    const result = await saves.games?.importFile(await file.text(), slot);
    if (!result) return;
    this.#say(result === 'done' ? `The file is in ${slotName(slot).toLowerCase()}. Load it to play it.` : REFUSED[result]);
    await this.#refresh(`${result === 'done' ? 'Load' : 'Import'}-${String(slot)}`);
  }

  async #remove(slot: Slot): Promise<void> {
    try {
      await saves.games?.remove(slot);
      this.#say(`${slotName(slot)} is empty now.`);
    } catch (error) {
      console.error(error);
      this.#say('The browser could not delete it.');
    }
    await this.#refresh(`Save-${String(slot)}`);
    if (slot === 'auto') this.#begin.focus();
  }

  #say(text: string): void {
    this.#message.textContent = text;
  }
}

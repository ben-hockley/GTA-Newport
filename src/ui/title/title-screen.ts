/**
 * The first screen of the game: the logo, the menu, and the city behind them.
 *
 * The city is the real game, in the state `dead`: the world goes on and the player can do nothing. That also keeps the
 * autosave from being replaced, because nobody can save while they are out cold.
 */
import type { World } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { type SavedGame, type SavedGames, saves } from '../../engine/saves.ts';
import { settings } from '../../engine/settings.ts';
import { gameState } from '../../engine/state.ts';
import { add } from '../dom.ts';
import { clock, duration, money } from '../format.ts';
import { placeOf, slotName } from '../pause/saves.ts';
import { nextBox } from '../pause/steer.ts';
import { buildSettings } from '../settings/screen.ts';
import { Hush } from './hush.ts';
import logo from './logo.webp';
import { MenuPad, type PadMove } from './pad.ts';
import { Show, type Stage } from './show.ts';
import './title.css';

type Control = HTMLButtonElement | HTMLInputElement;

const KEYS: Readonly<Record<string, PadMove>> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Escape: 'back',
};
/** Seconds until the picture is dark. As in title.css. */
const DARK_MS = 800;

const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const nextFrame = (): Promise<unknown> => new Promise(requestAnimationFrame);

export class TitleScreen {
  readonly #root: HTMLElement;
  readonly #menu: HTMLElement;
  readonly #panel: HTMLElement;
  readonly #message: HTMLElement;
  readonly #pad = new MenuPad();
  readonly #hush = new Hush(settings.audio);
  readonly #keys = new AbortController();
  readonly #stage: Stage;
  #show: Show;
  readonly #onStart: () => void;
  #games: readonly SavedGame[] = [];
  /** The button of the menu that opened the panel. */
  #opener: string | undefined;
  #textScale = 0;
  #leaving = false;
  #done = false;

  /** Call it once the player stands in the street: see `whenStanding`. `onStart` is called when a game is on screen. */
  constructor(stage: Stage, onStart: () => void) {
    this.#onStart = onStart;
    this.#stage = stage;
    const root = add(document.body, 'div', 'ui title title-dark');
    this.#root = root;
    add(root, 'div', 'title-veil');
    add(root, 'div', 'title-shade');
    const side = add(root, 'main', 'title-side');
    const picture = add(add(side, 'h1'), 'img', 'title-logo');
    picture.src = logo;
    picture.alt = 'Grand Theft Auto Port City';
    this.#menu = add(side, 'nav', 'title-menu');
    this.#menu.setAttribute('aria-label', 'Main menu');
    this.#message = add(side, 'p', 'title-message');
    this.#message.setAttribute('role', 'status');
    this.#panel = add(root, 'section', 'title-panel');
    this.#panel.hidden = true;

    this.#show = this.#createShow();
    // Before anything of the game hears of a key, which would keep it from the buttons.
    window.addEventListener('keydown', (event) => {
      this.#key(event);
    }, { capture: true, signal: this.#keys.signal });
    // After a click beside the buttons, the keyboard must still reach them.
    root.addEventListener('mousedown', (event) => {
      if (!(event.target instanceof Element && event.target.closest('button, input, label'))) event.preventDefault();
    });
    gameState.set('dead');
    this.#frame();
  }

  #createShow(): Show {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return new Show(this.#stage, (dark) => this.#root.classList.toggle('title-dark', dark), still);
  }

  /** Resolves when there is something to see. */
  async open(): Promise<void> {
    const [games] = await Promise.all([saves.games?.list(), this.#show.start()]);
    this.#games = games ?? [];
    this.#fillMenu();
    this.#menu.querySelector('button')?.focus();
  }

  // --- The menu ------------------------------------------------------------------------------------

  #fillMenu(): void {
    this.#menu.replaceChildren();
    const [latest] = this.#games;
    if (latest) {
      this.#entry('Continue', () => {
        this.#go((games) => games.load(latest.slot));
      }, `${placeOf(latest)}. Day ${String(latest.day + 1)}, ${clock(latest.hours)}`);
      this.#entry('Load game', () => {
        this.#open('Load game', (parent) => {
          this.#fillGames(parent);
        });
      });
    }
    this.#newGame();
    this.#entry('Settings', () => {
      this.#open('Settings', (parent) => {
        // It shows the volume that the player has set, and not that of this screen.
        this.#hush.release();
        const list = add(parent, 'div', 'ui-panel ui-panel-settings');
        buildSettings(list);
        this.#hush.hold();
      });
    });
  }

  #entry(label: string, act: () => void, note = ''): HTMLButtonElement {
    const button = add(this.#menu, 'button');
    button.type = 'button';
    button.dataset.entry = label;
    add(button, 'span', 'title-label', label);
    add(button, 'span', 'title-note', note).hidden = note === '';
    button.addEventListener('click', act);
    return button;
  }

  /** Needs a second press if there is an autosave to lose. */
  #newGame(): void {
    const auto = this.#games.some(({ slot }) => slot === 'auto');
    let asked = false;
    const say = (label: string, text: string): void => {
      const [title, note] = button.querySelectorAll('span');
      if (!title || !note) return;
      title.textContent = label;
      note.textContent = text;
      note.hidden = text === '';
      button.classList.toggle('title-asks', asked);
    };
    const button = this.#entry('New game', () => {
      if (auto && !asked) {
        asked = true;
        say('New game?', 'It soon replaces the autosave. Press again to begin.');
        return;
      }
      this.#go(async (games) => {
        await games.begin();
        return true;
      });
    });
    button.addEventListener('blur', () => {
      if (!asked || this.#leaving) return;
      asked = false;
      say('New game', '');
    });
  }

  #open(title: string, fill: (parent: HTMLElement) => void): void {
    this.#opener = title;
    const panel = this.#panel;
    const top = add(panel, 'div', 'title-top');
    add(top, 'h2', '', title);
    const back = add(top, 'button', 'title-back', 'Back');
    back.type = 'button';
    back.addEventListener('click', () => {
      this.#close();
    });
    // The parts of the pause screen look as they do there.
    const body = add(panel, 'div', 'ui-pause title-body');
    fill(body);
    panel.setAttribute('aria-label', title);
    panel.hidden = false;
    this.#menu.hidden = true;
    (body.querySelector<HTMLElement>('button, input') ?? back).focus();
  }

  #close(): void {
    if (this.#panel.hidden) return;
    this.#panel.hidden = true;
    this.#panel.replaceChildren();
    this.#menu.hidden = false;
    this.#menu.querySelector<HTMLElement>(`[data-entry="${this.#opener ?? ''}"]`)?.focus();
  }

  #fillGames(parent: HTMLElement): void {
    const list = add(parent, 'div', 'title-games');
    for (const game of this.#games) {
      const row = add(list, 'button', 'title-game');
      row.type = 'button';
      row.dataset.slot = String(game.slot);
      add(row, 'span', 'title-slot', slotName(game.slot));
      add(row, 'span', 'title-place', `${placeOf(game)}, ${money(game.money)}`);
      add(row, 'span', 'title-when', `Day ${String(game.day + 1)}, ${clock(game.hours)}. Played for ${duration(game.seconds)}. Saved on ${date.format(game.savedAt)}.`);
      row.addEventListener('click', () => {
        this.#go((games) => games.load(game.slot));
      });
    }
  }

  // --- Into the game -------------------------------------------------------------------------------

  #go(enter: (games: SavedGames) => Promise<boolean>): void {
    const { games } = saves;
    if (this.#leaving || !games) return;
    this.#leaving = true;
    this.#message.textContent = '';
    this.#root.classList.add('title-leaving');
    this.#enter(games, enter).then((entered) => {
      if (entered) this.#leave();
      else this.#stay();
    }, (error: unknown) => {
      console.error(error);
      this.#stay();
    });
  }

  async #enter(games: SavedGames, enter: (games: SavedGames) => Promise<boolean>): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, DARK_MS));
    await this.#show.stop();
    // Frames are drawn only while the page can be seen. If it were hidden, the pause would save over the autosave.
    await nextFrame();
    // A game can be entered from the pause, in which no time passes until it is read, and so nothing is saved.
    gameState.set('playing');
    gameState.set('paused');
    // While the click still counts, or the browser refuses.
    graphics.renderer.domElement.requestPointerLock().catch(() => undefined);
    return enter(games);
  }

  #leave(): void {
    this.#done = true;
    this.#keys.abort();
    this.#hush.release();
    refreshPauseSettings();
    this.#root.classList.add('title-done');
    this.#root.inert = true;
    setTimeout(() => {
      this.#root.remove();
    }, DARK_MS);
    this.#onStart();
  }

  /** That game could not be loaded. */
  #stay(): void {
    document.exitPointerLock();
    if (gameState.current === 'paused') gameState.set('playing');
    gameState.set('dead');
    this.#leaving = false;
    this.#close();
    this.#root.classList.add('title-dark');
    this.#show = this.#createShow();
    void this.#show.start();
    this.#root.classList.remove('title-leaving');
    this.#message.textContent = 'That game could not be loaded. Try another one.';
    this.#menu.querySelector('button')?.focus();
  }

  // --- Every frame ---------------------------------------------------------------------------------

  readonly #frame = (): void => {
    if (this.#done) return;
    requestAnimationFrame(this.#frame);
    this.#hush.hold();
    const { textScale } = settings.accessibility;
    if (textScale !== this.#textScale) {
      this.#textScale = textScale;
      this.#root.style.setProperty('--text-scale', String(textScale));
    }
    if (this.#leaving) return;
    // The player was run over while they waited, and is on their feet again.
    if (gameState.current === 'playing') gameState.set('dead');
    const move = this.#pad.read(navigator.getGamepads(), performance.now());
    if (move) this.#move(move);
  };

  // --- Keyboard and gamepad ------------------------------------------------------------------------

  #key(event: KeyboardEvent): void {
    // The browser's own keys, and the performance figures.
    if (event.ctrlKey || event.metaKey || event.altKey || (/^F\d+$/.test(event.code) && event.code !== 'F4')) return;
    event.stopPropagation();
    const move = KEYS[event.code];
    if (!move) return;
    // Left and right move a slider by themselves.
    if ((move === 'left' || move === 'right') && isSlider(document.activeElement)) return;
    event.preventDefault();
    this.#move(move);
  }

  #move(move: PadMove): void {
    if (this.#leaving) return;
    if (move === 'back') {
      this.#close();
      return;
    }
    const controls = [...this.#root.querySelectorAll<Control>('button, input')].filter((each) => each.offsetParent !== null);
    const index = controls.findIndex((each) => each === document.activeElement);
    const current = controls[index];
    if (move === 'accept') {
      if (current && !isSlider(current)) current.click();
      else if (!current) controls[0]?.focus();
      return;
    }
    const [x, y] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[move] as [number, number];
    if (x !== 0 && isSlider(current)) {
      if (x > 0) current.stepUp();
      else current.stepDown();
      current.dispatchEvent(new Event('input'));
      return;
    }
    controls[nextBox(controls.map((each) => each.getBoundingClientRect()), index, x, y)]?.focus();
  }
}

const isSlider = (element: Element | null | undefined): element is HTMLInputElement => element instanceof HTMLInputElement && element.type === 'range';

/** The pause screen's list was made when the game started, and does not know what has been changed here since. */
function refreshPauseSettings(): void {
  const panel = document.querySelector<HTMLElement>('.ui:not(.title) .ui-panel-settings');
  if (!panel) return;
  panel.replaceChildren();
  buildSettings(panel);
}

/**
 * Calls `then` as soon as the player stands in the street, which may be at once: from then on there is a new game to go
 * back to, and before the next frame the page could be hidden, which would save it over the autosave.
 */
export function whenStanding({ camera }: Pick<World, 'camera'>, then: () => void): void {
  const stands = (): boolean => gameState.current === 'playing' && saves.games !== undefined && saves.games.objection === undefined;
  if (stands()) {
    then();
    return;
  }
  const pop = camera.pushView({
    update: () => {
      // Came back to a page that was hidden while it was loading.
      if (gameState.current === 'paused' && !document.hidden) gameState.set('playing');
      if (!stands()) return;
      pop();
      then();
    },
  });
}

import type { System, World } from '../../engine/contracts.ts';
import { police } from '../../engine/police.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type ImportResult, type SavedGame, saves, type SaveSource, type Slot } from '../../engine/saves.ts';
import { gameState } from '../../engine/state.ts';
import type { DeathScreen } from '../health/respawn.ts';
import { isTrial } from './address.ts';
import type { Parts } from './format.ts';
import { Journey } from './journey.ts';
import { SaveLibrary } from './library.ts';
import { type Place, placeOf, readPlace } from './place.ts';
import { DatabaseShelf } from './shelf.ts';

/** Seconds between two autosaves, and until the next try if the player cannot save. */
const [EVERY, AGAIN] = [120, 5];
/** Steps between two looks at where the player is. */
const LOOK = 20;
const SILENT: DeathScreen = { words: () => undefined, dark: () => undefined, clear: () => undefined };

/** Saves the game and brings it back. docs/saves.md explains it. */
class Saving implements System, SaveSource {
  #world: World | undefined;
  readonly #library = new SaveLibrary(new DatabaseShelf());
  #screen = SILENT;
  #journey: Journey | undefined;
  /** The last place where the player could stand. */
  #place: Place | undefined;
  /** How everything was when the player first stood in the street: a new game. */
  #fresh: { readonly place: Place; readonly parts: Parts } | undefined;
  /** Called as soon as there is one. */
  #onFresh: (() => void)[] = [];
  #steps = 0;
  #left = EVERY;
  #autosaves = false;
  /** The last autosave did not work, perhaps because the disk is full. */
  #failed = false;
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    if (typeof document === 'undefined') return;
    this.#autosaves = !isTrial(new URLSearchParams(window.location.search));
    const { DeathOverlay } = await import('../health/screen.ts');
    const screen = new DeathOverlay();
    this.#screen = screen;
    saves.provide(this);
    this.#stop = [
      () => {
        saves.provide(undefined);
        screen.dispose();
      },
      gameState.onChange((state) => {
        // Not at every pause: whoever wants the last autosave back opens the pause screen first.
        if (state === 'paused' && document.hidden) this.autosave();
      }),
    ];
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    if (!world) return;
    if (this.#steps++ % LOOK === 0 && !this.#journey) this.#look(world);
    this.#journey?.step(dt);
    if (this.#journey || (this.#left -= dt) > 0) return;
    this.#left = this.autosave() ? EVERY : AGAIN;
  }

  dispose(): void {
    this.#journey?.end();
    for (const stop of this.#stop) stop();
  }

  #look(world: World): void {
    const place = gameState.current === 'playing' ? placeOf(world) : undefined;
    if (!place) return;
    this.#place = place;
    if (this.#fresh) return;
    this.#fresh = { place, parts: this.#read() };
    for (const tell of this.#onFresh.splice(0)) tell();
  }

  #read(): Parts {
    // Copied, because some parts hand out what they go on using.
    return structuredClone(Object.fromEntries([...saves.parts].map(([id, part]) => [id, part.read()])));
  }

  // --- For the screens --------------------------------------------------------------------------

  get objection(): string | undefined {
    if (this.#journey || !this.#place) return 'You can save once the game has loaded.';
    if (police.level > 0) return 'You cannot save while the police are after you.';
    if (gameState.current !== 'playing' && gameState.current !== 'paused') return 'You cannot save right now.';
    return undefined;
  }

  autosave(): boolean {
    if (!this.#autosaves || this.objection !== undefined) return false;
    const worked = !this.#failed;
    void this.save('auto').then((saved) => {
      this.#failed = !saved;
    });
    return worked;
  }

  async save(slot: Slot): Promise<boolean> {
    if (this.objection !== undefined) return false;
    try {
      await this.#library.write(slot, { savedAt: Date.now(), parts: { ...this.#read(), player: this.#place } });
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  async list(): Promise<SavedGame[]> {
    try {
      return await this.#library.list();
    } catch (error) {
      // Private windows of some browsers keep nothing.
      console.error(error);
      return [];
    }
  }

  async load(slot: Slot): Promise<boolean> {
    const file = await this.#library.read(slot);
    return file !== undefined && this.#enter(file.parts);
  }

  async begin(): Promise<void> {
    await this.#enter({});
  }

  remove(slot: Slot): Promise<void> {
    return this.#library.remove(slot);
  }

  exportFile(slot: Slot): Promise<string | undefined> {
    return this.#library.exportFile(slot);
  }

  async importFile(text: string, slot: Slot): Promise<ImportResult> {
    try {
      return await this.#library.importFile(text, slot);
    } catch (error) {
      console.error(error);
      return 'failed';
    }
  }

  /** Whatever the save does not have is as in a new game. */
  async #enter(parts: Parts): Promise<boolean> {
    if (!this.#fresh) {
      await new Promise<void>((resolve) => {
        this.#onFresh.push(resolve);
      });
    }
    const [world, fresh] = [this.#world, this.#fresh];
    if (!world || !fresh || this.#journey || gameState.controlsLocked) return false;
    // Tells everyone that what they were in the middle of is over.
    if (!gameState.set('loading')) return false;
    gameState.set('playing');
    const place = readPlace(parts.player) ?? fresh.place;
    await new Promise<void>((resolve) => {
      this.#journey = new Journey(world, this.#screen, place, { ...fresh.parts, ...parts }, () => {
        this.#journey = undefined;
        this.#place = place;
        this.#left = EVERY;
        resolve();
      });
    });
    return true;
  }
}

// After everything in `gameplay`, whose results it saves.
systems.register({ id: 'gameplay/save', order: SystemOrder.gameplay + 50, create: () => new Saving() });

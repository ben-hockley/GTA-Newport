/** From one game to another: the picture goes dark, everything changes, and it comes back once the streets are there. */
import { actors } from '../../engine/actors.ts';
import type { EntityId, World } from '../../engine/contracts.ts';
import { menus } from '../../engine/menus.ts';
import { police } from '../../engine/police.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { saves } from '../../engine/saves.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { vehicles } from '../../engine/vehicles.ts';
import type { DeathScreen } from '../health/respawn.ts';
import type { Parts } from './format.ts';
import { type Place, standsAt } from './place.ts';

/** Seconds until it is quite dark. */
const DARK = 0.65;
/** If the streets take this many seconds to load, something is wrong, and it is better to play on. */
const PATIENCE = 20;

export class Journey {
  readonly #world: World;
  readonly #screen: DeathScreen;
  readonly #place: Place;
  readonly #parts: Parts;
  readonly #onEnd: () => void;
  readonly #thaw = menus.freeze();
  #time = 0;
  #moved = false;
  /** Everything around the place is there. */
  #prepared = false;
  /** Put down again since then: the ground may have come after the player did. */
  #settled = false;

  constructor(world: World, screen: DeathScreen, place: Place, parts: Parts, onEnd: () => void) {
    this.#world = world;
    this.#screen = screen;
    this.#place = place;
    this.#parts = parts;
    this.#onEnd = onEnd;
    screen.words('', '');
    screen.dark();
  }

  /** Once per fixed step. */
  step(dt: number): void {
    this.#time += dt;
    if (!this.#moved) {
      if (this.#time < DARK) return;
      this.#moved = true;
      this.#time = 0;
      this.#move();
      return;
    }
    if (this.#prepared && !this.#settled) {
      this.#settled = true;
      teleportPlayer(this.#place);
      return;
    }
    if ((this.#settled && standsAt(this.#world, this.#place)) || this.#time > PATIENCE) this.end();
  }

  end(): void {
    this.#thaw();
    this.#screen.clear();
    this.#onEnd();
  }

  #move(): void {
    const { player } = this.#world;
    const landing = { feet: this.#place, heading: this.#place.heading };
    // Whoever sits in a vehicle has its transform. It belongs to the game that they leave, and may stand where they arrive.
    const transform = this.#world.get(player, 'transform');
    const vehicle = transform && 'entity' in transform ? vehicles.of(transform.entity as EntityId) : undefined;
    vehicles.eject();
    if (vehicle?.occupants.every((occupant) => occupant === null)) vehicles.remove(vehicle.entity);
    ragdolls.release(player, landing);
    const actor = actors.of(player);
    if (actor && !actor.held) {
      // Whoever is let go faces the way they are told.
      actor.hold();
      actor.release(landing);
    }
    police.clear();
    for (const [id, part] of saves.parts) {
      try {
        part.write(this.#parts[id]);
      } catch (error) {
        // The rest of the game is worth having without it.
        console.error(`"${id}" could not be loaded`, error);
      }
    }
    teleportPlayer(this.#place);
    actor?.view?.look(this.#place.heading, 0);
    const ready = (): void => {
      this.#prepared = true;
    };
    saves.prepare(this.#place.x, this.#place.z).then(ready, (error: unknown) => {
      console.error(error);
      ready();
    });
  }
}

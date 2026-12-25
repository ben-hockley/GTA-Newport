/** From the player's death to standing outside again. */
import { Vector3 } from 'three/webgpu';
import type { DamageType, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { gameState } from '../../engine/state.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { wallet } from '../../engine/wallet.ts';
import type { Vitals } from './vitals.ts';

/**
 * Where the ambulance leaves the player: the pavement outside Newport station. The Royal Gwent Hospital takes over when
 * its district exists (#44): put the pavement outside its entrance here, and its name in `words`.
 */
export const DROP = { x: -158, y: 40, z: -58, heading: -2.4 } as const;
/** Pounds, or whatever the player has. */
export const FEE = 50;
/** Seconds after death: the words appear, the picture goes dark, the player is moved, and they may play again. */
export const TIMES = { words: 0.7, dark: 2.3, move: 3, back: 3.8 } as const;
/** If the streets take this long to load, something is wrong, and it is better to play on. */
const PATIENCE = 12;
const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };

export interface DeathScreen {
  words(title: string, text: string): void;
  dark(): void;
  clear(): void;
}

const TITLES: Readonly<Partial<Record<DamageType, string>>> = { collision: 'Run over', drowning: 'Out of your depth', fall: 'Bad landing', fire: 'Burnt out' };
export const titleOf = (cause: DamageType): string => TITLES[cause] ?? 'Out cold';

export class Respawn {
  readonly #world: World;
  readonly #vitals: Vitals;
  readonly #screen: DeathScreen;
  readonly #hit = new CastHit();
  readonly #from = new Vector3();
  #cause: DamageType = 'bullet';
  /** Seconds since death. Undefined while the player lives. */
  #time: number | undefined;
  #done = 0;

  constructor(world: World, vitals: Vitals, screen: DeathScreen) {
    this.#world = world;
    this.#vitals = vitals;
    this.#screen = screen;
  }

  get active(): boolean {
    return this.#time !== undefined;
  }

  begin(cause: DamageType): void {
    if (this.active) return;
    this.#cause = cause;
    this.#time = this.#done = 0;
    gameState.set('dead');
  }

  fixedUpdate(dt: number): void {
    if (this.#time === undefined) return;
    this.#time += dt;
    const time = this.#time;
    if (this.#done === 0 && time >= TIMES.words) {
      this.#done = 1;
      const fee = wallet.charge(FEE);
      this.#screen.words(titleOf(this.#cause), `The ambulance drops you at Newport station.${fee > 0 ? ` It costs you £${String(fee)}.` : ''}`);
    }
    if (this.#done === 1 && time >= TIMES.dark) {
      this.#done = 2;
      this.#screen.dark();
    }
    if (this.#done === 2 && time >= TIMES.move) {
      this.#done = 3;
      this.#move();
    }
    if (this.#done === 3 && time >= TIMES.back && (this.#arrived() || time > PATIENCE)) this.#wake();
  }

  #move(): void {
    vehicles.eject();
    ragdolls.release(this.#world.player, { feet: DROP, heading: DROP.heading });
    teleportPlayer(DROP);
  }

  /** The street is there, and the player stands on it. */
  #arrived(): boolean {
    const at = this.#world.get(this.#world.player, 'transform')?.position;
    if (!at || Math.hypot(at.x - DROP.x, at.z - DROP.z) > 3) return false;
    return castRay(this.#world.physics, this.#from.set(at.x, at.y + 1, at.z), DOWN, 1.3, GROUND, this.#hit);
  }

  #wake(): void {
    this.#time = undefined;
    this.#vitals.revive();
    this.#screen.clear();
    gameState.set('playing');
  }
}

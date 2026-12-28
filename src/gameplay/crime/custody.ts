/** From the arrest to standing outside the police station. The same steps as `../health/respawn.ts` takes after death. */
import { Vector3 } from 'three/webgpu';
import { placeName } from '../../../tools/map/names.ts';
import type { World } from '../../engine/contracts.ts';
import type { WantedLevel } from '../../engine/events.ts';
import { health } from '../../engine/health.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { gameState } from '../../engine/state.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { wallet } from '../../engine/wallet.ts';
import { armoury } from '../../engine/weapons.ts';
import type { DeathScreen } from '../health/respawn.ts';
import { FINES } from './rules.ts';

/**
 * Where the police let the player go: Westgate Square, until Newport Central police station on Cardiff Road exists. Then
 * put the pavement outside its door here.
 */
export const RELEASE = { x: -87.5, y: 8.61, z: 211, heading: 0.35 } as const;
/** Seconds after the arrest: the words appear, the picture goes dark, the player is moved, and they may play again. */
export const TIMES = { words: 0.9, dark: 3, move: 3.7, back: 4.5 } as const;
/** If the streets take this long to load, something is wrong, and it is better to play on. */
const PATIENCE = 12;
const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };

export class Custody {
  readonly #world: World;
  readonly #screen: DeathScreen;
  /** Called while the picture is dark. */
  readonly #onMove: () => void;
  readonly #hit = new CastHit();
  readonly #from = new Vector3();
  /** Seconds since the arrest. Undefined while the player is free. */
  #time: number | undefined;
  #done = 0;
  #level: WantedLevel = 0;

  constructor(world: World, screen: DeathScreen, onMove: () => void) {
    this.#world = world;
    this.#screen = screen;
    this.#onMove = onMove;
  }

  get active(): boolean {
    return this.#time !== undefined;
  }

  begin(level: WantedLevel): void {
    if (this.active || !gameState.set('arrested')) return;
    this.#level = level;
    this.#time = this.#done = 0;
  }

  /** They died meanwhile, and whoever looks after that takes over. */
  cancel(): void {
    if (!this.active) return;
    this.#time = undefined;
    this.#screen.clear();
  }

  fixedUpdate(dt: number): void {
    if (this.#time === undefined) return;
    this.#time += dt;
    const time = this.#time;
    if (this.#done === 0 && time >= TIMES.words) {
      this.#done = 1;
      const armed = armoury.carried().some(({ weapon }) => weapon !== 'fists');
      armoury.take();
      this.#screen.words('Arrested', sentence(wallet.charge(FINES[this.#level]), armed));
    }
    if (this.#done === 1 && time >= TIMES.dark) {
      this.#done = 2;
      this.#screen.dark();
    }
    if (this.#done === 2 && time >= TIMES.move) {
      this.#done = 3;
      this.#move();
    }
    if (this.#done === 3 && time >= TIMES.back && (this.#arrived() || time > PATIENCE)) {
      this.#time = undefined;
      this.#screen.clear();
      gameState.set('playing');
    }
  }

  #move(): void {
    const { player } = this.#world;
    vehicles.eject();
    ragdolls.release(player, { feet: RELEASE, heading: RELEASE.heading });
    teleportPlayer(RELEASE);
    health.heal(player, Infinity);
    this.#onMove();
  }

  /** The street is there, and the player stands on it. */
  #arrived(): boolean {
    const at = this.#world.get(this.#world.player, 'transform')?.position;
    if (!at || Math.hypot(at.x - RELEASE.x, at.z - RELEASE.z) > 3) return false;
    return castRay(this.#world.physics, this.#from.set(at.x, at.y + 1, at.z), DOWN, 1.3, GROUND, this.#hit);
  }
}

export function sentence(fine: number, armed: boolean): string {
  return `${placeName('Newport')} Central police station ${fine > 0 ? `fines you £${String(fine)}` : 'lets you off with a caution'}${armed ? ' and keeps your weapons' : ''}.`;
}

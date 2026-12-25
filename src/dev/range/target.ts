/** Someone to shoot at. When they are dead, another takes their place. */
import type { World } from '../../engine/contracts.ts';
import { people, type Person } from '../../engine/people.ts';

/** Seconds on the ground. */
const LIES = 6;

export class Target {
  readonly #world: World;
  readonly #place: { readonly x: number; readonly y: number; readonly z: number };
  #person: Person | undefined;
  #seed: number;
  #dead = 0;

  constructor(world: World, seed: number, x: number, z: number) {
    this.#world = world;
    this.#seed = seed;
    this.#place = { x, y: 0, z };
  }

  update(dt: number): void {
    const person = this.#person;
    if (person && this.#world.get(person.entity, 'damageable')?.health !== 0) return;
    this.#dead += dt;
    if (person && this.#dead < LIES) return;
    person?.dispose();
    this.#dead = 0;
    this.#person = people.create({ seed: this.#seed, level: 0 });
    this.#seed += 10;
    // Towards the player.
    this.#person.place(this.#place, Math.PI);
    this.#person.solid = true;
  }
}

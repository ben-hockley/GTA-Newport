/** What the player carries, and which of it is in their hands. Knows nothing of pictures or keys. */
import { numberIn, record } from '../../engine/saves.ts';
import type { CarriedWeapon } from '../../engine/weapons.ts';
import { type WeaponDef, WEAPONS, weaponOf } from './catalogue.ts';

interface Slot {
  readonly def: WeaponDef;
  loaded: number;
  spare: number;
}

export class Arsenal {
  /** Called when what is held, or its rounds, have changed. */
  onChange: (() => void) | undefined;
  readonly #slots = new Map<string, Slot>();
  #held: Slot;

  constructor() {
    this.#held = this.#add(weaponOf('fists'));
  }

  #add(def: WeaponDef): Slot {
    const slot: Slot = { def, loaded: 0, spare: 0 };
    this.#slots.set(def.id, slot);
    return slot;
  }

  get held(): WeaponDef {
    return this.#held.def;
  }

  /** Rounds in the weapon, or null if it uses none. */
  get loaded(): number | null {
    return this.held.kind === 'gun' ? this.#held.loaded : null;
  }

  /** Rounds besides, or what is left to throw. Null if it uses none. */
  get spare(): number | null {
    return this.held.kind === 'melee' ? null : this.#held.spare;
  }

  /** Everything that the player has, in the order of the wheel. */
  get all(): readonly WeaponDef[] {
    return WEAPONS.filter(({ id }) => this.#slots.has(id));
  }

  carried(): CarriedWeapon[] {
    return this.all.map(({ id, kind }) => {
      const { loaded = 0, spare = 0 } = this.#slots.get(id) ?? {};
      return { weapon: id, loaded: kind === 'gun' ? loaded : null, spare: kind === 'melee' ? null : spare };
    });
  }

  give(id: string, rounds?: number): void {
    const def = weaponOf(id);
    const isNew = !this.#slots.has(id);
    const slot = this.#slots.get(id) ?? this.#add(def);
    let extra = rounds ?? def.gun?.magazine ?? (def.thrown ? 1 : 0);
    if (def.gun && isNew) {
      slot.loaded = Math.min(def.gun.magazine, extra);
      extra -= slot.loaded;
    }
    slot.spare = Math.min(def.gun?.carried ?? def.thrown?.carried ?? 0, slot.spare + extra);
    if (slot === this.#held) this.onChange?.();
  }

  get saved(): { held: string; carried: CarriedWeapon[] } {
    return { held: this.held.id, carried: this.carried() };
  }

  /** From now on there is only what was saved. Whatever makes no sense is left out. */
  restore(data: unknown): void {
    const { held, carried } = record(data);
    this.take();
    for (const each of Array.isArray(carried) ? carried.map(record) : []) {
      const def = WEAPONS.find(({ id }) => id === each.weapon);
      if (!def || def.id === 'fists') continue;
      const slot = this.#add(def);
      slot.loaded = Math.floor(numberIn(each.loaded, 0, def.gun?.magazine ?? 0, 0));
      slot.spare = Math.floor(numberIn(each.spare, 0, def.gun?.carried ?? def.thrown?.carried ?? 0, 0));
      // Nobody carries something to throw that is not there.
      if (def.thrown && slot.spare === 0) this.#slots.delete(def.id);
    }
    if (typeof held === 'string') this.hold(held);
    this.onChange?.();
  }

  /** Nobody loses their fists. */
  take(id?: string): void {
    for (const each of [...this.#slots.keys()]) if (each !== 'fists' && (id === undefined || id === each)) this.#slots.delete(each);
    if (!this.#slots.has(this.held.id)) this.hold('fists');
  }

  /** Returns whether anything changed. */
  hold(id: string): boolean {
    const slot = this.#slots.get(id);
    if (!slot || slot === this.#held) return false;
    this.#held = slot;
    this.onChange?.();
    return true;
  }

  /** Takes a round out of the gun, or something to throw. Returns false if there is none. */
  spend(): boolean {
    const slot = this.#held;
    const from = slot.def.kind === 'gun' ? 'loaded' : 'spare';
    if (slot.def.kind === 'melee' || slot[from] <= 0) return false;
    slot[from]--;
    this.onChange?.();
    if (slot.def.thrown && slot.spare === 0) {
      this.#slots.delete(slot.def.id);
      this.hold('fists');
    }
    return true;
  }

  get canReload(): boolean {
    const { def, loaded, spare } = this.#held;
    return def.gun !== undefined && spare > 0 && loaded < def.gun.magazine;
  }

  /** The new magazine is in. */
  reload(): void {
    if (!this.canReload) return;
    const slot = this.#held;
    const wanted = Math.min(slot.spare, (slot.def.gun?.magazine ?? 0) - slot.loaded);
    slot.loaded += wanted;
    slot.spare -= wanted;
    this.onChange?.();
  }
}

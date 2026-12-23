import type { EntityId, MapMarker, World } from '../../engine/contracts.ts';

/** `Damageable.armour` when it is new. */
const FULL_ARMOUR = 100;

export interface Weapon {
  readonly name: string;
  /** Rounds in the weapon, and rounds carried besides. Null for weapons without any. */
  readonly loaded: number | null;
  readonly spare: number | null;
}

/** The latest values from the rest of the game, for the HUD and both maps. */
export class Readings {
  /** 0 to 1. */
  armour = 0;
  weapon: Weapon | undefined;
  /** The vehicle that the player is in. */
  vehicle: EntityId | undefined;
  vehicleName: string | undefined;
  /** The same array every time. */
  readonly markers: MapMarker[] = [];
  /** Where the police are looking for the player. */
  search: { readonly x: number; readonly z: number; readonly radius: number } | undefined;

  readonly #addMarker = (marker: MapMarker): void => {
    this.markers.push(marker);
  };

  /** Listens to the game. Returns the functions that stop it. */
  follow(world: World): (() => void)[] {
    const { events, player } = world;
    return [
      events.on('weaponChanged', ({ name, loaded, spare }) => {
        this.weapon = { name, loaded, spare };
      }),
      events.on('searchAreaChanged', ({ area }) => {
        this.search = area
          ? { x: area.centre.x, z: area.centre.z, radius: area.radius }
          : undefined;
      }),
      events.on('vehicleEntered', ({ vehicle, occupant }) => {
        if (occupant !== player) return;
        this.vehicle = vehicle;
        this.vehicleName = world.get(vehicle, 'drivable')?.name;
      }),
      events.on('vehicleExited', ({ occupant }) => {
        if (occupant !== player) return;
        this.vehicle = undefined;
        this.vehicleName = undefined;
      }),
    ];
  }

  /** Reads what has no event. Runs every frame. */
  update(world: World): void {
    const armour = world.get(world.player, 'damageable')?.armour ?? 0;
    this.armour = Math.min(1, Math.max(0, armour / FULL_ARMOUR));
    this.markers.length = 0;
    world.each('mapMarker', this.#addMarker);
  }
}

export const readings = new Readings();

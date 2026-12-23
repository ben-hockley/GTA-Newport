import type { Marker } from '../map/markers.ts';

/**
 * What the interface can show but the shared contracts cannot say yet. Issue #28 asks for the
 * additions. Until they are on `main`, only the demo fills this in.
 */
export interface Readings {
  /** 0 to 1. */
  armour: number;
  weapon: Weapon | undefined;
  vehicle: string | undefined;
  markers: readonly Marker[];
  /** Where the police are looking for the player. */
  search: { readonly x: number; readonly z: number; readonly radius: number } | undefined;
}

export interface Weapon {
  readonly name: string;
  /** Rounds in the weapon, and rounds carried besides. Undefined for weapons without any. */
  readonly loaded?: number;
  readonly spare?: number;
}

export const readings: Readings = {
  armour: 0,
  weapon: undefined,
  vehicle: undefined,
  markers: [],
  search: undefined,
};

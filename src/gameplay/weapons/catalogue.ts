/** What `data/weapons.json` says about each weapon. Angles are in degrees there and stay so until they are used. */
import type { ActorClipName } from '../../engine/actors.ts';
import type { SoundName } from '../../engine/sounds.ts';
import data from '../../../data/weapons.json' with { type: 'json' };

export type WeaponId = keyof typeof data;

export interface Blow {
  readonly clip: ActorClipName;
  readonly damage: number;
  /** kg m/s. */
  readonly push: number;
  /** Speed of the clip. */
  readonly rate: number;
  /** Metres to stand from them, from middle to middle, when the clip itself goes far forward. */
  readonly room?: number;
}

export interface Melee {
  /** One after the other, for as long as the player keeps hitting. */
  readonly blows: readonly Blow[];
  /** Metres from the middle of the body. */
  readonly reach: number;
}

export interface Gun {
  /** How it is held, and so which clips go with it. */
  readonly hold: 'pistol' | 'rifle';
  /** Goes on for as long as the trigger is held. */
  readonly automatic: boolean;
  readonly perMinute: number;
  readonly pellets: number;
  /** Of each pellet. */
  readonly damage: number;
  /** Of each pellet, in kg m/s. */
  readonly push: number;
  /** Metres within which it does all of its damage, and beyond which it does only the share `least`. */
  readonly full: number;
  readonly none: number;
  readonly least: number;
  readonly spread: {
    /** Half the angle that shots fall within. */
    readonly aimed: number;
    readonly hip: number;
    /** What each shot adds, up to `most`, and what goes again in a second. */
    readonly shot: number;
    readonly most: number;
    readonly settle: number;
    /** For a shotgun: half the angle of the cone of pellets. */
    readonly pellets?: number;
  };
  readonly kick: {
    readonly up: number;
    readonly side: number;
    /** 0 to 1. */
    readonly shake: number;
    /** Metres that the gun goes back in the hand. */
    readonly back: number;
  };
  readonly magazine: number;
  /** Most rounds carried, besides those in the gun. */
  readonly carried: number;
  readonly reload: { readonly clip: ActorClipName; readonly seconds: number };
  /** Degrees by which the view narrows to aim. */
  readonly zoom: number;
  /** Metres. */
  readonly heard: number;
  /** Can be fired with one hand from a car. */
  readonly driveBy: boolean;
  readonly case: 'shell' | 'rifle' | '9mm';
  readonly sound: SoundName;
}

export interface Thrown {
  readonly speed: number;
  /** Of the fire, in metres. */
  readonly radius: number;
  readonly seconds: number;
  /** Health points in a second to whoever stands in it. */
  readonly damage: number;
  readonly carried: number;
  readonly heard: number;
}

export interface WeaponDef {
  readonly id: WeaponId;
  /** Shown to the player. */
  readonly name: string;
  readonly kind: 'melee' | 'gun' | 'thrown';
  /** What sort of thing it is, for the wheel. */
  readonly slot: string;
  /** The same for a customer, who wants to know more: "Pump shotgun", "Melee". */
  readonly type: string;
  readonly melee?: Melee;
  readonly gun?: Gun;
  readonly thrown?: Thrown;
}

const entries = data as Readonly<Record<WeaponId, Omit<WeaponDef, 'id'>>>;

/** In the order of the wheel. */
export const WEAPONS: readonly WeaponDef[] = (Object.keys(entries) as WeaponId[]).map((id) => ({ id, ...entries[id] }));

const byId = new Map<string, WeaponDef>(WEAPONS.map((weapon) => [weapon.id, weapon]));

export function weaponOf(id: string): WeaponDef {
  const weapon = byId.get(id);
  if (!weapon) throw new Error(`There is no weapon "${id}" in data/weapons.json`);
  return weapon;
}

/** Share of the damage that is left after so many metres. */
export function damageAt({ full, none, least }: Gun, distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - full) / (none - full)));
  return 1 + (least - 1) * t;
}

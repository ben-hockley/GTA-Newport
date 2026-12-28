import { armoury } from '../engine/weapons.ts';
import { WEAPONS } from '../gameplay/weapons/catalogue.ts';

/** One of each, with rounds for a while. In the game the player has to buy them. */
export function giveEveryWeapon(): void {
  for (const { id, gun, thrown } of WEAPONS) armoury.give(id, gun ? gun.magazine * 5 : (thrown?.carried ?? 0));
}

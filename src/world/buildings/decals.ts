import { DECAL_NAMES, type DecalCell, type DecalName, materials } from '../../engine/materials.ts';

/** Where each decal is in the atlas. Empty until `readDecals`, and then buildings have no decals. */
export const decalCells = new Map<DecalName, DecalCell>();

/** Once the material library is there. */
export function readDecals(): void {
  for (const name of DECAL_NAMES) decalCells.set(name, materials.decal(name));
}

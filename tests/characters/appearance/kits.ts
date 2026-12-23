import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type KitLevel, type KitName, levelsOf } from '../../../src/characters/appearance/kit.ts';

/** The committed kit, read from disk. */
export async function readKit(kit: KitName): Promise<KitLevel[]> {
  const data = Uint8Array.from(readFileSync(new URL(`../../../assets/characters/${kit}.glb`, import.meta.url)));
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '');
  return levelsOf(scene);
}

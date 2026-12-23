import { composeAtlas } from './atlas.ts';
import { inside, rawFolder } from './manifest.ts';
import type { MaterialEntry } from './schema.ts';
import { encodeImage, encodeOrm } from './textures.ts';

/** Turns a material's source maps into its finished files, by file name. */
export async function buildMaterial(asset: MaterialEntry): Promise<Map<string, Uint8Array>> {
  const { maps, textures } = asset;
  const raw = (file: string): string => inside(rawFolder(asset), file);
  const { orm } = maps;
  if (asset.atlas) await composeAtlas(asset, asset.atlas);

  const [color, normal, packed] = await Promise.all([
    encodeImage(raw(maps.color), textures.color, textures.color, asset.fineColor ? 'fineColor' : 'color'),
    encodeImage(raw(maps.normal), textures.normal, textures.normal, 'normal'),
    typeof orm === 'string'
      ? encodeImage(raw(orm), textures.orm, textures.orm, 'orm')
      : encodeOrm(
          {
            roughness: raw(orm.roughness),
            ...(orm.occlusion === undefined ? {} : { occlusion: raw(orm.occlusion) }),
            ...(orm.metalness === undefined ? {} : { metalness: raw(orm.metalness) }),
          },
          textures.orm,
        ),
  ]);
  return new Map([
    ['color.ktx2', color],
    ['normal.ktx2', normal],
    ['orm.ktx2', packed],
  ]);
}

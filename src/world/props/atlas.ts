import atlas from './atlas.json' with { type: 'json' };

/** Where a picture lies in its atlas. (u0, v0) is its bottom left and (u1, v1) its top right. */
export interface Cell {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export type SignName = keyof typeof atlas.signs;
export type PlantName = keyof typeof atlas.plants;

function toCell([x = 0, y = 0, width = 0, height = 0]: readonly number[]): Cell {
  const { size, margin } = atlas;
  return {
    u0: (x + margin) / size,
    v0: (y + height - margin) / size,
    u1: (x + width - margin) / size,
    v1: (y + margin) / size,
  };
}

export const cellOf = (name: SignName): Cell => toCell(atlas.signs[name]);
export const plantCell = (name: PlantName): Cell => toCell(atlas.plants[name]);

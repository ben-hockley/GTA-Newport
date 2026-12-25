/** What `data/districts/<id>/landmarks.json` holds: a list of these. Their models come from `tools/blender/landmarks/`. */
import type { Pier } from '../water/index.ts';

export interface LandmarkPlace {
  /** Folder and name of its file in `assets/landmarks/`, such as `centre/castle`. One model may stand in many places. */
  readonly model: string;
  /** The model's own zero, in world metres. */
  readonly at: readonly [x: number, y: number, z: number];
  /** Where its front looks, in degrees clockwise from north. */
  readonly faces: number;
  /** What feet and wheels sound like on it. */
  readonly surface: 'concrete' | 'paving' | 'metal' | 'asphalt' | 'grass';
  /** What its lanterns give off. */
  readonly lamp?: { readonly colour: string; readonly candela: number; readonly range: number; readonly always?: boolean };
  /** What stands in the river, in the model's own metres. */
  readonly piers?: readonly Pier[];
}

const SURFACES: readonly string[] = ['concrete', 'paving', 'metal', 'asphalt', 'grass'] satisfies LandmarkPlace['surface'][];

/** What is wrong with a district's list, in words. `models` are the names of the files there are. */
export function problemsOf(list: unknown, models: ReadonlySet<string>): string[] {
  if (!Array.isArray(list)) return ['it is not a list'];
  const number = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value);
  return (list as Partial<Record<keyof LandmarkPlace, unknown>>[]).flatMap(({ model, at, faces, surface, lamp, piers, ...rest }, i) => {
    const name = `${String(i + 1)}: ${String(model)}`;
    const wrong: string[] = [];
    const need = (fine: boolean, problem: string): void => { if (!fine) wrong.push(`${name} ${problem}`); };
    need(typeof model === 'string' && models.has(model), 'has no file in assets/landmarks/');
    need(Array.isArray(at) && at.length === 3 && at.every(number), 'needs x, y and z in `at`');
    need(number(faces), 'needs degrees in `faces`');
    need(typeof surface === 'string' && SURFACES.includes(surface), `needs a surface: ${SURFACES.join(', ')}`);
    if (lamp !== undefined) {
      const { colour, candela, range } = lamp as Record<string, unknown>;
      need(typeof colour === 'string' && /^#[0-9a-f]{6}$/.test(colour) && number(candela) && number(range), 'has a lamp without a colour, candela and range');
    }
    if (piers !== undefined) need(Array.isArray(piers) && (piers as Record<string, unknown>[]).every(({ x, z, width, length }) => [x, z, width, length].every(number)), 'has a pier without x, z, width and length');
    for (const key of Object.keys(rest)) wrong.push(`${name} has a field that means nothing: ${key}`);
    return wrong;
  });
}

/** Turn about the y axis, in radians, for something modelled with its front towards +z. */
export const turnOf = (faces: number): number => ((180 - faces) * Math.PI) / 180;

/** Moves something from its model's own metres to the world's. Changes the numbers in place. */
export function toWorld<T extends { position: Float32Array; normal?: Float32Array }>(shape: T, { at: [x, y, z], faces }: Pick<LandmarkPlace, 'at' | 'faces'>): T {
  const [sin, cos] = [Math.sin(turnOf(faces)), Math.cos(turnOf(faces))];
  const turn = (values: Float32Array, dx: number, dy: number, dz: number): void => {
    for (let i = 0; i < values.length; i += 3) {
      const [a = 0, b = 0, c = 0] = [values[i], values[i + 1], values[i + 2]];
      values[i] = a * cos + c * sin + dx;
      values[i + 1] = b + dy;
      values[i + 2] = c * cos - a * sin + dz;
    }
  };
  turn(shape.position, x, y, z);
  if (shape.normal) turn(shape.normal, 0, 0, 0);
  return shape;
}

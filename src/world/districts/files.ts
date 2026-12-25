/** Finds every district's files by itself, so that a new district needs no change to code. */
import type { Plot } from '../buildings/plot.ts';
import type { LandmarkPlace } from '../landmarks/places.ts';
import { fetchPacked, type Packed } from './pack.ts';

const START = '../../../data/districts/';
const PLOTS = import.meta.glob<readonly Plot[]>('../../../data/districts/*/buildings.json', { import: 'default' });
const PLACES = import.meta.glob<readonly LandmarkPlace[]>('../../../data/districts/*/landmarks.json', { import: 'default' });
const BUILT = import.meta.glob<string>('../../../data/districts/*/*.bin', { query: '?url', import: 'default', eager: true });

/** The districts that have one of these files, in order of name. */
const idsOf = (files: Readonly<Record<string, unknown>>, name: string): string[] => Object.keys(files).filter((file) => file.endsWith(`/${name}`)).map((file) => file.slice(START.length, -name.length - 1)).sort();

export const PLANNED: readonly string[] = idsOf(BUILT, 'near.bin');
export const WITH_LANDMARKS: readonly string[] = idsOf(PLACES, 'landmarks.json');

async function pick<T>(files: Readonly<Record<string, () => Promise<T>>>, id: string, name: string): Promise<T> {
  const load = files[`${START}${id}/${name}`];
  if (!load) throw new Error(`There is no data/districts/${id}/${name}. Run: node tools/districts/build.ts ${id}`);
  return load();
}

export const loadPlots = (id: string): Promise<readonly Plot[]> => pick(PLOTS, id, 'buildings.json');
export const loadPlaces = (id: string): Promise<readonly LandmarkPlace[]> => pick(PLACES, id, 'landmarks.json');

export function loadBuilt(id: string, name: 'near' | 'far' | 'landmarks'): Promise<Packed> {
  const url = BUILT[`${START}${id}/${name}.bin`];
  if (url === undefined) throw new Error(`There is no data/districts/${id}/${name}.bin. Run: node tools/districts/build.ts ${id}`);
  return fetchPacked(url);
}

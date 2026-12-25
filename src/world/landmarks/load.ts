import { type Model, readModel } from './read.ts';

const START = '../../../assets/landmarks/';
const FILES = import.meta.glob<string>('../../../assets/landmarks/*/*.glb', { query: '?url', import: 'default', eager: true });

/** Folder and name of every model there is, such as `centre/castle`. */
export const MODELS: ReadonlySet<string> = new Set(Object.keys(FILES).map((file) => file.slice(START.length, -'.glb'.length)));

export function urlOf(model: string): string {
  const url = FILES[`${START}${model}.glb`];
  if (url === undefined) throw new Error(`There is no model called ${model}`);
  return url;
}

export const loadModel = (model: string): Promise<Model> => readModel(urlOf(model));

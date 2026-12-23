import { readFileSync } from 'node:fs';
import type { MapData } from '../../../tools/map/types.ts';
import type { Profiles } from '../../../src/world/props/streets.ts';

const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

export const map = Object.fromEntries(['landmarks', 'river', 'districts', 'roads', 'rail'].map((name) => [name, read(`data/map/${name}.json`)])) as unknown as MapData;
export const profiles = read('data/terrain/profiles.json') as Profiles;

/** What every district marks for people, from its `spots.json`. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { Point } from '../../src/ai/crowd/streets.ts';

export interface Place {
  x: number;
  y: number;
  z: number;
  heading: number;
  kind: string;
  sign?: string;
}

export interface Footpath {
  id: string;
  width: number;
  points: Point[];
}

export interface DistrictSpots {
  doors?: Place[];
  activities?: Place[];
  spawns?: { x: number; z: number }[];
  footpaths?: Footpath[];
}

const districts = new URL('../../data/districts/', import.meta.url);

export function districtSpots(): DistrictSpots[] {
  return readdirSync(districts)
    .map((name) => new URL(`${name}/spots.json`, districts))
    .filter((file) => existsSync(file))
    .map((file) => JSON.parse(readFileSync(file, 'utf8')) as DistrictSpots);
}

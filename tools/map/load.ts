import { readFileSync } from 'node:fs';
import type { Districts, Landmark, MapData, Rail, River, Roads } from './types.ts';

export const mapFolder = new URL('../../data/map/', import.meta.url);

function read(file: string): unknown {
  return JSON.parse(readFileSync(new URL(file, mapFolder), 'utf8'));
}

export function loadMap(): MapData {
  return {
    landmarks: (read('landmarks.json') as { landmarks: Landmark[] }).landmarks,
    river: read('river.json') as River,
    districts: read('districts.json') as Districts,
    roads: read('roads.json') as Roads,
    rail: read('rail.json') as Rail,
  };
}

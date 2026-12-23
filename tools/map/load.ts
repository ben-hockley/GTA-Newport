import { existsSync, readFileSync } from 'node:fs';
import type { Districts, Landmark, MapData, Rail, River, Roads } from './types.ts';

export const mapFolder = new URL('../../data/map/', import.meta.url);

function read(file: string): unknown {
  return JSON.parse(readFileSync(new URL(file, mapFolder), 'utf8'));
}

function readIfMade(file: string): unknown {
  return existsSync(new URL(file, mapFolder)) ? read(file) : undefined;
}

export function loadMap(): MapData {
  return {
    landmarks: (read('landmarks.json') as { landmarks: Landmark[] }).landmarks,
    river: read('river.json') as River,
    districts: read('districts.json') as Districts,
    roads: readIfMade('roads.json') as Roads | undefined,
    rail: readIfMade('rail.json') as Rail | undefined,
  };
}

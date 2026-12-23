/** Turns command-line text into values. Shared by `shot` and `bench`. */
import type { Weather } from '../../src/engine/events.ts';
import type { Point } from './pose.ts';

const WEATHERS: Record<Weather, true> = {
  clear: true,
  brokenCloud: true,
  overcast: true,
  drizzle: true,
  heavyRain: true,
  fog: true,
  storm: true,
};

/** `17:30` to 17.5. */
export function parseTime(text: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  const hours = Number(match?.[1]);
  const minutes = Number(match?.[2]);
  if (!match || hours > 23 || minutes > 59) {
    throw new Error(`"${text}" is not a time. Write it like 17:30`);
  }
  return hours + minutes / 60;
}

/** A weather from `src/engine/events.ts` in any letter case, or `rain` for `heavyRain`. */
export function parseWeather(text: string): Weather {
  const wanted = text.toLowerCase() === 'rain' ? 'heavyrain' : text.toLowerCase();
  const names = Object.keys(WEATHERS) as Weather[];
  const weather = names.find((name) => name.toLowerCase() === wanted);
  if (!weather) throw new Error(`No weather "${text}". Choose from: rain, ${names.join(', ')}`);
  return weather;
}

/** `1280x720`. */
export function parseSize(text: string): { width: number; height: number } {
  const match = /^(\d+)x(\d+)$/.exec(text);
  const width = Number(match?.[1]);
  const height = Number(match?.[2]);
  if (!match || width === 0 || height === 0) {
    throw new Error(`"${text}" is not a size. Write it like 1280x720`);
  }
  return { width, height };
}

/** `10,1.7,-20`. */
export function parsePoint(text: string): Point {
  const parts = text.split(',').map((part) => (part.trim() === '' ? NaN : Number(part)));
  const [x, y, z] = parts;
  if (parts.length !== 3 || !parts.every(Number.isFinite)) {
    throw new Error(`"${text}" is not a point. Write it like 10,1.7,-20`);
  }
  return [x, y, z] as Point;
}

export function parseCount(text: string, name: string): number {
  const count = Number(text);
  if (!Number.isInteger(count) || count < 1) {
    throw new Error(`--${name} must be a whole number of at least 1, not "${text}"`);
  }
  return count;
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

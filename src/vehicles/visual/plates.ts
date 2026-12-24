/**
 * Number plates. Every registration is invented, and drawn with strokes, so that it looks the same on every
 * computer without a font file.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, UnsignedByteType } from 'three/webgpu';
import { chance, type PlateStyle } from './catalogue.ts';

export const PLATES = 64;
export const COLUMNS = 4;
export const ROWS = PLATES / COLUMNS;
/** Pixels of one plate in the picture. */
const [WIDTH, HEIGHT] = [512, 128];

/** No vowels, so that they spell nothing, and none of the letters that real plates leave out. */
const LETTERS = 'BCDFGHJKLMNPRSTVWXY';
const YEARS = ['51', '02', '52', '03', '53', '04', '54', '05'];

/** Even plates have the style used since 2001, with C for Cymru. Odd ones start with the letter of their year. */
export function registration(index: number): string {
  let salt = 10;
  const pick = (from: string | readonly string[]): string => from[Math.floor(chance(index, salt++) * from.length)] ?? '';
  const three = [pick(LETTERS), pick(LETTERS), pick(LETTERS)].join('');
  if (index % 2 === 0) return `C${pick('BCDFGHJKLMN')}${pick(YEARS)} ${three}`;
  return `${pick('JKLMNPR')}${String(101 + Math.floor(chance(index, salt) * 899))} ${three}`;
}

/** The plate of the car with this number. The first 32 cars of each style all differ. */
export const plateOf = (car: number, style: PlateStyle): number => ((car * 2) % PLATES) + (style === 'current' ? 0 : 1);

/** Lines through points in a box that is 1 wide and 1 high, with y down. */
const GLYPHS: Readonly<Record<string, readonly (readonly number[])[]>> = {
  0: [[0.25, 0, 0.75, 0, 1, 0.16, 1, 0.84, 0.75, 1, 0.25, 1, 0, 0.84, 0, 0.16, 0.25, 0, 0.5, 0]],
  1: [[0.2, 0.14, 0.55, 0, 0.55, 1]],
  2: [[0, 0.2, 0.2, 0, 0.8, 0, 1, 0.16, 1, 0.36, 0.85, 0.52, 0, 1, 1, 1]],
  3: [[0, 0.1, 0.25, 0, 0.8, 0, 1, 0.13, 1, 0.36, 0.8, 0.48, 0.35, 0.48], [0.8, 0.48, 1, 0.62, 1, 0.86, 0.8, 1, 0.22, 1, 0, 0.88]],
  4: [[0.7, 1, 0.7, 0, 0, 0.72, 1, 0.72]],
  5: [[0.95, 0, 0.1, 0, 0.04, 0.44, 0.75, 0.42, 1, 0.56, 1, 0.84, 0.76, 1, 0.22, 1, 0, 0.88]],
  6: [[0.85, 0, 0.4, 0.06, 0, 0.5, 0, 0.84, 0.24, 1, 0.76, 1, 1, 0.84, 1, 0.58, 0.76, 0.44, 0.24, 0.44, 0, 0.58]],
  7: [[0, 0, 1, 0, 0.4, 1]],
  8: [[0.25, 0, 0.75, 0, 0.95, 0.13, 0.95, 0.34, 0.75, 0.47, 0.25, 0.47, 0.05, 0.34, 0.05, 0.13, 0.25, 0, 0.5, 0], [0.25, 0.47, 0, 0.62, 0, 0.86, 0.25, 1, 0.75, 1, 1, 0.86, 1, 0.62, 0.75, 0.47]],
  9: [[0.15, 1, 0.6, 0.94, 1, 0.5, 1, 0.16, 0.76, 0, 0.24, 0, 0, 0.16, 0, 0.42, 0.24, 0.56, 0.76, 0.56, 1, 0.42]],
  B: [[0, 0.5, 0, 0, 0.75, 0, 0.95, 0.12, 0.95, 0.36, 0.75, 0.48, 0, 0.48, 0, 1, 0.78, 1, 1, 0.87, 1, 0.61, 0.75, 0.48]],
  C: [[1, 0.2, 0.78, 0, 0.22, 0, 0, 0.18, 0, 0.82, 0.22, 1, 0.78, 1, 1, 0.8]],
  D: [[0, 0.5, 0, 0, 0.68, 0, 1, 0.22, 1, 0.78, 0.68, 1, 0, 1, 0, 0.5]],
  F: [[0, 1, 0, 0, 1, 0], [0, 0.48, 0.82, 0.48]],
  G: [[1, 0.18, 0.78, 0, 0.22, 0, 0, 0.18, 0, 0.82, 0.22, 1, 0.78, 1, 1, 0.84, 1, 0.54, 0.55, 0.54]],
  H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.48, 1, 0.48]],
  J: [[0.9, 0, 0.9, 0.82, 0.68, 1, 0.24, 1, 0, 0.82, 0, 0.7]],
  K: [[0, 0, 0, 1], [1, 0, 0, 0.6], [0.34, 0.42, 1, 1]],
  L: [[0, 0, 0, 1, 0.95, 1]],
  M: [[0, 1, 0, 0, 0.5, 0.6, 1, 0, 1, 1]],
  N: [[0, 1, 0, 0, 1, 1, 1, 0]],
  P: [[0, 1, 0, 0, 0.76, 0, 1, 0.14, 1, 0.42, 0.76, 0.56, 0, 0.56]],
  R: [[0, 1, 0, 0, 0.76, 0, 1, 0.13, 1, 0.38, 0.76, 0.5, 0, 0.5], [0.55, 0.5, 1, 1]],
  S: [[1, 0.17, 0.78, 0, 0.22, 0, 0, 0.14, 0, 0.35, 0.2, 0.46, 0.8, 0.54, 1, 0.66, 1, 0.85, 0.78, 1, 0.22, 1, 0, 0.83]],
  T: [[0, 0, 1, 0], [0.5, 0, 0.5, 1]],
  V: [[0, 0, 0.5, 1, 1, 0]],
  W: [[0, 0, 0.2, 1, 0.5, 0.3, 0.8, 1, 1, 0]],
  X: [[0, 0, 1, 1], [1, 0, 0, 1]],
  Y: [[0, 0, 0.5, 0.52, 1, 0], [0.5, 0.52, 0.5, 1]],
};

/** Whether every letter and number of a registration can be drawn. */
export const canDraw = (text: string): boolean => Array.from(text).every((letter) => letter === ' ' || letter in GLYPHS);

/** Millimetres, as the law has it: a letter with its strokes, the gap after it, and a stroke. */
const [LETTER, TALL, GAP, SPACE, STROKE] = [50, 79, 11, 33, 13] as const;
const [PLATE_WIDTH, PLATE_HEIGHT] = [520, 111];

function drawPlate(context: OffscreenCanvasRenderingContext2D, text: string, x: number, y: number): void {
  const total = Array.from(text).reduce((sum, letter) => sum + (letter === ' ' ? SPACE - GAP : LETTER + GAP), -GAP);
  context.save();
  context.translate(x, y);
  context.scale(WIDTH / PLATE_WIDTH, HEIGHT / PLATE_HEIGHT);
  context.lineWidth = 3;
  context.strokeRect(5, 5, PLATE_WIDTH - 10, PLATE_HEIGHT - 10);
  context.lineWidth = STROKE;
  let left = (PLATE_WIDTH - total) / 2;
  for (const letter of text) {
    for (const line of GLYPHS[letter] ?? []) {
      context.beginPath();
      for (let i = 0; i < line.length; i += 2) {
        context.lineTo(left + STROKE / 2 + (line[i] ?? 0) * (LETTER - STROKE), (PLATE_HEIGHT - TALL + STROKE) / 2 + (line[i + 1] ?? 0) * (TALL - STROKE));
      }
      context.stroke();
    }
    left += letter === ' ' ? SPACE - GAP : LETTER + GAP;
  }
  context.restore();
}

/** All plates in one picture, 1 where there is a letter. */
export function createPlates(): DataTexture {
  const [width, height] = [WIDTH * COLUMNS, HEIGHT * ROWS];
  const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot draw the number plates');
  context.strokeStyle = '#fff';
  context.lineJoin = 'round';
  for (let i = 0; i < PLATES; i++) drawPlate(context, registration(i), (i % COLUMNS) * WIDTH, Math.floor(i / COLUMNS) * HEIGHT);
  const { data } = context.getImageData(0, 0, width, height);
  const letters = new Uint8Array(width * height);
  for (let i = 0; i < letters.length; i++) letters[i] = data[i * 4 + 3] ?? 0;
  const map = new DataTexture(letters, width, height, RedFormat, UnsignedByteType);
  map.name = 'Number plates';
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

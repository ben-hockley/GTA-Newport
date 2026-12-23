/** The words painted on roads, as strokes on a grid 1 wide and 1 high, bottom left first. */
import type { Point } from '../../../tools/map/types.ts';

const LETTERS: Readonly<Record<string, readonly (readonly Point[])[]>> = {
  A: [[[0, 0], [0.38, 1], [0.62, 1], [1, 0]], [[0.16, 0.34], [0.84, 0.34]]],
  B: [[[0, 0], [0, 1], [0.75, 1], [0.95, 0.88], [0.95, 0.66], [0.75, 0.54], [0, 0.54]], [[0.75, 0.54], [1, 0.4], [1, 0.14], [0.78, 0], [0, 0]]],
  E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, 0.52], [0.8, 0.52]]],
  F: [[[1, 1], [0, 1], [0, 0]], [[0, 0.52], [0.8, 0.52]]],
  L: [[[0, 1], [0, 0], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  O: [[[0.5, 1], [0.2, 1], [0, 0.85], [0, 0.15], [0.2, 0], [0.8, 0], [1, 0.15], [1, 0.85], [0.8, 1], [0.5, 1]]],
  P: [[[0, 0], [0, 1], [0.78, 1], [1, 0.88], [1, 0.58], [0.78, 0.46], [0, 0.46]]],
  R: [[[0, 0], [0, 1], [0.78, 1], [1, 0.88], [1, 0.6], [0.78, 0.48], [0, 0.48]], [[0.5, 0.48], [1, 0]]],
  S: [[[1, 0.86], [0.8, 1], [0.2, 1], [0, 0.86], [0, 0.64], [0.2, 0.53], [0.8, 0.47], [1, 0.36], [1, 0.14], [0.8, 0], [0.2, 0], [0, 0.14]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  U: [[[0, 1], [0, 0.15], [0.2, 0], [0.8, 0], [1, 0.15], [1, 1]]],
  W: [[[0, 1], [0.25, 0], [0.5, 0.8], [0.75, 0], [1, 1]]],
};

/** Share of a letter's width between it and the next one. */
const GAP = 0.45;

/** The strokes of a word, centred on 0 across and starting at 0 upwards. */
export function strokes(word: string, width: number, height: number): Point[][] {
  const size = width / (word.length + (word.length - 1) * GAP);
  return word.split('').flatMap((letter, i) =>
    (LETTERS[letter] ?? []).map((line) => line.map(([u, v]): Point => [-width / 2 + (i * (1 + GAP) + u) * size, v * height])),
  );
}

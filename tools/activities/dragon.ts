/**
 * node tools/activities/dragon.ts
 *
 * Makes the shape of the hidden dragons, `data/activities/dragon.json`, from the dragon on the flag of Wales.
 *
 * The drawing is somebody else's, in the public domain. Its address, hash and author are in
 * `assets/landmarks/north/manifest.json`, in the parameters of `landmark-celtic-hotel`, because the hotel flies it too.
 * `node tools/landmarks/flag.ts` fetches it.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { RAW, readManifest, ROOT, sha256 } from '../assets/manifest.ts';

const ASSET = 'landmark-celtic-hotel';
const OUTPUT = 'data/activities/dragon.json';
/** The drawing is 800 by 480. It is traced this many times larger. */
const [WIDTH, HEIGHT, LARGER] = [800, 480, 2];
/** Steps of the drawing that the outline may be off by, and the least area of a hole or a loose part. */
const [OFF, LEAST] = [0.9, 40];

type Point = [x: number, y: number];

const source = readManifest().assets.find(({ id }) => id === ASSET)?.source;
const flag = source?.type === 'blender' ? (source.params?.flag as { sha256: string } | undefined) : undefined;
const file = path.join(RAW, ASSET, 'flag.svg');
if (!flag || !existsSync(file)) throw new Error(`Run node tools/landmarks/flag.ts first, which fetches ${file}`);
const svg = readFileSync(file, 'utf8');
if (sha256(readFileSync(file)) !== flag.sha256) throw new Error(`${file} is not the drawing that the manifest describes`);

// The first two paths are the green and the white of the cloth.
const paths = [...svg.matchAll(/<path([^>]*?) d="([^"]+)"[^>]*>/g)].slice(2).map(([, attributes = '', d = '']) => {
  const fill = /fill="([^"]+)"/.exec(attributes)?.[1];
  return { d, fill };
});
// The two paths of the first group take its colour, and those of the other group have none.
const red = '#c8102e';
const drawn = paths.map(({ d, fill }, i) => ({ d, fill: fill === 'none' ? undefined : (fill ?? (i < 2 ? red : undefined)), width: i === paths.length - 1 ? 1.692 : 1.157 }));

const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(WIDTH * LARGER)}" height="${String(HEIGHT * LARGER)}" viewBox="0 0 ${String(WIDTH)} ${String(HEIGHT)}">${drawn
  .map(({ d, fill, width }) => `<path d="${d}" fill="${fill ?? 'none'}" stroke="#000" stroke-width="${String(width)}"/>`)
  .join('')}</svg>`;
const { data, info } = await sharp(Buffer.from(picture)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < info.width && y < info.height && (data[y * info.width + x] ?? 0) > 127;

/** Follows every edge between inside and outside, with the inside on the right. */
function trace(): Point[][] {
  const next = new Map<string, Point[]>();
  const edge = (from: Point, to: Point): void => {
    const key = from.join();
    next.set(key, [...(next.get(key) ?? []), to]);
  };
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) edge([x, y], [x + 1, y]);
      if (!inside(x + 1, y)) edge([x + 1, y], [x + 1, y + 1]);
      if (!inside(x, y + 1)) edge([x + 1, y + 1], [x, y + 1]);
      if (!inside(x - 1, y)) edge([x, y + 1], [x, y]);
    }
  }
  const loops: Point[][] = [];
  for (const [key, ways] of next) {
    while (ways.length > 0) {
      const loop: Point[] = [];
      let at = key.split(',').map(Number) as Point;
      do {
        loop.push(at);
        at = next.get(at.join())?.pop() ?? at;
      } while (at.join() !== key);
      loops.push(loop);
    }
  }
  return loops;
}

const area = (loop: readonly Point[]): number =>
  loop.reduce((sum, [x, y], i) => {
    const [nx, ny] = loop[(i + 1) % loop.length] as Point;
    return sum + (x * ny - nx * y) / 2;
  }, 0);

/** Leaves out points that lie nearly on the line between those that stay (Douglas and Peucker). */
function simplify(line: readonly Point[]): Point[] {
  const [first, last] = [line[0] as Point, line.at(-1) as Point];
  const length = Math.hypot(last[0] - first[0], last[1] - first[1]);
  let [far, at] = [OFF * LARGER, 0];
  line.forEach(([x, y], i) => {
    const off = length === 0 ? Math.hypot(x - first[0], y - first[1]) : Math.abs((last[0] - first[0]) * (y - first[1]) - (last[1] - first[1]) * (x - first[0])) / length;
    if (off > far) [far, at] = [off, i];
  });
  if (at === 0) return [first, last];
  return [...simplify(line.slice(0, at + 1)).slice(0, -1), ...simplify(line.slice(at))];
}

const loops = trace()
  .map((loop) => ({ size: area(loop) / LARGER ** 2, points: simplify([...loop, loop[0] as Point]).slice(0, -1).map(([x, y]): Point => [x / LARGER, y / LARGER]) }))
  .filter(({ size }) => Math.abs(size) > LEAST)
  .sort((a, b) => b.size - a.size);
const parts = loops.filter(({ size }) => size > 0);
const holes = loops.filter(({ size }) => size < 0);
writeFileSync(
  path.join(ROOT, OUTPUT),
  `{\n"about": "The dragon of the flag of Wales. Made by tools/activities/dragon.ts, so do not edit it.",\n"parts": ${JSON.stringify(parts.map(({ points }) => points))},\n"holes": ${JSON.stringify(holes.map(({ points }) => points))},\n"drawing": [\n${drawn.map((each) => JSON.stringify(each)).join(',\n')}\n]\n}\n`,
);
console.log(`${OUTPUT}: ${String(parts.length)} parts (${parts.map(({ points, size }) => `${String(points.length)} points, ${size.toFixed(0)}`).join('; ')}), ${String(holes.length)} holes`);

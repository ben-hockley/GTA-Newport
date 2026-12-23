/**
 * Lays photographed leaves out along twigs, as flat cards for trees, hedges and weeds. Leaves are
 * drawn from the back to the front, each a little lighter or darker than the last.
 */
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

type Box = readonly [x: number, y: number, width: number, height: number];

export interface Leaves {
  /** Folder of the unpacked download, which is also the start of its file names. */
  set: string;
  /** Where each leaf is in the picture, from 0 to 1. */
  crops: readonly Box[];
  /** How the leaf lies in the photograph: degrees that turn its stalk to the bottom. */
  upright: number;
  tone: { brightness: number; saturation: number; hue?: number };
}

const SIZE = 500;

/** Seeded, so that every run draws the same thing. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

async function cutOut(folder: string, leaves: Leaves): Promise<Buffer[]> {
  const file = (map: string): string => path.join(folder, `${leaves.set}_1K-JPG_${map}.jpg`);
  const { width, height } = await sharp(file('Color')).metadata();
  return Promise.all(
    leaves.crops.map(async ([x, y, w, h]) => {
      const area = { left: Math.round(x * width), top: Math.round(y * height), width: Math.round(w * width), height: Math.round(h * height) };
      const [color, mask] = await Promise.all([
        sharp(file('Color')).extract(area).removeAlpha().raw().toBuffer(),
        sharp(file('Opacity')).extract(area).extractChannel(0).raw().toBuffer(),
      ]);
      const pixels = Buffer.alloc(area.width * area.height * 4);
      const edge = { left: area.width, top: area.height, right: 0, bottom: 0 };
      mask.forEach((opacity, i) => {
        // The photographs have faint specks around the leaves.
        const alpha = Math.min(255, Math.max(0, (opacity - 90) * 2.4));
        if (alpha === 0) return;
        pixels.set([color[i * 3] ?? 0, color[i * 3 + 1] ?? 0, color[i * 3 + 2] ?? 0, alpha], i * 4);
        const [px, py] = [i % area.width, Math.floor(i / area.width)];
        edge.left = Math.min(edge.left, px);
        edge.right = Math.max(edge.right, px + 1);
        edge.top = Math.min(edge.top, py);
        edge.bottom = Math.max(edge.bottom, py + 1);
      });
      const trimmed = await sharp(pixels, { raw: { width: area.width, height: area.height, channels: 4 } })
        .extract({ left: edge.left, top: edge.top, width: edge.right - edge.left, height: edge.bottom - edge.top })
        .png()
        .toBuffer();
      return sharp(trimmed).rotate(leaves.upright, { background: '#0000' }).png().toBuffer();
    }),
  );
}

interface Spot {
  /** Where the stalk meets the twig, in pixels. */
  x: number;
  y: number;
  /** 0 points up, positive to the right. In degrees. */
  turn: number;
  length: number;
  light: number;
}

async function place(leaf: Buffer, { x, y, turn, length, light }: Spot, { tone }: Leaves): Promise<OverlayOptions | undefined> {
  const { width, height } = await sharp(leaf).metadata();
  const h = Math.max(4, Math.round(length));
  const w = Math.max(3, Math.round((width / height) * length));
  const scaled = await sharp(leaf)
    .resize(w, h, { fit: 'fill' })
    .modulate({ brightness: tone.brightness * light, saturation: tone.saturation, hue: Math.round(tone.hue ?? 0) })
    .png()
    .toBuffer();
  const input = await sharp(scaled).rotate(turn, { background: '#0000' }).png().toBuffer();
  const size = await sharp(input).metadata();
  const angle = (turn * Math.PI) / 180;
  const left = Math.round(x + (Math.sin(angle) * h) / 2 - size.width / 2);
  const top = Math.round(y - (Math.cos(angle) * h) / 2 - size.height / 2);
  // sharp refuses pictures that hang over the edge.
  if (left < 0 || top < 0 || left + size.width > SIZE || top + size.height > SIZE) return undefined;
  return { input, left, top };
}

export interface Twig {
  points: readonly (readonly [number, number])[];
  width: number;
}

const stroke = (twigs: readonly Twig[], color: string): Buffer =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(SIZE)}" height="${String(SIZE)}"><g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">${twigs
      .map(({ points, width }) => `<polyline stroke-width="${width.toFixed(1)}" points="${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/>`)
      .join('')}</g></svg>`,
  );

/** A twig from the bottom middle that forks as it goes. */
export function fork(random: () => number, options: { spread: number; levels: number; droop?: number; length?: number; width?: number }): Twig[] {
  const twigs: Twig[] = [];
  const grow = (x: number, y: number, angle: number, length: number, width: number, level: number): void => {
    const points: [number, number][] = [[x, y]];
    let a = angle;
    const steps = 7;
    for (let i = 1; i <= steps; i++) {
      a += (random() - 0.5) * 0.2 + (options.droop ?? 0) * Math.sin(a) * 0.1;
      x += (Math.sin(a) * length) / steps;
      y -= (Math.cos(a) * length) / steps;
      if (x < 12 || y < 12 || x > SIZE - 12) break;
      points.push([x, y]);
      if (level < options.levels && i > 1 && i < steps + 1) {
        const side = i % 2 === 0 ? 1 : -1;
        grow(x, y, a + side * options.spread * (0.7 + random() * 0.6), length * (0.62 - i * 0.045), width * 0.55, level + 1);
      }
    }
    twigs.push({ points, width });
  };
  grow(SIZE / 2, SIZE - 8, 0, options.length ?? SIZE * 0.86, options.width ?? 7, 0);
  return twigs;
}

/** A spray of leaves along forked twigs. */
export async function spray(folder: string, leaves: Leaves, random: () => number, options: { spread: number; levels: number; droop?: number; size: number; gap: number; bark: string }): Promise<Buffer> {
  const cut = await cutOut(folder, leaves);
  const twigs = fork(random, options);
  const spots: Spot[] = [];
  for (const { points } of twigs) {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1] ?? [0, 0];
      const [bx, by] = points[i] ?? [0, 0];
      const along = (Math.atan2(bx - ax, ay - by) * 180) / Math.PI;
      const count = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / options.gap));
      for (let k = 0; k < count; k++) {
        const t = (k + random()) / count;
        const last = i === points.length - 1 && k === count - 1;
        const side = random() < 0.5 ? -1 : 1;
        spots.push({
          x: ax + (bx - ax) * t,
          y: ay + (by - ay) * t,
          turn: along + (last ? 0 : side * (30 + random() * 65)),
          length: options.size * (0.65 + random() * 0.5),
          light: 1,
        });
      }
    }
  }
  spots.sort(() => random() - 0.5);
  spots.forEach((spot, i) => {
    spot.light = 0.62 + (0.45 * i) / spots.length + random() * 0.12;
  });
  const layers = (await Promise.all(spots.map((spot, i) => place(cut[i % cut.length] ?? Buffer.alloc(0), spot, leaves)))).filter((layer) => layer !== undefined);
  return canvas([{ input: stroke(twigs, options.bark), left: 0, top: 0 }, ...layers]);
}

/** Leaves that rise from one place on the ground, such as grass and dandelions. */
export async function tuft(folder: string, leaves: Leaves, random: () => number, options: { count: number; fan: number; low: number; high: number; foot: number; rise?: number }): Promise<Buffer> {
  const cut = await cutOut(folder, leaves);
  const layers = await Promise.all(
    Array.from({ length: options.count }, (_, i) => {
      const share = random() * 2 - 1;
      return place(
        cut[i % cut.length] ?? Buffer.alloc(0),
        {
          x: SIZE / 2 + share * options.foot,
          y: SIZE - 8 - (options.rise ?? 0) - random() * 6,
          turn: share * options.fan + (random() - 0.5) * 14,
          length: options.low + random() * (options.high - options.low),
          light: 0.6 + (0.45 * i) / options.count + random() * 0.1,
        },
        leaves,
      );
    }),
  );
  return canvas(layers.filter((layer) => layer !== undefined));
}

/** One photographed branch, filling the card. */
export async function branch(folder: string, leaves: Leaves, index: number): Promise<Buffer> {
  const [picture] = await cutOut(folder, { ...leaves, crops: leaves.crops.slice(index, index + 1) });
  if (!picture) throw new Error(`${leaves.set} has no branch ${String(index)}`);
  const toned = await sharp(picture).modulate({ brightness: leaves.tone.brightness, saturation: leaves.tone.saturation }).resize(SIZE, SIZE, { fit: 'fill' }).png().toBuffer();
  return canvas([{ input: toned, left: 0, top: 0 }]);
}

export const bare = (twigs: readonly Twig[], color: string): Promise<Buffer> => canvas([{ input: stroke(twigs, color), left: 0, top: 0 }]);

export const layered = (cards: readonly Buffer[]): Promise<Buffer> => canvas(cards.map((input) => ({ input, left: 0, top: 0 })));

function canvas(layers: OverlayOptions[]): Promise<Buffer> {
  return sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: '#0000' } }).composite(layers).png().toBuffer();
}

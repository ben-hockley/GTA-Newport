/**
 * node tools/materials/decal-art.ts
 *
 * Draws the decals that no library has, as PNGs in assets/materials/decals/art/. The PNGs are
 * committed, because the lettering depends on the fonts of the computer that drew them. After
 * running this, put the new hashes it prints in assets/manifest.json.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp, { type Sharp } from 'sharp';
import { ROOT, sha256 } from '../assets/manifest.ts';

const FOLDER = path.join(ROOT, 'assets/materials/decals/art');
mkdirSync(FOLDER, { recursive: true });

let state = 7;
/** Seeded, so that every run draws the same thing. */
function random(): number {
  state = (state * 1664525 + 1013904223) >>> 0;
  return state / 2 ** 32;
}
const between = (low: number, high: number): number => low + (high - low) * random();

/** A ragged line that wanders from one point to another, as crack segments of changing width. */
function crack(x0: number, y0: number, x1: number, y1: number, width: number, wander: number): string {
  const steps = Math.max(6, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9));
  const angle = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2;
  let drift = 0;
  let from = [x0, y0] as const;
  let svg = '';
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    drift = (drift + between(-wander, wander)) * 0.94;
    const pull = Math.sin(t * Math.PI) ** 0.4;
    const to = [
      x0 + (x1 - x0) * t + Math.cos(angle) * drift * pull,
      y0 + (y1 - y0) * t + Math.sin(angle) * drift * pull,
    ] as const;
    const w = width * between(0.4, 1.2) * Math.min(1, 5 * Math.min(t, 1 - t) + 0.25);
    svg += `<line x1="${from[0].toFixed(1)}" y1="${from[1].toFixed(1)}" x2="${to[0].toFixed(1)}" y2="${to[1].toFixed(1)}" stroke-width="${w.toFixed(2)}"/>`;
    from = to;
  }
  return svg;
}

const drawing = (width: number, height: number, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}">${body}</svg>`;

async function save(name: string, image: Sharp): Promise<void> {
  const file = path.join(FOLDER, `${name}.png`);
  await image.png().toFile(file);
  console.log(`${name} ${sha256(readFileSync(file))}`);
}

async function cracks(): Promise<void> {
  const style = 'stroke="#17161a" stroke-linecap="round" stroke-opacity="0.85"';
  let long = crack(8, 100, 1016, 84, 4.5, 9);
  for (let i = 0; i < 9; i++) {
    const x = between(80, 940);
    long += crack(x, 92 + between(-12, 12), x + between(-90, 90), random() < 0.5 ? between(12, 50) : between(140, 182), 2, 5);
  }
  await save('crack-long', sharp(Buffer.from(drawing(1024, 192, `<g ${style}>${long}</g>`))));

  // Alligator cracking: a jittered grid whose edges are cracked, missing more often near the outside.
  const n = 8;
  const points = Array.from({ length: (n + 1) ** 2 }, (_, i) => {
    const jitter = (): number => between(-20, 20);
    return [((i % (n + 1)) / n) * 420 + 46 + jitter(), (Math.floor(i / (n + 1)) / n) * 420 + 46 + jitter()] as const;
  });
  let web = '';
  points.forEach(([x, y], i) => {
    for (const next of [(i + 1) % (n + 1) === 0 ? -1 : i + 1, i + n + 1]) {
      const other = points[next];
      if (!other) continue;
      const far = Math.hypot((x + other[0]) / 2 - 256, (y + other[1]) / 2 - 256) / 250;
      if (random() < far ** 2 + 0.06) continue;
      web += crack(x, y, other[0], other[1], 3.4 * (1.15 - far * 0.6), 3);
    }
  });
  await save('crack-web', sharp(Buffer.from(drawing(512, 512, `<g ${style}>${web}</g>`))));
}

/** Smooth noise from 0 to 1, by enlarging random dots. */
async function noise(width: number, height: number, cell: number): Promise<Buffer> {
  const w = Math.ceil(width / cell) + 3;
  const h = Math.ceil(height / cell) + 3;
  const dots = Uint8Array.from({ length: w * h }, () => Math.floor(random() * 256));
  const big = await sharp(dots, { raw: { width: w, height: h, channels: 1 } })
    .resize(w * cell, h * cell, { kernel: 'cubic' })
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  const result = Buffer.alloc(width * height);
  for (let y = 0; y < height; y++) big.copy(result, y * width, (y + cell) * w * cell + cell, (y + cell) * w * cell + cell + width);
  return result;
}

const smooth = (low: number, high: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** Paints each pixel from noise at three scales. Returns red, green, blue and opacity from 0 to 1. */
async function paint(
  name: string,
  width: number,
  height: number,
  pixel: (n: number, fine: number, u: number, v: number) => [number, number, number, number],
): Promise<void> {
  const [a, b, c, d] = [await noise(width, height, 96), await noise(width, height, 40), await noise(width, height, 14), await noise(width, height, 3)];
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const n = ((a[i] ?? 0) * 0.5 + (b[i] ?? 0) * 0.3 + (c[i] ?? 0) * 0.2) / 255;
    const [red, green, blue, opacity] = pixel(n, (d[i] ?? 0) / 255, ((i % width) / width) * 2 - 1, (Math.floor(i / width) / height) * 2 - 1);
    data.set([red, green, blue, Math.min(1, Math.max(0, opacity)) * 255], i * 4);
  }
  await save(name, sharp(data, { raw: { width, height, channels: 4 } }));
}

async function surfaces(): Promise<void> {
  await paint('oil-stain', 384, 384, (n, fine, u, v) => {
    const r = Math.hypot(u, v) + (n - 0.5) * 1.1;
    const drip = smooth(0.42, 0.1, r);
    return [18, 17, 18, (smooth(0.85, 0.25, r) * 0.5 + drip * 0.35) * (0.8 + fine * 0.25)];
  });
  // Only the outline: the moss itself is a photograph.
  await paint('moss', 512, 384, (n, fine, u, v) => {
    const edge = smooth(1, 0.55, Math.max(Math.abs(u), Math.abs(v)));
    return [0, 0, 0, smooth(0.5, 0.62, n * 0.75 + fine * 0.25 + (edge - 1) * 0.5) * edge];
  });
  // A trench dug up and filled in with fresh tarmac, with the seal showing around it.
  await paint('patch', 512, 512, (n, fine, u, v) => {
    const edge = Math.max(Math.abs(u) / 0.96, Math.abs(v) / 0.96) + (n - 0.5) * 0.035;
    const seal = smooth(0.93, 0.955, edge) * 0.6;
    const tone = 58 + (n - 0.5) * 18 + (fine - 0.5) * 34;
    return [tone * (1 - seal), tone * (1 - seal), (tone + 2) * (1 - seal), smooth(1, 0.985, edge) * 0.95];
  });
}

/** Bills for made-up events, in Welsh and English, faded and torn by the paint step below. */
async function posters(): Promise<void> {
  const text = (y: number, size: number, words: string, fill: string, weight = 900): string =>
    `<text x="184" y="${String(y)}" font-size="${String(size)}" font-weight="${String(weight)}" fill="${fill}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif">${words}</text>`;
  const bills = [
    `<rect width="368" height="512" fill="#c8b98e"/><rect y="150" width="368" height="190" fill="#8e2f27"/>${text(70, 40, 'NOS SADWRN', '#2b2622')}${text(118, 28, 'SATURDAY NIGHT', '#2b2622')}${text(228, 52, 'THE WET', '#e6dcc0')}${text(294, 58, 'SLATES', '#e6dcc0')}${text(400, 26, 'Y Sied / The Shed', '#2b2622')}${text(450, 34, '8pm  £4', '#2b2622')}`,
    `<rect width="368" height="512" fill="#b9bfc0"/><circle cx="184" cy="236" r="118" fill="#2d5563"/>${text(74, 44, 'SYRCAS', '#26373d')}${text(222, 48, 'CIRCUS', '#dfe2dc')}${text(272, 26, 'ORLANDINI', '#dfe2dc')}${text(416, 24, 'Parc Treadagain Park', '#26373d')}${text(464, 34, '12 – 20 MAI / MAY', '#26373d')}`,
    `<rect width="368" height="512" fill="#cfccc2"/>${text(80, 50, 'AR GOLL', '#1f1f1f')}${text(136, 50, 'LOST CAT', '#1f1f1f')}<rect x="74" y="168" width="220" height="190" fill="#77736c"/><path d="M130 340 L130 240 L150 205 L170 232 L198 232 L218 205 L238 240 L238 340 Z" fill="#33302d"/>${text(414, 32, 'PICTON', '#1f1f1f')}${text(458, 22, 'Ginger, un llygad / one eye', '#1f1f1f', 500)}`,
    `<rect width="368" height="512" fill="#a99a3f"/><rect x="22" y="22" width="324" height="468" fill="none" stroke="#25231c" stroke-width="8"/>${text(112, 46, 'FFAIR', '#25231c')}${text(164, 46, 'SBORION', '#25231c')}${text(248, 44, 'JUMBLE', '#25231c')}${text(298, 44, 'SALE', '#25231c')}${text(384, 26, 'Neuadd Eglwys', '#25231c')}${text(418, 26, 'Church Hall', '#25231c')}${text(464, 24, 'Sul / Sun  10–2', '#25231c')}`,
  ];
  for (const [i, bill] of bills.entries()) {
    const picture = await sharp(Buffer.from(drawing(368, 512, bill))).ensureAlpha().raw().toBuffer();
    let at = 0;
    await paint(`poster-${String(i + 1)}`, 368, 512, (n, fine, u, v) => {
      const from = 4 * at++;
      const edge = Math.max(Math.abs(u), Math.abs(v)) + (n - 0.5) * 0.14;
      const torn = Math.abs(u) + Math.abs(v) + (n - 0.5) * 0.8;
      const fade = 0.84 + (n - 0.5) * 0.35 + (fine - 0.5) * 0.12;
      const channel = (k: number): number => Math.min(235, (picture[from + k] ?? 0) * fade + 14);
      return [channel(0), channel(1), channel(2), smooth(1.01, 0.985, edge) * smooth(1.82, 1.79, torn)];
    });
  }
}

await cracks();
await surfaces();
await posters();

/**
 * node tools/landmarks/mural.ts
 *
 * Draws the mosaic of the Chartist march for the underpass at Old Green, into assets/landmarks/centre/mural.ktx2.
 * It is a new design for this game and copies nothing from the mural of 1978 that the city lost in 2013.
 *
 * The picture is 18 by 2 m and reads from left to right: the night march from the valleys in the rain, the crowd
 * before the Westgate Hotel at dawn, and the six points of the Charter as the rays of the sun. The 22 flowers along
 * its foot stand for the people who were killed. The lettering depends on the fonts of this computer, so look at
 * .shots/mural.png before committing it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../assets/manifest.ts';
import { encodeImage } from '../assets/textures.ts';

const [WIDTH, HEIGHT] = [4096, 456];
/** Side of a tile in pixels: about 3.5 cm. */
const TILE = 8;
/** The two halves lie one above the other in the file. */
const FILE = { width: 2048, height: 1024 };

let state = 1839;
const random = (): number => {
  state = (state * 1664525 + 1013904223) >>> 0;
  return state / 4294967296;
};
const between = (low: number, high: number): number => low + (high - low) * random();
const n = (value: number): string => value.toFixed(1);

const parts: string[] = [];
const draw = (text: string): void => { parts.push(text); };
/** Lettering is cut to shape instead of being made up of square tiles, or nobody could read it. */
const letters: string[] = [];
const write = (words: string, x: number, y: number, size: number, ink: string, more = ''): void => {
  letters.push(`<text x="${String(x)}" y="${String(y)}" font-family="DejaVu Sans" font-weight="bold" font-size="${String(size)}" text-anchor="middle" fill="${ink}" ${more}>${words}</text>`);
};
const polygon = (points: readonly (readonly [number, number])[], fill: string, more = ''): void => {
  draw(`<polygon points="${points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="${fill}" ${more}/>`);
};

/** Someone walking to the right, `size` pixels tall, with their feet at y. */
function marcher(x: number, y: number, size: number, coat: string, carries: 'pike' | 'torch' | 'lantern' | 'nothing'): void {
  const u = size / 10;
  const stride = between(1.1, 2);
  const skin = random() < 0.5 ? '#b98a63' : '#94694c';
  polygon([[x - 0.4 * u, y - 4.4 * u], [x + 0.6 * u, y - 4.4 * u], [x + stride * u, y], [x + (stride - 0.7) * u, y], [x, y - 2.8 * u], [x - stride * u, y], [x - (stride + 0.6) * u, y]], '#17181f');
  polygon([[x - 1.2 * u, y - 3.4 * u], [x + 1.1 * u, y - 3.4 * u], [x + 1.2 * u, y - 7.9 * u], [x + 0.3 * u, y - 8.3 * u], [x - 0.7 * u, y - 7.9 * u]], coat);
  draw(`<circle cx="${n(x + 0.45 * u)}" cy="${n(y - 9 * u)}" r="${n(0.78 * u)}" fill="${skin}"/>`);
  polygon([[x - 0.55 * u, y - 9.3 * u], [x + 1.5 * u, y - 9.3 * u], [x + 1.1 * u, y - 10.2 * u], [x - 0.2 * u, y - 10.2 * u]], '#121219');
  const hand: [number, number] = [x + 2 * u, y - 6.2 * u];
  draw(`<path d="M${n(x + 0.6 * u)} ${n(y - 7.4 * u)} L${n(hand[0])} ${n(hand[1])}" stroke="${coat}" stroke-width="${n(0.8 * u)}" fill="none"/>`);
  if (carries === 'pike') {
    draw(`<path d="M${n(hand[0] - 0.6 * u)} ${n(y - 1.5 * u)} L${n(hand[0] + 0.9 * u)} ${n(y - 15 * u)}" stroke="#6a4c30" stroke-width="${n(0.35 * u)}"/>`);
    polygon([[hand[0] + 0.6 * u, y - 14.6 * u], [hand[0] + 1.3 * u, y - 14.6 * u], [hand[0] + 1.1 * u, y - 17 * u]], '#c7d0d6');
  } else if (carries === 'torch') {
    draw(`<path d="M${n(hand[0])} ${n(hand[1])} L${n(hand[0] + 0.5 * u)} ${n(y - 10.6 * u)}" stroke="#6a4c30" stroke-width="${n(0.45 * u)}"/>`);
    draw(`<circle cx="${n(hand[0] + 0.5 * u)}" cy="${n(y - 11.6 * u)}" r="${n(3.6 * u)}" fill="#e88a2c" opacity=".28"/>`);
    polygon([[hand[0] - 0.4 * u, y - 10.6 * u], [hand[0] + 1.4 * u, y - 10.6 * u], [hand[0] + 0.3 * u, y - 14.2 * u]], '#f0a63a');
    polygon([[hand[0] + 0.1 * u, y - 10.7 * u], [hand[0] + 1 * u, y - 10.7 * u], [hand[0] + 0.5 * u, y - 12.8 * u]], '#fbe28c');
  } else if (carries === 'lantern') {
    draw(`<circle cx="${n(hand[0])}" cy="${n(y - 4.9 * u)}" r="${n(2.4 * u)}" fill="#f0b848" opacity=".3"/><rect x="${n(hand[0] - 0.5 * u)}" y="${n(y - 5.6 * u)}" width="${n(u)}" height="${n(1.4 * u)}" fill="#fbdf86"/>`);
  }
}

// --- Night, turning into morning -------------------------------------------------------------------------
draw(`<defs>
  <linearGradient id="sky" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#101a38"/><stop offset=".38" stop-color="#1f3160"/><stop offset=".56" stop-color="#5b4a7c"/><stop offset=".7" stop-color="#c0644e"/><stop offset=".82" stop-color="#ecaa4a"/><stop offset="1" stop-color="#f3cf6c"/></linearGradient>
</defs><rect width="${String(WIDTH)}" height="${String(HEIGHT)}" fill="url(#sky)"/>`);
// Swirls of cloud.
for (let i = 0; i < 46; i++) {
  const x = between(0, 2300);
  const y = between(10, 150);
  draw(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(between(50, 170))}" ry="${n(between(6, 18))}" fill="${['#2b3f74', '#17244a', '#3c5288', '#0d1530'][i % 4] ?? ''}" opacity=".7" transform="rotate(-6 ${n(x)} ${n(y)})"/>`);
}
// The valleys, with pits and ironworks.
polygon([[0, 200], [160, 120], [330, 190], [520, 95], [760, 205], [980, 130], [1240, 215], [1500, 160], [1800, 235], [2300, 260], [2300, 456], [0, 456]], '#172a3e');
polygon([[0, 280], [220, 215], [480, 275], [760, 220], [1080, 290], [1400, 240], [1800, 300], [2400, 310], [2400, 456], [0, 456]], '#24443a');
for (const [x, y] of [[250, 208], [900, 232]] as const) {
  draw(`<path d="M${String(x - 34)} ${String(y + 62)} L${String(x)} ${String(y - 48)} L${String(x + 48)} ${String(y + 62)} M${String(x - 20)} ${String(y + 20)} L${String(x + 30)} ${String(y + 20)}" stroke="#0b0d14" stroke-width="9" fill="none"/><circle cx="${String(x)}" cy="${String(y - 50)}" r="24" fill="none" stroke="#c9843a" stroke-width="7"/><path d="M${String(x - 24)} ${String(y - 50)} h48 M${String(x)} ${String(y - 74)} v48" stroke="#c9843a" stroke-width="5"/>`);
}
for (const x of [540, 590, 640]) {
  draw(`<circle cx="${String(x)}" cy="118" r="50" fill="#e0632c" opacity=".35"/><rect x="${String(x - 13)}" y="130" width="26" height="110" fill="#3a1f22"/>`);
  polygon([[x - 16, 132], [x + 16, 132], [x + 4, 78]], '#f0913a');
}
// The road, shining with rain.
polygon([[0, 390], [2500, 372], [4096, 384], [4096, 456], [0, 456]], '#3a4058');
for (let i = 0; i < 70; i++) draw(`<rect x="${n(between(0, 2500))}" y="${n(between(396, 424))}" width="${n(between(30, 90))}" height="5" fill="${random() < 0.4 ? '#c98a44' : '#596486'}"/>`);

// --- The march -------------------------------------------------------------------------------------------
const COATS = ['#7c2f2a', '#2f4a72', '#54633a', '#6b4a2f', '#3a3550', '#8a6a3a', '#27545a'];
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;
for (let x = 20; x < 2360; x += between(24, 36)) marcher(x, 352 - between(0, 12), between(84, 98), pick(['#2a2c44', '#232b3a', '#33283c']), random() < 0.5 ? 'pike' : 'nothing');
for (let x = 10; x < 2380; x += between(52, 74)) marcher(x, 398, between(132, 150), pick(COATS), pick(['pike', 'torch', 'pike', 'lantern', 'nothing']));
const banner = (x: number, y: number, words: readonly string[], fill: string, ink: string): void => {
  draw(`<path d="M${String(x)} 380 V${String(y - 12)} M${String(x + 300)} 380 V${String(y - 12)}" stroke="#5b4028" stroke-width="8"/><path d="M${String(x)} ${String(y)} q75 16 150 4 t150 -2 v96 q-75 -12 -150 0 t-150 2 z" fill="${fill}" stroke="${ink}" stroke-width="5"/>`);
  words.forEach((line, i) => { write(line, x + 150, y + 46 + i * 38, 33, ink); });
};
banner(420, 60, ['BLACKWOOD', 'NANTYGLO'], '#2e6a4a', '#f2e6bd');
banner(1290, 52, ['PONTYPOOL', 'EBBW VALE'], '#93302b', '#f5e3b0');

// --- Westgate Square at dawn --------------------------------------------------------------------------------
const [hx, hy] = [2560, 92];
// Rays of the sun behind it: the six points of the Charter.
const POINTS = [['A VOTE FOR', 'EVERY MAN'], ['SECRET', 'BALLOT'], ['NO PROPERTY', 'TEST'], ['PAY FOR', 'MEMBERS'], ['EQUAL', 'DISTRICTS'], ['A NEW HOUSE', 'EVERY YEAR']] as const;
const [sx, sy] = [3480, 470];
for (let i = 0; i < 24; i++) {
  const [a, b] = [Math.PI + (Math.PI * i) / 24, Math.PI + (Math.PI * (i + 1)) / 24];
  polygon([[sx, sy], [sx + 1100 * Math.cos(a), sy + 1100 * Math.sin(a)], [sx + 1100 * Math.cos(b), sy + 1100 * Math.sin(b)]], i % 2 ? '#f6d780' : '#e58a3c', 'opacity=".75"');
}
draw(`<circle cx="${String(sx)}" cy="${String(sy)}" r="150" fill="#fbeaa6"/><circle cx="${String(sx)}" cy="${String(sy)}" r="118" fill="#d8472f"/>`);
polygon([[hx, 398], [hx, hy], [hx + 210, hy - 56], [hx + 420, hy], [hx + 420, 398]], '#cdbb95');
polygon([[hx - 14, hy], [hx + 210, hy - 66], [hx + 434, hy], [hx + 434, hy + 14], [hx - 14, hy + 14]], '#7e6a52');
for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
  if (row === 2 && (i === 2 || i === 3)) continue;
  draw(`<rect x="${String(hx + 26 + i * 65)}" y="${String(hy + 34 + row * 84)}" width="38" height="56" fill="${(i * 5 + row * 3) % 4 === 0 ? '#f7c65a' : '#2a3a5e'}" stroke="#f0e4c4" stroke-width="5"/>`);
}
draw(`<rect x="${String(hx + 146)}" y="266" width="128" height="132" fill="#33221f"/>`);
for (const x of [hx + 138, hx + 178, hx + 226, hx + 266]) draw(`<rect x="${String(x)}" y="262" width="16" height="136" fill="#efe3c4"/>`);
draw(`<rect x="${String(hx + 126)}" y="244" width="168" height="20" fill="#efe3c4"/>`);
write('WASTEGATE', hx + 210, hy + 4, 34, '#f3e7c6');
// Smoke from the shots.
for (let i = 0; i < 26; i++) draw(`<circle cx="${n(between(hx + 80, hx + 420))}" cy="${n(between(210, 330))}" r="${n(between(12, 34))}" fill="${i % 2 ? '#e9e3da' : '#b9b3bd'}" opacity=".6"/>`);
for (let x = 2400; x < 3080; x += between(38, 52)) marcher(x, 408, between(128, 146), pick(COATS), pick(['pike', 'nothing', 'pike']));

// --- The six points ----------------------------------------------------------------------------------------
POINTS.forEach((words, i) => {
  const [column, row] = [i % 3, Math.floor(i / 3)];
  const [x, y] = [3080 + column * 334, 26 + row * 122];
  const [fill, ink] = [['#1f3f7a', '#f7e6b4'], ['#8f2a2a', '#f7e6b4'], ['#23603f', '#f7e6b4']][(i + row) % 3] ?? [];
  draw(`<path d="M${String(x)} ${String(y)} h312 l-16 48 l16 48 h-312 l16 -48 z" fill="${fill ?? ''}" stroke="#f7e6b4" stroke-width="6"/>`);
  words.forEach((line, k) => { write(line, x + 156, y + 41 + k * 37, 33, ink ?? ''); });
});
write('4 NOVEMBER 1839', 3580, 362, 66, '#fdf3cd', 'stroke="#5a1f1c" stroke-width="12" paint-order="stroke"');
// A flower for each of the dead.
for (let i = 0; i < 22; i++) {
  const x = 3080 + i * 46;
  for (let k = 0; k < 5; k++) draw(`<circle cx="${n(x + 9 * Math.cos((k * Math.PI * 2) / 5))}" cy="${n(410 + 9 * Math.sin((k * Math.PI * 2) / 5))}" r="8" fill="#f4f1e4"/>`);
  draw(`<circle cx="${n(x)}" cy="410" r="6" fill="#e3a83a"/>`);
}
// Rain, slanting, until the morning clears it.
for (let i = 0; i < 260; i++) {
  const x = between(0, 2500) * (1 - 0.15 * random());
  const y = between(0, 380);
  draw(`<path d="M${n(x)} ${n(y)} l-14 44" stroke="#8fa6cf" stroke-width="4" opacity=".55"/>`);
}
draw(`<rect x="0" y="${String(HEIGHT - 24)}" width="${String(WIDTH)}" height="24" fill="#8c2f28"/><rect x="0" y="0" width="${String(WIDTH)}" height="14" fill="#8c2f28"/>`);

// --- Tiles -------------------------------------------------------------------------------------------------
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(WIDTH)}" height="${String(HEIGHT)}">${parts.join('')}</svg>`;
const picture = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer();
const lettering = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(WIDTH)}" height="${String(HEIGHT)}">${letters.join('')}</svg>`)).ensureAlpha().raw().toBuffer();
const tiled = Buffer.alloc(WIDTH * HEIGHT * 3);
const GROUT = [78, 74, 68] as const;
for (let i = 0; i < tiled.length; i++) tiled[i] = GROUT[i % 3] ?? 0;
for (let row = 0; row * TILE < HEIGHT; row++) {
  let x = -Math.floor(between(0, TILE));
  while (x < WIDTH) {
    const wide = Math.round(between(TILE - 1, TILE + 2));
    const y = row * TILE;
    // Each tile has the colour under its middle, a little lighter or darker than the next.
    const from = (Math.min(HEIGHT - 1, y + TILE / 2) * WIDTH + Math.min(WIDTH - 1, Math.max(0, Math.round(x + wide / 2)))) * 3;
    const shade = between(0.84, 1.14);
    const cut = random() < 0.25 ? 2 : 1;
    for (let py = Math.max(0, y); py < Math.min(HEIGHT, y + TILE - 1); py++) {
      for (let px = Math.max(0, x); px < Math.min(WIDTH, x + wide - cut); px++) {
        // Glazed edges catch the light.
        const gleam = py === y ? 1.12 : 1;
        for (let c = 0; c < 3; c++) tiled[(py * WIDTH + px) * 3 + c] = Math.min(255, (picture[from + c] ?? 0) * shade * gleam);
      }
    }
    x += wide;
  }
}
for (let py = 0; py < HEIGHT; py++) {
  for (let px = 0; px < WIDTH; px++) {
    const i = (py * WIDTH + px) * 4;
    const cover = (lettering[i + 3] ?? 0) / 255;
    if (cover === 0) continue;
    // The joints between the pieces of a letter.
    const joint = py % TILE === 0 || (px + (Math.floor(py / TILE) % 2) * 5) % (TILE + 3) === 0 ? 0.8 : 1;
    const to = (py * WIDTH + px) * 3;
    for (let c = 0; c < 3; c++) tiled[to + c] = (tiled[to + c] ?? 0) * (1 - cover) + (lettering[i + c] ?? 0) * joint * cover;
  }
}
const raw = { raw: { width: WIDTH, height: HEIGHT, channels: 3 as const } };
const whole = await sharp(tiled, raw).png().toBuffer();
mkdirSync(path.join(ROOT, '.shots'), { recursive: true });
writeFileSync(path.join(ROOT, '.shots/mural.png'), whole);
const half = (left: number): Promise<Buffer> => sharp(whole).extract({ left, top: 0, width: WIDTH / 2, height: HEIGHT }).resize(FILE.width, FILE.height / 2, { fit: 'fill' }).png().toBuffer();
const stacked = await sharp({ create: { width: FILE.width, height: FILE.height, channels: 4, background: '#000f' } })
  .composite([{ input: await half(0), left: 0, top: 0 }, { input: await half(WIDTH / 2), left: 0, top: FILE.height / 2 }]).png().toBuffer();
writeFileSync(path.join(ROOT, 'assets/landmarks/centre/mural.ktx2'), await encodeImage(stacked, FILE.width, FILE.height, 'fineColor'));

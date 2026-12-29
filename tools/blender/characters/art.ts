/**
 * node tools/blender/characters/art.ts
 *
 * Draws the badges, prints and lettering on clothes into assets/characters/art.png, and writes where each
 * one is to art.json next to this file. Rebuild the kit afterwards. Every club, firm and brand is invented.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../assets/manifest.ts';
import { launchSoftware } from '../../shot/browser.ts';

const [WIDTH, HEIGHT] = [1024, 2048];

type Cell = readonly [x: number, y: number, width: number, height: number, svg: string];

const text = (x: number, y: number, size: number, value: string, extra = ''): string =>
  `<text x="${String(x)}" y="${String(y)}" font-size="${String(size)}" text-anchor="middle" ${extra}>${value}</text>`;

/** The badge of Port City Town or the crest of Port City Wyverns, small copies of the drawings by the game's owner. */
const crest = (club: 'football' | 'rugby', size = 128): string =>
  `<image width="${String(size)}" height="${String(size)}" href="data:image/png;base64,${readFileSync(path.join(import.meta.dirname, `crests/${club}${size > 128 ? '-large' : ''}.png`)).toString('base64')}"/>`;

/** The mark of Adidaff, sportswear with a daffodil. */
const daffodil = (x: number, y: number, size: number): string => {
  const petals = Array.from({ length: 6 }, (_, i) => `<path transform="rotate(${String(i * 60)})" d="M0-14C-30-34-24-76 0-96C24-76 30-34 0-14Z" fill="#f4d437"/>`).join('');
  return `<g transform="translate(${String(x)} ${String(y)}) scale(${String(size / 192)})">${petals}<circle r="33" fill="#1d1d1f"/><circle r="29" fill="#e8861c"/><circle r="13" fill="#8a4310"/></g>`;
};
/** The mark of Tyke, sportswear with a terrier's bone. */
const bone = (x: number, y: number, wide: number, turn = 0): string =>
  `<g transform="translate(${String(x)} ${String(y)}) rotate(${String(turn)}) scale(${String(wide / 256)})"><path d="M-62-17H62A29 29 0 1 1 98 0A29 29 0 1 1 62 17H-62A29 29 0 1 1-98 0A29 29 0 1 1-62-17Z"/></g>`;

const CELLS: Record<string, Cell> = {
  'police-back': [0, 0, 512, 160, text(256, 74, 84, 'HEDDLU', 'textLength="420"') + text(256, 150, 84, 'POLICE', 'textLength="420"')],
  'police-front': [512, 0, 256, 80, text(128, 36, 40, 'HEDDLU', 'textLength="190"') + text(128, 74, 40, 'POLICE', 'textLength="190"')],
  'ambulance-back': [0, 160, 512, 160, text(256, 74, 80, 'AMBIWLANS', 'textLength="480"') + text(256, 150, 80, 'AMBULANCE', 'textLength="480"')],
  'ambulance-front': [512, 80, 256, 80, text(128, 34, 34, 'PARAFEDDYG', 'textLength="220"') + text(128, 72, 34, 'PARAMEDIC', 'textLength="220"')],
  'crest-football': [768, 0, 128, 128, crest('football')],
  'crest-rugby': [896, 0, 128, 128, crest('rugby')],
  'sponsor-football': [512, 160, 384, 96, text(192, 50, 56, 'TREFOIL', 'textLength="300"') + text(192, 90, 34, 'TYRES &amp; EXHAUSTS', 'textLength="300"')],
  'nine': [0, 320, 256, 256, text(128, 228, 280, '9')],
  'ten': [256, 320, 256, 256, text(128, 228, 280, '10')],
  'dock-back': [512, 256, 512, 160, text(256, 70, 72, 'CEI HAFREN', 'textLength="430"') + text(256, 146, 72, 'SEVERN QUAY', 'textLength="430"')],
  'shop-front': [512, 416, 256, 96, text(128, 74, 84, 'Tidy’s', 'font-style="italic"')],
  'brand': [768, 416, 128, 96, '<path d="M10 80 44 16h22L32 80zM56 80l34-64h22L78 80z" fill="#fff"/>'],
  'print-hoodie': [0, 576, 384, 256, text(192, 92, 78, 'PORT CITY', 'textLength="370"') + text(192, 158, 46, 'ROWING CLUB', 'textLength="250"') + '<path d="M40 190h304M40 206h304" stroke="#fff" stroke-width="5"/>' + text(192, 246, 34, 'ON THE USK', 'textLength="170"')],
  'print-tee': [384, 576, 384, 384, '<circle cx="192" cy="170" r="150" fill="none" stroke="#fff" stroke-width="12"/><path d="M70 210c40-34 80 34 122 0s82 34 122 0M92 246c34-28 66 28 100 0s66 28 100 0" stroke="#fff" stroke-width="12" fill="none"/><path d="M96 176V88h192v88M192 88v88M96 88l96-46 96 46" stroke="#fff" stroke-width="10" fill="none"/>' + text(192, 372, 46, 'BRIDGE SOUND', 'textLength="330"')],
  'badge-police': [
    768, 512, 128, 128,
    '<path d="M64 6l14 26 29-8-8 29 23 13-23 13 8 29-29-8-14 24-14-24-29 8 8-29L6 66l23-13-8-29 29 8z" fill="#c9ccd1"/><circle cx="64" cy="66" r="24" fill="#23324f"/><circle cx="64" cy="66" r="12" fill="#c9ccd1"/>',
  ],
  // For the clothes that the player buys, seen from closer up.
  'crest-football-large': [0, 1024, 384, 384, crest('football', 384)],
  'crest-rugby-large': [384, 1024, 384, 384, crest('rugby', 384)],
  'adidaff': [768, 1024, 256, 256, daffodil(128, 92, 168) + text(128, 238, 66, 'adidaff', 'textLength="236"')],
  'daffodil': [768, 1280, 256, 256, daffodil(128, 128, 240)],
  'tyke': [0, 1408, 384, 192, text(192, 112, 128, 'TYKE', 'font-style="italic" textLength="330"') + bone(192, 158, 140, -4)],
  'bone': [384, 1408, 256, 128, bone(128, 64, 240)],
  'wyverns-back': [0, 1600, 640, 128, text(320, 100, 122, 'WYVERNS', 'textLength="600"')],
  'port-back': [0, 1728, 640, 128, text(320, 100, 122, 'THE PORT', 'textLength="600"')],
  'sponsor-rugby': [640, 1600, 384, 128, text(192, 66, 70, 'GRIDLOCK', 'textLength="340"') + text(192, 112, 38, 'BREAKDOWN RECOVERY', 'textLength="340"')],
};

const font = readFileSync(
  path.join(ROOT, 'node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff2'),
).toString('base64');
const svgs = Object.values(CELLS).map(
  ([x, y, width, height, body]) =>
    `<svg style="left:${String(x)}px;top:${String(y)}px" width="${String(width)}" height="${String(height)}" fill="#fff">${body}</svg>`,
);
const page = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: B; src: url(data:font/woff2;base64,${font}) }
  body { margin: 0; background: transparent } svg { position: absolute; font-family: B; font-weight: 700 }
</style>${svgs.join('')}`;

const browser = await launchSoftware();
const tab = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
await tab.setContent(page);
await tab.evaluate(async () => {
  await document.fonts.ready;
});
writeFileSync(path.join(ROOT, 'assets/characters/art.png'), await tab.screenshot({ omitBackground: true }));
await browser.close();
const places = Object.entries(CELLS).map(([name, [x, y, width, height]]) => `  ${JSON.stringify(name)}: ${JSON.stringify([x, y, width, height])}`);
writeFileSync(path.join(import.meta.dirname, 'art.json'), `{\n${places.join(',\n')}\n}\n`);

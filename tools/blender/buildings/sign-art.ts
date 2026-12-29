/**
 * node tools/blender/buildings/sign-art.ts
 *
 * Draws the lettering of every shop sign on one transparent sheet, assets/buildings/signs/art.png, and
 * writes where each one is to src/world/buildings/signs.json. Afterwards put the hash it prints in
 * assets/manifest.json and run `npm run assets -- shop-signs`.
 *
 * Every name is invented. Lettering is white, and takes its colour from the building's mesh. The fonts
 * come from npm (@fontsource, all under the SIL Open Font License) and stay in .cache/.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchSoftware } from '../../shot/browser.ts';
import { ROOT, sha256 } from '../../assets/manifest.ts';

/** Package, weight, name and version. The manifest lists the same packages. */
const FONTS = {
  serif: ['playfair-display', '700', 'Playfair Display', '5.3.1'],
  slab: ['alfa-slab-one', '400', 'Alfa Slab One', '5.3.1'],
  script: ['pacifico', '400', 'Pacifico', '5.3.1'],
  lobster: ['lobster', '400', 'Lobster', '5.3.1'],
  condensed: ['oswald', '600', 'Oswald', '5.3.1'],
  heavy: ['anton', '400', 'Anton', '5.3.1'],
  round: ['fredoka', '600', 'Fredoka', '5.3.1'],
  roman: ['cinzel', '700', 'Cinzel', '5.3.1'],
  sans: ['montserrat', '700', 'Montserrat', '5.3.1'],
  thin: ['josefin-sans', '400', 'Josefin Sans', '5.3.1'],
  deco: ['limelight', '400', 'Limelight', '5.3.1'],
} as const;

type Font = keyof typeof FONTS;
/** `large` fills the whole board. */
type Kind = 'fascia' | 'civic' | 'large';

/** Name, second line, trades separated by spaces, and font. */
const SIGNS: readonly (readonly [name: string, below: string, trades: string, font: Font, kind?: Kind])[] = [
  ['The Golden Haddock', 'Pysgod a Sglodion · Fish & Chips', 'food', 'lobster'],
  ['Usk Kebab House', 'Cebabs · Pizza · Burgers', 'food', 'heavy'],
  ['Star of Sylhet', 'Indian Takeaway · Bwyd Indiaidd', 'food', 'serif'],
  ['Happy Lantern', 'Chinese Meals to Take Away', 'food', 'slab'],
  ['Pizza Pronto Gwent', 'Free Delivery · Dosbarthu am Ddim', 'food', 'script'],
  ['Becws Bara Da', 'Bakery · Fresh Bread Daily', 'food', 'slab'],
  ['Dewi Prosser', 'Cigydd Teuluol · Family Butcher', 'food', 'serif'],
  ['Chick-a-Dee’s', 'Fried Chicken · Cyw Iâr', 'food', 'round'],
  ['Caffi’r Cei', 'The Quay Café', 'cafe', 'script'],
  ['Cwtch', 'Coffi a Chacennau · Coffee & Cakes', 'cafe', 'round'],
  ['Bracchetti’s', 'Ice Cream Parlour · Hufen Iâ', 'cafe', 'lobster'],
  ['Y Tebot Glas', 'The Blue Teapot', 'cafe', 'thin'],
  ['The Lamplighter', 'Croeso · Fine Ales', 'pub', 'serif'],
  ['The Transporter Arms', 'Bwyd Cartref · Home-cooked Food', 'pub', 'slab'],
  ['Y Llong a’r Angor', 'The Ship & Anchor', 'pub', 'roman'],
  ['The Pike & Petition', 'Free House · Tŷ Rhydd', 'pub', 'deco'],
  ['Siop y Gornel', 'Corner Shop · Off Licence', 'shop', 'condensed'],
  ['Mogford’s News', 'Papurau Newydd · Sweets · Cards', 'shop', 'slab'],
  ['Needle & Thimble', 'Fabrics · Ffabrig a Gwlân', 'shop', 'serif'],
  ['Dragon Cloud Vapes', 'E-Liquids & Accessories', 'shop', 'heavy'],
  ['Phone Fix Port City', 'Repairs · Unlocking · Trwsio Ffonau', 'shop service', 'sans'],
  ['Llyfrau Llwyd', 'Second-hand Books Bought & Sold', 'shop', 'serif'],
  ['Pound Harbour', 'Popeth am Bunt · Everything £1', 'shop', 'round'],
  ['Hobday & Vaughan', 'Ironmongers · Haearnwerthwyr', 'shop', 'roman'],
  ['Cynffon Hapus', 'Pet Supplies · Bwyd Anifeiliaid', 'shop', 'round'],
  ['Blodau Beca', 'Flowers for All Occasions', 'shop', 'script'],
  ['Severnside Carpets', 'Carpedi · Vinyl · Rugs', 'shop', 'condensed'],
  ['Siop Elusen Hafan', 'Hafan Charity Shop', 'shop', 'sans'],
  ['The Toy Dragon', 'Teganau · Toys & Models', 'shop', 'round'],
  ['MARLOWE & USK', '', 'fashion', 'thin'],
  ['Ffasiwn Ffion', 'Ladies’ Fashion', 'fashion', 'script'],
  ['Esgidiau Eifion', 'Shoes for All the Family', 'fashion', 'serif'],
  ['NORTHWHARF', 'Clothing · Dillad', 'fashion', 'sans'],
  ['Velvet Attic', 'Vintage · Dillad Ail-law', 'fashion', 'deco'],
  ['Gwallt gan Gwen', 'Hair & Beauty · Harddwch', 'service', 'script'],
  ['Sharpley’s Barbers', 'Barbwr Traddodiadol · Est. 1962', 'service', 'slab'],
  ['Launderama', 'Golchdy · Launderette', 'service', 'round'],
  ['Nimbus Travel', 'Teithio · Holidays & Flights', 'service', 'sans'],
  ['Lucky Lapwing', 'Betio · Bookmakers', 'service', 'heavy'],
  ['Steelworks Tattoo', 'Stiwdio Tatŵ', 'service', 'deco'],
  ['Fferyllfa’r Bont', 'Pharmacy · Presgripsiynau', 'service', 'sans'],
  ['Cash Dragon', 'Arian Parod · Pawnbrokers', 'service', 'heavy'],
  ['Blewitt & Booth', 'Solicitors · Cyfreithwyr', 'office', 'roman'],
  ['Banc y Bont', 'Bridge Bank', 'office', 'sans'],
  ['Vaughan & Pryor', 'Estate Agents · Gwerthwyr Tai', 'office', 'thin'],
  ['Gwent Mutual', 'Cymdeithas Adeiladu · Building Society', 'office', 'serif'],
  ['Usk Tyres', 'Teiars · Brakes · Exhausts', 'trade', 'heavy'],
  ['Bevington Timber', 'Builders’ Merchants · Coed', 'trade', 'condensed'],
  ['Dockside Motors', 'MOT · Servicing · Trwsio Ceir', 'trade', 'slab'],
  ['Severn Cold Store', 'Storfa Oer', 'trade', 'sans'],
  ['Wentwood Plant Hire', 'Llogi Peiriannau', 'trade', 'condensed'],
  ['Channel Haulage', 'Cludiant · Freight', 'trade', 'heavy'],
  ['HOMEHARBOUR', 'Popeth i’r Cartref', 'retail', 'sans'],
  ['TREFOR’S', 'Archfarchnad · Supermarket', 'retail', 'heavy'],
  ['KITE ELECTRICAL', 'Trydanol', 'retail', 'condensed'],
  ['BIG PANDA BEDS', 'Gwelyau', 'retail', 'round'],
  ['ANVIL GYM', 'Campfa', 'retail', 'heavy'],
  ['LLYFRGELL · LIBRARY', '', 'civic', 'roman', 'civic'],
  ['MARKET HALL · 1889 · NEUADD', '', 'civic', 'roman', 'civic'],
  ['COUNCIL OFFICES · SWYDDFEYDD', '', 'civic', 'roman', 'civic'],
  ['WORKMEN’S INSTITUTE · 1906', '', 'civic', 'roman', 'civic'],
  ['SAVINGS BANK · BANC CYNILO', '', 'civic', 'roman', 'civic'],
  // The gun shops. Nobody else trades in `arms`, so no other building picks it.
  ['BANG TO RIGHTS', '', 'arms', 'heavy', 'large'],
];

const ROWS: readonly (readonly [text: string, size: number])[][] = [
  [['J. PUGSLEY & SONS', 66], ['SHIP CHANDLERS', 54], ['ROPE · TAR · CANVAS', 42]],
  [['HATHERLEY’S', 74], ['CELEBRATED', 46], ['PALE ALES', 66]],
  [['PORT CITY', 60], ['BONDED STORES', 60], ['No. 4', 54]],
];

/** Boards and notices keep their own colours. Ofcom reserves 01632 960xxx for fiction. */
const BOARDS: readonly (readonly [id: string, trades: string, body: string])[] = [
  ['to-let', 'board', '<div class="b" style="background:#d8d5c8;color:#8a2320"><b>TO LET</b><b>AR OSOD</b><i>Vaughan &amp; Pryor</i><i>01632 960 417</i></div>'],
  ['for-sale', 'board', '<div class="b" style="background:#21405c;color:#ddd9c9"><b>FOR SALE</b><b>AR WERTH</b><i>Vaughan &amp; Pryor</i><i>01632 960 417</i></div>'],
  ['sale', 'notice', '<div class="b" style="background:#a82a24;color:#e8e2cf"><b style="font-size:46px">SALE</b><b style="font-size:21px">ARWERTHIANT</b><b style="font-size:38px">50%</b></div>'],
  ['open', 'notice', '<div class="b" style="background:#e2dfd2;color:#27313a"><b>AR AGOR</b><b>OPEN</b><i>Llun – Sadwrn</i><i>Mon – Sat 9 – 5.30</i></div>'],
  ['menu', 'notice', '<div class="b" style="background:#2b2b28;color:#d9d2b4"><b style="font-size:26px">BWYDLEN</b><i>Te · Tea 1.20</i><i>Coffi · Coffee 1.80</i><i>Cawl · Soup 3.50</i><i>Brechdan · Sandwich 2.95</i><i>Pice bach 60p</i></div>'],
];

/** The pipeline draws the sheet this far inside its atlas, so the atlas is 12 pixels larger. */
const MARGIN = 6;
const ATLAS = 2048;
const SIZE = ATLAS - 2 * MARGIN;
const [COLUMNS, WIDTH, HEIGHT] = [3, 678, 84];

interface Cell {
  id: string;
  trades: string[];
  /** Left, bottom, right and top in the atlas, with v running down as the texture is stored. */
  uv: [number, number, number, number];
  /** Width divided by height. */
  aspect: number;
}

const cells: Cell[] = [];
/** Signs whose shop has changed its name. The districts still know them by the old one. */
const OLD_IDS: Readonly<Record<string, string>> = { 'Phone Fix Port City': 'phone-fix-casnewydd' };
const id = (text: string): string => OLD_IDS[text] ?? text.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function installFonts(): string {
  const folder = path.join(ROOT, '.cache/sign-fonts');
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'package.json'), '{"private":true}');
  const packages = Object.values(FONTS).map(([name, , , version]) => `@fontsource/${name}@${version}`);
  const { status } = spawnSync('npm', ['install', '--no-audit', '--no-fund', ...packages], { cwd: folder, stdio: 'inherit', shell: process.platform === 'win32' });
  if (status !== 0) throw new Error('could not fetch the fonts');
  return folder;
}

const folder = installFonts();
const links = Object.values(FONTS)
  .map(([name, weight]) => `<link rel="stylesheet" href="${pathToFileURL(path.join(folder, `node_modules/@fontsource/${name}/${weight}.css`)).href}">`)
  .join('');
const at = (left: number, top: number, width: number, height: number, body: string, style = ''): string =>
  `<div class="cell" style="left:${String(left)}px;top:${String(top)}px;width:${String(width)}px;height:${String(height)}px;${style}">${body}</div>`;

let html = '';
SIGNS.forEach(([name, below, , font, kind], i) => {
  const [left, top] = [(i % COLUMNS) * WIDTH, Math.floor(i / COLUMNS) * HEIGHT];
  const family = `font-family:'${FONTS[font][2]}';font-weight:${FONTS[font][1]}`;
  const size = kind === 'large' ? 68 : below === '' || kind === 'civic' ? 50 : font === 'script' ? 34 : font === 'lobster' ? 40 : 42;
  html += at(left, top, WIDTH, HEIGHT, `<span class="fit" data-id="${id(name)}" style="${family};font-size:${String(size)}px">${name}</span>${below ? `<span class="fit small">${below}</span>` : ''}`);
});
const top = Math.ceil(SIGNS.length / COLUMNS) * HEIGHT + 8;
const ghostWidth = 400;
ROWS.forEach((rows, i) => {
  html += at(i * ghostWidth, top, ghostWidth, 240, rows.map(([text, size]) => `<span class="fit" style="font-family:Oswald;font-weight:600;font-size:${String(size)}px;line-height:1.15">${text}</span>`).join(''));
});
BOARDS.forEach(([, , body], i) => {
  html += at(ROWS.length * ghostWidth + i * 160, top, 156, 212, body);
});

const page = `<!doctype html><meta charset="utf-8">${links}<style>
  body { margin: 0; background: transparent }
  .cell { position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; box-sizing: border-box; color: #fff }
  span { white-space: nowrap; line-height: 1.05; padding: 0 6px }
  .small { margin-top: 2px; font: 600 17px 'Montserrat'; line-height: 1.2; letter-spacing: .02em; font-weight: 700 }
  .b { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: Oswald; gap: 3px }
  .b b { font-weight: 600; font-size: 34px; line-height: 1.1 }
  .b i { font: 700 11px Montserrat; white-space: nowrap }
</style>${html}<script>
  for (const s of document.querySelectorAll('.fit')) {
    const room = s.parentElement.clientWidth - 8;
    if (s.scrollWidth > room) s.style.fontSize = parseFloat(getComputedStyle(s).fontSize) * room / s.scrollWidth + 'px';
  }
</script>`;
const file = path.join(folder, 'sheet.html');
writeFileSync(file, page);

const browser = await launchSoftware();
const tab = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
await tab.goto(pathToFileURL(file).href);
await tab.evaluate(async () => {
  await document.fonts.ready;
});
await tab.reload();
await tab.evaluate(async () => {
  await document.fonts.ready;
});
const png = await tab.screenshot({ omitBackground: true });
/** How much of each sign's cell the letters fill, so that they can be set tightly on a fascia. */
const filled = await tab.evaluate(() =>
  [...document.querySelectorAll('.cell')].map((cell) =>
    Math.max(...[...cell.children].map((child) => child.getBoundingClientRect().width)),
  ),
);
await browser.close();

const add = (name: string, trades: string, left: number, cellTop: number, width: number, height: number): void => {
  const uv = [left, cellTop + height, left + width, cellTop].map((value) => Number(((value + MARGIN) / ATLAS).toFixed(5)));
  cells.push({ id: name, trades: trades.split(' '), uv: uv as Cell['uv'], aspect: Number((width / height).toFixed(3)) });
};
SIGNS.forEach(([name, , trades], i) => {
  const width = Math.min(WIDTH, Math.ceil(filled[i] ?? WIDTH) + 4);
  add(id(name), trades, (i % COLUMNS) * WIDTH + (WIDTH - width) / 2, Math.floor(i / COLUMNS) * HEIGHT, width, HEIGHT);
});
ROWS.forEach((_, i) => {
  add(`ghost-${String(i + 1)}`, 'ghost', i * ghostWidth, top, ghostWidth, 240);
});
BOARDS.forEach(([name, trades], i) => {
  add(name, trades, ROWS.length * ghostWidth + i * 160, top, 156, 212);
});

writeFileSync(path.join(ROOT, 'assets/buildings/signs/art.png'), png);
writeFileSync(
  path.join(ROOT, 'src/world/buildings/signs.json'),
  `[\n${cells.map((cell) => `  ${JSON.stringify(cell)}`).join(',\n')}\n]\n`,
);
console.log(`${String(cells.length)} signs, art.png ${sha256(png)}`);

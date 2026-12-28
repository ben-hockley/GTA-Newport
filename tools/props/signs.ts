/** The pictures of the sign atlas, as SVG. Place names are those of `data/map/names.json`, and every shop and brand is invented. */

export interface Picture {
  width: number;
  height: number;
  svg: string;
}

const FONT = 'font-family="Liberation Sans, Arial, sans-serif"';
const n = (value: number): string => String(Number(value.toFixed(2)));
const escape = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

type Anchor = 'start' | 'middle' | 'end';
/** Text that shrinks to fit `width`. `y` is its baseline. */
function text(value: string, x: number, y: number, size: number, width: number, fill = '#fff', anchor: Anchor = 'middle', weight = 700): string {
  const wide = Array.from(value).reduce((sum, c) => sum + (/[MWmw]/.test(c) ? 0.86 : /[ilj.,'’I:|]/.test(c) ? 0.3 : /[A-Z0-9]/.test(c) ? 0.69 : 0.56), 0);
  const fitted = Math.min(size, width / wide);
  return `<text x="${n(x)}" y="${n(y)}" font-size="${n(fitted)}" ${FONT} font-weight="${String(weight)}" fill="${fill}" text-anchor="${anchor}">${escape(value)}</text>`;
}
const box = (x: number, y: number, w: number, h: number, fill: string, more = ''): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${more}/>`;
const ring = (r: number, fill: string, more = ''): string => `<circle cx="112" cy="112" r="${n(r)}" fill="${fill}" ${more}/>`;
const draw = (d: string, stroke: string, width: number, fill = 'none'): string =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${n(width)}" fill="${fill}" stroke-linecap="butt" stroke-linejoin="miter"/>`;

const RED = '#b3202a';
const BLUE = '#1d4f91';
const GREEN = '#00603f';
const YELLOW = '#e5b21c';
const BROWN = '#5f3a22';
const INK = '#17181a';
const WHITE = '#e9e8e2';

const round = (body: string, ground = WHITE): Picture => ({ width: 224, height: 224, svg: box(0, 0, 224, 224, ground) + body });
const limit = (value: string): Picture => round(ring(112, WHITE) + ring(96, WHITE, `stroke="${RED}" stroke-width="24"`) + text(value, 112, 156, 122, 150, INK));
const banned = (body: string): Picture =>
  round(ring(96, WHITE, `stroke="${RED}" stroke-width="22"`) + body + draw('M44 44 L180 180', RED, 20));
const order = (body: string): Picture => round(ring(112, BLUE) + body, BLUE);
/** A warning triangle drawn into a square; the mesh cuts off the corners. */
const warning = (body: string): Picture => round(draw('M112 24 L206 194 L18 194 Z', RED, 24, WHITE) + body, RED);
const arrow = (x: number, y: number, turn: number, size: number, fill: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${n(size)})"><path d="M-0.11 0.5 V-0.08 H-0.34 L0 -0.5 L0.34 -0.08 H0.11 V0.5 Z" fill="${fill}"/></g>`;
const person = (x: number, y: number, s: number, fill: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})" fill="${fill}" stroke="${fill}"><circle cx="0" cy="-42" r="9"/><path d="M0 -32 L-3 0 L-16 38 M-1 0 L15 36 M-1 -28 L-20 -6 M0 -28 L18 -8" stroke-width="9" fill="none" stroke-linecap="round"/></g>`;

/** Welsh above English, as on newer signs in Newport. */
function direction(rows: readonly (readonly [welsh: string, english: string, road: string, turn: number])[]): Picture {
  const height = 512;
  const row = (height - 24) / rows.length;
  let svg = box(0, 0, 768, height, GREEN) + box(9, 9, 750, height - 18, 'none', `rx="22" stroke="${WHITE}" stroke-width="7"`);
  rows.forEach(([welsh, english, road, turn], i) => {
    const y = 12 + i * row;
    if (i > 0) svg += box(9, y - 3, 750, 6, WHITE);
    const left = turn < 0;
    const x = left ? 132 : 40;
    const width = road ? 440 : 590;
    svg += arrow(left ? 72 : 696, y + row / 2, turn, 104, WHITE);
    svg += text(welsh, x, y + row * 0.43, 66, width, WHITE, 'start') + text(english, x, y + row * 0.85, 66, width, WHITE, 'start');
    if (road) svg += text(road, left ? 735 : 632, y + row * 0.63, 58, 130, YELLOW, 'end');
  });
  return { width: 768, height, svg };
}

function finger(welsh: string, english: string, fill: string, left: boolean): Picture {
  const x = left ? 66 : 30;
  return {
    width: 416,
    height: 96,
    svg: box(0, 0, 416, 96, fill) + arrow(left ? 34 : 382, 48, left ? -90 : 90, 50, WHITE) + text(welsh, x, 42, 36, 318, WHITE, 'start') + text(english, x, 82, 36, 318, WHITE, 'start'),
  };
}

const plate = (welsh: string, english: string, code: string): Picture => ({
  width: 448,
  height: 112,
  svg:
    box(0, 0, 448, 112, WHITE) + box(4, 4, 440, 104, 'none', `stroke="${INK}" stroke-width="4"`) +
    text(welsh.toUpperCase(), 20, 49, 40, 408, INK, 'start') + text(english.toUpperCase(), 20, 95, 40, 330, INK, 'start') + text(code, 430, 95, 24, 80, '#9a2a2c', 'end'),
});

const poster = (body: string, fill: string): Picture => ({ width: 288, height: 448, svg: box(0, 0, 288, 448, fill) + body });
const board = (body: string, fill: string): Picture => ({ width: 256, height: 400, svg: box(0, 0, 256, 400, fill) + body });
const label = (width: number, height: number, fill: string, ink: string, lines: readonly string[], size = 1): Picture => ({
  width,
  height,
  svg: box(0, 0, width, height, fill) + lines.map((line, i) => text(line, width / 2, (height / (lines.length + 0.3)) * (i + 0.95), (height / (lines.length + 0.3)) * 0.8 * size, width * 0.9, ink)).join(''),
});
const lines = (count: number, x: number, y: number, w: number, gap: number, h: number, fill: string): string =>
  Array.from({ length: count }, (_, i) => box(x, y + i * gap, w * (0.7 + 0.3 * Math.abs(Math.sin(i * 2.3))), h, fill)).join('');

function timetable(): Picture {
  let svg = box(0, 0, 224, 320, WHITE) + box(0, 0, 224, 44, '#0c5c58') + text('Amserlen  Timetable', 112, 30, 22, 200);
  for (let c = 0; c < 6; c++) for (let r = 0; r < 17; r++) svg += box(12 + c * 34, 58 + r * 15, 24, 7, r % 4 === 0 ? '#5a6062' : '#a4a8a6');
  return { width: 224, height: 320, svg };
}

function map(): Picture {
  const river = draw('M210 40 C150 110 250 170 190 260 S250 360 210 420', '#7ea6b8', 34);
  const streets = ['M20 120 L268 150', 'M40 60 L90 400', 'M120 50 L150 410', 'M20 230 L268 240', 'M20 330 L268 310', 'M70 180 L260 90'].map((d) => draw(d, '#fff', 9)).join('');
  return poster(river + streets + box(0, 0, 288, 56, BLUE) + text('Dinas Borthladd  Port City', 144, 38, 27, 260) + `<circle cx="132" cy="236" r="9" fill="${RED}"/>`, '#cfcdb8');
}

const stripes = (a: string, b: string, width: number, height: number, slant: number, pitch: number): Picture => {
  let svg = box(0, 0, width, height, a);
  for (let x = -height; x < width + height; x += pitch) svg += `<path d="M${n(x)} 0 h${n(pitch / 2)} l${n(slant)} ${n(height)} h${n(-pitch / 2)} Z" fill="${b}"/>`;
  return { width, height, svg };
};

export const SIGNS = {
  'limit-20': limit('20'),
  'limit-30': limit('30'),
  'limit-40': limit('40'),
  'no-entry': round(ring(112, RED) + box(30, 88, 164, 48, WHITE), RED),
  'give-way': {
    width: 224,
    height: 224,
    svg: box(0, 0, 224, 224, RED) + draw('M12 24 L212 24 L112 198 Z', RED, 24, WHITE) + text('ILDIWCH', 112, 76, 30, 110, INK) + text('GIVE WAY', 112, 106, 24, 84, INK),
  },
  stop: { width: 224, height: 224, svg: box(0, 0, 224, 224, RED) + text('STOP', 112, 140, 80, 190) },
  'keep-left': order(arrow(112, 112, 225, 176, WHITE)),
  'ahead-only': order(arrow(112, 112, 0, 180, WHITE)),
  'no-left': banned(draw('M140 176 V104 H92', INK, 20) + draw('M100 72 L58 104 L100 136 Z', INK, 1, INK)),
  'no-waiting': { width: 224, height: 224, svg: box(0, 0, 224, 224, RED) + ring(90, BLUE) + draw('M48 48 L176 176', RED, 22) },
  cycles: order(`<g stroke="${WHITE}" stroke-width="9" fill="none"><circle cx="66" cy="136" r="31"/><circle cx="158" cy="136" r="31"/><path d="M66 136 L92 84 H138 L158 136 M92 84 L112 136 H66 M112 136 L138 84 M84 84 H100 M132 70 H148"/></g>`),
  'warn-roundabout': warning([0, 120, 240].map((a) => `<g transform="rotate(${String(a)} 112 142)">${draw('M84 126 A32 32 0 0 1 136 121', INK, 13)}<path d="M128 104 L150 130 L120 134 Z" fill="${INK}"/></g>`).join('')),
  'warn-children': warning(person(94, 146, 0.95, INK) + person(134, 152, 0.8, INK)),
  'warn-works': warning(person(96, 146, 0.95, INK) + draw('M126 184 Q148 142 172 184 Z', INK, 1, INK) + draw('M104 124 L140 160', INK, 7)),
  'warn-humps': warning(draw('M56 176 H78 Q112 112 146 176 H168', INK, 12)),
  parking: { width: 160, height: 224, svg: box(0, 0, 160, 224, BLUE) + text('P', 80, 124, 140, 130) + text('Talu ac arddangos', 80, 166, 20, 144) + text('Pay and display', 80, 194, 20, 144) },
  'bus-lane': { width: 224, height: 224, svg: box(0, 0, 224, 224, BLUE) + text('Lôn', 60, 82, 38, 90) + text('fysiau', 60, 122, 38, 96) + text('Bus', 60, 166, 38, 90) + text('lane', 60, 204, 38, 96) + box(118, 18, 10, 188, WHITE) + arrow(174, 112, 0, 150, WHITE) },
  'one-way': { width: 384, height: 128, svg: box(0, 0, 384, 128, BLUE) + arrow(192, 64, 90, 300, WHITE) + text('Unffordd  One way', 186, 72, 24, 190, BLUE) },
  'zone-20': { width: 160, height: 224, svg: box(0, 0, 160, 224, WHITE) + `<g transform="translate(16 10) scale(0.57)">${ring(96, WHITE, `stroke="${RED}" stroke-width="24"`)}${text('20', 112, 156, 122, 150, INK)}</g>` + text('PARTH', 80, 176, 38, 140, INK) + text('ZONE', 80, 212, 38, 140, INK) },
  'direction-1': direction([['Canol y ddinas', 'City centre', '', 0], ['Caerdydd', 'Cardiff', 'A48', -90], ['Cas-gwent', 'Chepstow', 'A48', 90]]),
  'direction-2': direction([['Caerlleng', 'Caerlegion', 'B4596', -90], ['Y Dociau', 'Docks', 'A4042', 90], ['Ysbyty', 'Hospital', '', 90]]),
  'finger-1': finger('Yr Orsaf', 'Station', BLUE, true),
  'finger-2': finger("Theatr Glan yr Afon", 'Riverside Theatre', BROWN, false),
  'finger-3': finger('Y Farchnad', 'Market', BLUE, false),
  'finger-4': finger('Y Castell', 'Castle', BROWN, true),
  'plate-1': plate('Stryd Fawr', 'High Street', 'PC20'),
  'plate-2': plate('Stryd Fasnachol', 'Commercial Street', 'PC20'),
  'plate-3': plate('Heol Cas-gwent', 'Chepstow Road', 'PC19'),
  'plate-4': plate('Heol Fasnachol', 'Commercial Road', 'PC20'),
  'bus-flag': { width: 224, height: 288, svg: box(0, 0, 224, 288, WHITE) + box(0, 0, 224, 118, '#0c5c58') + `<g fill="${WHITE}"><path d="M62 28 h100 v62 h-100 Z M70 90 h16 v10 h-16 Z M138 90 h16 v10 h-16 Z"/><path d="M70 38 h84 v24 h-84 Z" fill="#0c5c58"/></g>` + text('Safle bws', 112, 158, 34, 200, INK) + text('Bus stop', 112, 194, 34, 200, INK) + box(18, 212, 188, 5, '#0c5c58') + text('8A  20  42  74', 112, 258, 34, 196, '#0c5c58') },
  timetable: timetable(),
  map: map(),
  'ad-1': poster(`<circle cx="144" cy="170" r="104" fill="#d98b2b"/><path d="M96 110 h96 l-14 156 h-68 Z" fill="#f3ead2"/><path d="M102 150 h84 l-10 106 h-64 Z" fill="#6b3b1d"/>` + text('MWG MAWR', 144, 336, 50, 260, '#f3ead2') + text('Coffi go iawn. Proper coffee.', 144, 376, 20, 250, '#f3ead2', 'middle', 400), '#3a2a24'),
  'ad-2': poster(`<path d="M0 270 L70 180 L130 240 L200 130 L288 250 V448 H0 Z" fill="#2f5d57"/><path d="M0 330 Q144 270 288 340 V448 H0 Z" fill="#1f3f3e"/><circle cx="216" cy="82" r="34" fill="#f0d9a0"/>` + text('DIHANGWCH', 144, 372, 40, 256, '#f2efe4') + text('Get out more. Wye Valley by bus', 144, 408, 19, 256, '#f2efe4', 'middle', 400), '#c9a67c'),
  'ad-3': poster(box(24, 30, 240, 240, '#e6e2d6') + `<path d="M58 210 L86 130 H196 L230 210 Z" fill="#a3283a"/><circle cx="96" cy="214" r="24" fill="#222"/><circle cx="196" cy="214" r="24" fill="#222"/>` + text('USKSIDE MOTORS', 144, 330, 40, 252, '#f0ede2') + text('Dim ernes. No deposit.', 144, 372, 24, 240, '#e5b21c') + text('Spitty Road', 144, 410, 22, 200, '#f0ede2', 'middle', 400), '#27303a'),
  'aboard-1': board(text('BRECWAST', 128, 92, 44, 210, '#ece7d8') + text('BREAKFAST', 128, 140, 40, 210, '#ece7d8') + draw('M40 164 H216', '#d8a13a', 5) + text('£4.95', 128, 246, 76, 200, '#e0b04a') + text('Drwy’r dydd', 128, 306, 30, 200, '#ece7d8', 'middle', 400) + text('All day', 128, 344, 30, 200, '#ece7d8', 'middle', 400), '#22282a'),
  'aboard-2': board(box(0, 0, 256, 110, '#a3283a') + text('FFONAU', 128, 54, 42, 220) + text('PHONES', 128, 96, 40, 220) + text('Sgriniau', 128, 180, 40, 220, INK) + text('Screens', 128, 222, 40, 220, INK) + text('£25', 128, 320, 92, 210, '#a3283a') + text('Tra byddwch yn aros', 128, 366, 20, 220, INK, 'middle', 400), WHITE),
  'aboard-3': board(text('TORRI GWALLT', 128, 80, 36, 226, '#1f3247') + text('BARBER', 128, 134, 54, 226, '#1f3247') + `<g transform="translate(98 164)"><rect width="60" height="150" rx="8" fill="#eee"/><path d="M0 30 L60 0 V30 L0 60 Z M0 120 L60 90 V120 L0 150 Z" fill="#a3283a"/><path d="M0 75 L60 45 V75 L0 105 Z" fill="${BLUE}"/></g>` + text('AR AGOR  OPEN', 128, 370, 30, 220, '#a3283a'), '#d9d3c0'),
  litter: label(192, 64, INK, '#d2ab55', ['SBWRIEL', 'LITTER']),
  recycle: label(192, 96, '#2d6b43', WHITE, ['AILGYLCHU', 'RECYCLING']),
  grit: label(256, 96, YELLOW, INK, ['GRAEAN', 'GRIT']),
  post: label(192, 64, RED, '#d9b562', ['POST'], 1.15),
  phone: label(320, 64, '#efe9d3', INK, ['FFÔN  TELEPHONE']),
  'phone-modern': label(320, 64, '#3b4247', WHITE, ['Ffôn  Phone']),
  danger: {
    width: 128,
    height: 176,
    svg: box(0, 0, 128, 176, YELLOW) + draw('M64 14 L116 100 H12 Z', INK, 7, YELLOW) + `<path d="M70 32 L48 68 H62 L56 94 L82 56 H67 Z" fill="${INK}"/>` + text('PERYGL', 64, 124, 21, 112, INK) + text('MARWOLAETH', 64, 143, 21, 116, INK) + text('Danger of death', 64, 164, 15, 114, INK),
  },
  meter: { width: 128, height: 224, svg: box(0, 0, 128, 224, '#22333f') + box(14, 14, 100, 46, '#93a58c') + lines(3, 22, 22, 74, 12, 5, '#33402f') + box(14, 74, 100, 26, WHITE) + text('TALU  PAY', 64, 93, 18, 94, INK) + Array.from({ length: 12 }, (_, i) => box(20 + (i % 3) * 32, 112 + Math.floor(i / 3) * 24, 24, 17, i === 11 ? '#3f8f4b' : '#c9ccca')).join('') },
  closed: { width: 416, height: 192, svg: box(0, 0, 416, 192, RED) + text('FFORDD AR GAU', 208, 84, 50, 380) + text('ROAD CLOSED', 208, 150, 50, 380) },
  footway: { width: 288, height: 192, svg: box(0, 0, 288, 192, BLUE) + arrow(48, 96, -90, 70, WHITE) + text('Cerddwyr', 184, 84, 44, 186) + text('Pedestrians', 184, 140, 44, 186) },
  skip: label(256, 80, '#d0a21d', INK, ['SGIPIAU GWENT']),
  waste: label(256, 80, '#e8e6de', '#28543a', ['WYSG WASTE']),
  hoarding: { width: 256, height: 192, svg: box(0, 0, 256, 192, WHITE) + box(0, 0, 256, 52, YELLOW) + text('RHYBUDD  WARNING', 128, 37, 26, 236, INK) + text('Safle adeiladu', 128, 98, 28, 230, INK) + text('Construction site', 128, 130, 28, 230, INK) + text('Cadwch allan. Keep out.', 128, 168, 20, 230, RED) },
  chevron: stripes(WHITE, RED, 384, 96, 0, 96),
  hazard: stripes(YELLOW, INK, 256, 64, 64, 64),
  bilingual: { width: 256, height: 128, svg: box(0, 0, 256, 128, WHITE) + text('DIM BEICIO', 128, 54, 36, 236, INK) + text('NO CYCLING', 128, 102, 36, 236, INK) },
  number: label(64, 64, WHITE, INK, ['27']),
  'number-2': label(64, 64, WHITE, INK, ['114']),
} as const satisfies Record<string, Picture>;

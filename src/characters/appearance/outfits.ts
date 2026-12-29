/** Who people are and what they wear: everyday British clothes, and the uniforms of each role. */
import type { Appearance, Worn } from './assemble.ts';
import { type FaceInfo, KITS } from './kit.ts';
import { pick, seeded, weighted } from './random.ts';

export const ROLES = ['civilian', 'police', 'armedPolice', 'paramedic', 'shopWorker', 'dockWorker', 'security', 'student', 'pensioner', 'motorcyclist'] as const;
export type Role = (typeof ROLES)[number];
type Sex = 'male' | 'female';
type Random = () => number;
type Colors = readonly number[];

// Muted, as clothes on a high street are. Bright ones are rare on purpose.
const DARK: Colors = [0x23262c, 0x1f2a3d, 0x2b2b2d, 0x303a34, 0x3a2f2c, 0x2c3140];
const MUTED: Colors = [0x5a6068, 0x6f7a80, 0x4d5b4a, 0x7a6a55, 0x5c4a5c, 0x46566e, 0x8a8478, 0x6b3a3a, 0x3f5f66];
const SOFT: Colors = [0xb9b2a4, 0xa9b4bd, 0xc3a9a4, 0x9fae9c, 0xcfc8bb, 0x8f9fb5, 0xb59db0];
const WARM: Colors = [0x8c3b34, 0xa8752f, 0x7d4a2c, 0x96603c, 0x6e2f45];
const LIGHT: Colors = [0xd9d7d0, 0xc9ced3, 0xe0dbd0, 0xbfc9d6];
const BRIGHT: Colors = [0xb3262c, 0x1f4f9a, 0x1f7a5a, 0xd08a1e, 0x7a3f9a, 0xc2487a];
const DENIM: Colors = [0x2a3550, 0x3d4d6b, 0x4f6283, 0x1f2430, 0x6b7f9c];
const TROUSERS: Colors = [0x2a2c31, 0x3b3d42, 0x6d6250, 0x8a7a60, 0x2b3345, 0x4a4238];
const LEATHER: Colors = [0x17130f, 0x3a2416, 0x221a14, 0x55361f];
const TRAINERS: readonly (readonly [number, number])[] = [
  [0xd8d8d4, 0x9a9a98], [0xd8d8d4, 0x1f3f8a], [0x26272a, 0xc8c8c4], [0x55585c, 0xb3262c], [0x1d1f22, 0x3c3f44], [0xbfc4c8, 0x2c8a7a],
];
const CLUBS: readonly (readonly [number, number])[] = [
  [0xc48a1c, 0x1c1c1f], [0x1c1c1f, 0xc48a1c], [0xdcdcd8, 0x1c1c1f],
];

const HI_VIS = { yellow: 0xb8d422, orange: 0xe0611a } as const;
const NAVY = 0x171c28;
const BLACK = 0x16171a;
const AMBULANCE_GREEN = 0x1c4a34;

const HAIR = {
  black: [0x0d0b0b, 0x15100d],
  usual: [0x1a120d, 0x2b1b12, 0x3b2617, 0x553720, 0x7a5533, 0xa3804f, 0x5a2a16, 0xb79a68],
  grey: [0x6a6763, 0x8d8a85, 0xb4b1ab, 0xc9c7c2],
} as const;
const EYES = { light: [0x546a7a, 0x5a6f6d, 0x55614c, 0x6a5a3e, 0x46331f], dark: [0x2e1c10, 0x3a2414] } as const;

/** Faces whose hair is black unless it is grey, and the styles that suit each one's texture. */
const BLACK_HAIRED: ReadonlySet<string> = new Set(['marcus', 'imran', 'wei', 'grace', 'priya', 'lin']);
const STYLES: Record<string, readonly string[]> = {
  marcus: ['afro', 'crop', 'crop', ''],
  grace: ['afro', 'braid', 'bun', ''],
  dai: ['short', 'swept', 'crop', ''],
  terry: ['crop', 'crop', 'short', ''],
  gareth: ['short', 'crop', 'swept', 'short'],
  rhys: ['mop', 'swept', 'short', 'crop'],
  imran: ['short', 'swept', 'crop', 'mop'],
  wei: ['short', 'mop', 'swept', 'crop'],
  maureen: ['updo', 'curled-bob', 'blunt-bob', 'bun'],
  carol: ['blunt-bob', 'loose-bob', 'ponytail', 'curled-bob'],
};
const LONG_STYLES = ['long', 'shoulder', 'ponytail', 'bun', 'braid', 'blunt-bob', 'curled-bob', 'loose-bob'] as const;

const wear = (piece: string, first: number, second = 0x808080, look?: string): Worn => ({ piece, colors: [first, second], ...(look ? { look } : {}) });
const trainers = (random: Random): Worn => {
  const [first, second] = pick(random, TRAINERS);
  return wear(random() < 0.65 ? 'trainers' : 'slip-ons', first, second);
};
const leather = (piece: string) => (random: Random): Worn => wear(piece, pick(random, LEATHER));
const jeans = (random: Random): Worn => wear(random() < 0.5 ? 'jeans' : 'washed-jeans', pick(random, DENIM));
const trousers = (random: Random): Worn => wear('trousers', pick(random, TROUSERS));
const casualLegs = (random: Random): Worn => weighted(random, [[6, jeans], [2, trousers], [2, joggers]] as const)(random);
const joggers = (random: Random): Worn => wear('joggers', pick(random, DARK.concat(0x5a5d62)), 0xc8c8c4);

type Outfit = (random: Random) => Worn[];

const SHARED: readonly (readonly [number, Outfit])[] = [
  [3, (r) => [wear('hoodie', pick(r, [...DARK, ...MUTED, ...WARM]), 0xc0c0bc), casualLegs(r), trainers(r)]],
  [3, (r) => [wear('puffer', weighted(r, [[5, pick(r, DARK)], [2, pick(r, MUTED)], [1, pick(r, BRIGHT)]])), casualLegs(r), trainers(r)]],
  [3, (r) => [wear('parka', pick(r, [0x3c4432, 0x23293a, 0x5a4d3a, 0x2a2b2e, 0x4a4f55]), 0x3a322a), casualLegs(r), r() < 0.5 ? trainers(r) : leather('boots')(r)]],
  [2, (r) => {
    const color = pick(r, [0x1f2a4a, 0x23262c, 0x4a4d52, 0x5a1f28, 0x1f3f3a]);
    return [wear('tracktop', color, 0xd0d0cc), wear('joggers', r() < 0.7 ? color : BLACK, 0xd0d0cc), trainers(r)];
  }],
  [3, (r) => [wear('jumper', pick(r, [...MUTED, ...WARM, ...SOFT])), casualLegs(r), r() < 0.5 ? trainers(r) : leather('oxfords')(r)]],
  [2, (r) => [wear('tee', pick(r, [...LIGHT, ...MUTED, ...DARK]), 0xc8c8c4), casualLegs(r), trainers(r)]],
  [1, (r) => {
    const [first, second] = pick(r, CLUBS);
    return [wear('tee', first, second, 'football'), r() < 0.7 ? jeans(r) : joggers(r), trainers(r)];
  }],
  [2, (r) => {
    const color = pick(r, [0x23262e, 0x1e2536, 0x43464c, 0x4a443c]);
    return [wear('suit-jacket', color, pick(r, [...WARM, 0x22345a, 0x3a4a3a])), wear('trousers', color), leather('oxfords')(r)];
  }],
];

const CASUAL: Record<Sex, readonly (readonly [number, Outfit])[]> = {
  male: [
    ...SHARED,
    [2, (r) => [wear('field-jacket', pick(r, [0x4a4a38, 0x2c3444, 0x5a4a38, 0x3a3c40]), pick(r, [...MUTED, ...WARM])), casualLegs(r), leather('boots')(r)]],
    [2, (r) => [wear('crewneck', pick(r, [...MUTED, ...SOFT, ...DARK])), casualLegs(r), trainers(r)]],
    [2, (r) => [wear('polo', pick(r, [...MUTED, ...DARK, ...WARM])), r() < 0.25 ? wear('shorts', pick(r, TROUSERS), 0x808080) : casualLegs(r), trainers(r)]],
    [1.5, (r) => {
      const [first, second] = pick(r, CLUBS);
      return [wear('polo', first, second, 'rugby'), jeans(r), trainers(r)];
    }],
    [1.5, (r) => [wear('shirt', pick(r, [0x9fb4cf, 0xc9a9a9, 0xb8c4b0, 0xd0d0cc]), 0x808080, 'stripe'), trousers(r), leather('oxfords')(r)]],
    [1, (r) => [wear('shirt-tie', pick(r, LIGHT), pick(r, [0x1f2f5a, 0x6a1f2a, 0x2a4a3a])), trousers(r), leather('oxfords')(r)]],
  ],
  female: [
    ...SHARED,
    [3, (r) => [wear('sweatshirt', pick(r, [...SOFT, ...MUTED, ...WARM])), r() < 0.5 ? leggings(r) : jeans(r), trainers(r)]],
    [2, (r) => [wear('puffer', pick(r, [...DARK, ...SOFT])), leggings(r), trainers(r)]],
    [2, (r) => [wear('blouse', pick(r, [...LIGHT, ...SOFT, ...WARM])), casualLegs(r), leather('flats')(r)]],
    [2.5, (r) => [wear('tee', pick(r, [...LIGHT, ...SOFT, ...DARK]), 0x9a9a96), wear('cardigan', pick(r, [...MUTED, ...DARK, ...WARM])), casualLegs(r), r() < 0.5 ? leather('flats')(r) : trainers(r)]],
    [1.5, (r) => [wear('shirt', pick(r, [0x9fb4cf, 0xc9a9b4, 0xd0d0cc]), 0x808080, 'stripe'), wear('pencil-skirt', pick(r, DARK)), leather('flats')(r)]],
    [1.5, (r) => [wear('jumper', pick(r, [...SOFT, ...WARM, ...MUTED])), wear('skirt', pick(r, [...DARK, ...WARM, 0x5a4a38])), leather('boots')(r)]],
  ],
};
function leggings(random: Random): Worn {
  return wear('leggings', pick(random, [BLACK, BLACK, 0x23262e, 0x3a3f4a]), 0x5a5d62);
}

/** What each job issues, before hats. */
/** Plain and black: a T-shirt's print would show between the edges of the vest. */
const underArmour = (sex: 'male' | 'female'): Worn => wear(sex === 'male' ? 'polo' : 'sweatshirt', BLACK);

const UNIFORMS: Record<Exclude<Role, 'civilian' | 'student' | 'pensioner'>, (random: Random, sex: Sex) => Worn[]> = {
  police: (r, sex) =>
    r() < 0.6
      ? [wear('parka', HI_VIS.yellow, NAVY, 'police'), wear('work-trousers', BLACK), wear('boots', 0x121110)]
      : [underArmour(sex), wear('body-armour', NAVY, 0x808080, 'police'), wear('work-trousers', BLACK), wear('boots', 0x121110)],
  armedPolice: (_r, sex) => [underArmour(sex), wear('body-armour', 0x22252b, 0x808080, 'police'), wear('work-trousers', 0x1d2026), wear('boots', 0x121110), wear('helmet', 0x22252b)],
  paramedic: () => [wear('parka', AMBULANCE_GREEN, HI_VIS.yellow, 'ambulance'), wear('work-trousers', AMBULANCE_GREEN), wear('boots', 0x121110)],
  shopWorker: (r, sex) => {
    // Every invented shop dresses its staff in its own colour.
    const shop = pick(r, [0x1f5a4a, 0x7a2433, 0x2a3f7a, 0xb0601c]);
    return [sex === 'male' ? wear('polo', shop) : wear('overshirt', shop), wear('trousers', 0x23252a), wear(sex === 'male' ? 'oxfords' : 'flats', 0x17130f)];
  },
  motorcyclist: (r, sex) => [
    sex === 'male' && r() < 0.5 ? wear('field-jacket', pick(r, [0x17181a, 0x2a1d16]), BLACK) : wear('puffer', pick(r, [0x17181a, 0x17181a, 0x5a1a1a, 0x1d2c4a])),
    r() < 0.5 ? jeans(r) : wear('work-trousers', 0x17181a),
    wear('boots', 0x121110),
  ],
  dockWorker: (r, sex) => {
    const bright = pick(r, [HI_VIS.orange, HI_VIS.orange, HI_VIS.yellow]);
    const boots = wear('boots', 0x4a3220);
    return weighted<() => Worn[]>(r, [
      [3, () => [wear('parka', bright, NAVY, 'hivis'), wear('work-trousers', bright, NAVY, 'hivis'), boots]],
      [2, () => [wear(sex === 'male' ? 'jumper' : 'sweatshirt', pick(r, DARK)), wear('hivis-vest', bright), wear('work-trousers', NAVY), boots]],
      [sex === 'male' ? 2 : 0, () => [wear('coveralls', pick(r, [0x23365a, 0x8a4a1c, 0x3a3d42])), wear('hivis-vest', bright), boots]],
    ])();
  },
  security: (r, sex) => {
    const boots = wear('boots', 0x121110);
    return r() < 0.5
      ? [wear('parka', HI_VIS.yellow, BLACK, 'hivis'), wear('work-trousers', BLACK), boots]
      : [wear(sex === 'male' ? 'jumper' : 'sweatshirt', BLACK), wear('hivis-vest', HI_VIS.yellow), wear('work-trousers', BLACK), boots];
  },
};

const STUDENT: readonly (readonly [number, Outfit])[] = [
  [3, (r) => [wear('hoodie', pick(r, [...MUTED, ...SOFT, ...WARM, ...DARK]), 0xc0c0bc), r() < 0.7 ? jeans(r) : joggers(r), trainers(r)]],
  [2, (r) => [wear('puffer', pick(r, [...DARK, ...MUTED])), jeans(r), trainers(r)]],
  [2, (r) => [wear('tee', pick(r, [...LIGHT, ...MUTED]), 0xc8c8c4), jeans(r), trainers(r)]],
  [2, (r) => [wear('jumper', pick(r, [...SOFT, ...WARM])), jeans(r), trainers(r)]],
];
const PENSIONER: Record<Sex, readonly (readonly [number, Outfit])[]> = {
  male: [
    [2, (r) => [wear('crewneck', pick(r, [...MUTED, ...WARM])), trousers(r), leather('oxfords')(r)]],
    [2, (r) => [wear('field-jacket', pick(r, [0x5a5240, 0x4a4a44, 0x3a4048]), pick(r, MUTED)), trousers(r), leather('oxfords')(r)]],
    [2, (r) => [wear('parka', pick(r, [0x6a604c, 0x3a4456, 0x4d5348]), 0x3a322a), trousers(r), leather('oxfords')(r)]],
    [1, (r) => [wear('shirt', pick(r, [0x9fb4cf, 0xb8c4b0]), 0x808080, 'stripe'), trousers(r), leather('oxfords')(r)]],
  ],
  female: [
    [3, (r) => [wear('jumper', pick(r, [...SOFT, ...WARM])), wear('skirt', pick(r, [...MUTED, ...DARK])), leather('flats')(r)]],
    [2, (r) => [wear('blouse', pick(r, [...SOFT, ...LIGHT])), trousers(r), leather('flats')(r)]],
    [2, (r) => [wear('parka', pick(r, [0x7a5a6a, 0x5a6a7a, 0x6a604c, 0x5a2f3a]), 0x3a322a), trousers(r), leather('flats')(r)]],
    [2, (r) => [wear('jumper', pick(r, SOFT)), wear('cardigan', pick(r, [...MUTED, ...WARM])), trousers(r), leather('flats')(r)]],
  ],
};

function chooseBody(random: Random, sex: Sex, role: Role): number {
  const { bodies } = KITS[sex];
  const shares: Record<string, number> = { average: 4, slim: 2.5, stocky: 2, curvy: 2.5, heavy: 1.6, athletic: 1.5, old: 0.9 };
  const allowed = (name: string): number => {
    if (role === 'pensioner') return name === 'old' ? 4 : name === 'heavy' || name === 'average' ? 1 : 0;
    if (role === 'civilian') return shares[name] ?? 1;
    if (name === 'old') return 0;
    if (role === 'student') return name === 'heavy' ? 0.5 : (shares[name] ?? 1);
    if (role === 'armedPolice') return name === 'heavy' ? 0 : (shares[name] ?? 1);
    return shares[name] ?? 1;
  };
  return weighted(random, bodies.map((name, i) => [allowed(name), i] as const));
}

/** Faces are as heavy and as old as the bodies they go on. */
function chooseFace(random: Random, sex: Sex, role: Role, body: string): number {
  const heavy = body === 'heavy' ? 1 : body === 'slim' || body === 'athletic' ? -1 : 0;
  const fits = (face: FaceInfo): number => {
    const old = face.age > 0.8;
    if (role === 'pensioner' || body === 'old') return old ? 4 : face.age > 0.68 ? 1 : 0;
    if (old) return body === 'average' && role === 'civilian' ? 0.4 : 0;
    if (role === 'student' && face.age > 0.6) return 0;
    if (face.weight > 0.75) return heavy > 0 ? 5 : heavy < 0 ? 0 : body === 'stocky' || body === 'curvy' ? 1 : 0.3;
    return heavy > 0 ? 0.5 : 1;
  };
  return weighted(random, KITS[sex].faces.map((face, i) => [fits(face), i] as const));
}

function chooseHair(random: Random, sex: Sex, face: FaceInfo): { style: string; color: number } {
  const styles = STYLES[face.name] ?? LONG_STYLES;
  const wanted = pick(random, styles);
  // Someone without a style of their own is bald or shaved.
  const style = wanted in KITS[sex].pieces ? wanted : '';
  const grey = random() < { none: 0.02, some: 0.4, most: 0.95 }[face.grey];
  const natural = BLACK_HAIRED.has(face.name) ? HAIR.black : HAIR.usual;
  return { style, color: pick<number>(random, grey ? HAIR.grey : natural) };
}

function chooseHat(random: Random, sex: Sex, role: Role): Worn | undefined {
  const plain = (piece: string, colors: Colors): Worn => wear(piece, pick(random, colors), 0xc8c8c4);
  switch (role) {
    case 'police': return random() < 0.85 ? wear('police-cap', BLACK) : undefined;
    case 'dockWorker': return random() < 0.8 ? wear('helmet', pick(random, [0xd8d8d2, 0xd8b41e, 0x2a5a9a])) : undefined;
    case 'security': return random() < 0.8 ? wear(random() < 0.6 ? 'baseball-cap' : 'beanie', BLACK, BLACK) : undefined;
    case 'pensioner': return sex === 'male' && random() < 0.45 ? plain('flat-cap', [0x5a5448, 0x3f4348, 0x6b5c45]) : undefined;
    case 'civilian':
    case 'student':
      if (random() < 0.1) return plain('beanie', [...DARK, ...MUTED, ...WARM]);
      return random() < 0.06 ? plain('baseball-cap', [...DARK, ...BRIGHT]) : undefined;
    default: return undefined;
  }
}

/** Someone of this role. The same seed always gives the same person. */
export function createAppearance(seed: number, role: Role = 'civilian', only?: Sex): Appearance {
  const random = seeded(seed);
  const men = role === 'dockWorker' ? 0.85 : role === 'security' ? 0.8 : role === 'armedPolice' ? 0.75 : role === 'motorcyclist' ? 0.85 : 0.5;
  const chance = random();
  const sex: Sex = only ?? (chance < men ? 'male' : 'female');
  const { bodies, faces } = KITS[sex];
  const body = chooseBody(random, sex, role);
  const face = chooseFace(random, sex, role, bodies[body] ?? '');
  const who = faces[face];
  if (!who) throw new Error('no such face');

  let worn: Worn[];
  if (role === 'civilian') worn = weighted(random, CASUAL[sex])(random);
  else if (role === 'student') worn = weighted(random, STUDENT)(random);
  else if (role === 'pensioner') worn = weighted(random, PENSIONER[sex])(random);
  else worn = UNIFORMS[role](random, sex);

  const hair = chooseHair(random, sex, who);
  // A closed helmet, from `rider-helmet.ts`, leaves no room for any.
  if (hair.style && role !== 'motorcyclist') worn.push(wear(hair.style, hair.color));
  const hat = chooseHat(random, sex, role);
  if (hat) worn.push(hat);
  if (random() < (who.age > 0.8 ? 0.6 : 0.16)) worn.push(wear('glasses', pick(random, [0x17171a, 0x3a2a1c, 0x5a5d62]), 0x808080));
  const eyes = pick<number>(random, BLACK_HAIRED.has(who.name) ? EYES.dark : EYES.light);
  return { kit: sex, body, face, hair: hair.color, eyes, worn };
}

/** What someone is remembered by: two people who share this look like duplicates. */
function likeness(a: Appearance, b: Appearance): number {
  const top = (person: Appearance): Worn | undefined => person.worn[0];
  const [mine, theirs] = [top(a), top(b)];
  const samePiece = mine?.piece === theirs?.piece && mine?.look === theirs?.look;
  const sameColor = samePiece && mine?.colors[0] === theirs?.colors[0];
  if (a.kit !== b.kit) return sameColor ? 2 : 0;
  return (a.face === b.face ? 1 : 0) + (samePiece ? 0.6 : 0) + (sameColor ? 2 : 0) + (a.face === b.face && a.hair === b.hair ? 0.5 : 0);
}

/**
 * People who will be seen together. Tries several of each and keeps the one least like the others, so
 * that nobody meets their double.
 */
export function createCrowd(seed: number, count: number, role: Role = 'civilian'): Appearance[] {
  const random = seeded(seed);
  const crowd: Appearance[] = [];
  while (crowd.length < count) {
    let best: Appearance | undefined;
    let least = Infinity;
    for (let i = 0; i < 12 && least > 0; i++) {
      const next = createAppearance(Math.floor(random() * 2 ** 31), role, crowd.length % 2 ? 'female' : 'male');
      const alike = crowd.reduce((most, other) => Math.max(most, likeness(next, other)), 0);
      if (alike < least) [best, least] = [next, alike];
    }
    if (best) crowd.push(best);
  }
  return crowd;
}

/** The player's own clothes. */
export const PLAYER: Appearance = {
  kit: 'player',
  body: 0,
  face: 0,
  hair: 0x2a1a11,
  eyes: 0x4a5a5c,
  worn: [wear('field-jacket', 0x2c3036, 0x6b3a34), wear('washed-jeans', 0x34415c), wear('boots', 0x3a2618), wear('short', 0x2a1a11)],
};

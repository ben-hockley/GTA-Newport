/**
 * The windows of the gun shops: what is for sale hangs behind bars under its own light, and a pistol the size of a
 * person hangs over the pavement. The building itself, with its paint and its sign, comes from `plan.json` of the
 * district. Two draw calls for each shop, and none from far away.
 */
import { BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, ExtrudeGeometry, Group, Matrix4, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, Shape, SRGBColorSpace, Vector2, Vector3 } from 'three/webgpu';
import { attribute } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WeaponId } from '../weapons/catalogue.ts';
import { modelOf } from '../weapons/models.ts';
import { type Place, type Shop, wayOf } from './places.ts';

/** Metres from the camera at which it is still drawn. */
const FAR = 130;
/**
 * Metres, of the old shopfronts in `src/world/buildings/styles/shopfront.ts`: the sill, the bar below the top panes,
 * the top of the glass, and how wide about a pane is.
 */
const [SILL, BAR, HEAD, PANE] = [0.57, 2.12, 2.65, 1.25];
/** Metres from the wall to the place in front of its door. */
const WALL = 0.7;
/** How far back things are, from the wall. The glass is at -0.15. */
const [BOARD_AT, GOODS_AT, BARS_AT] = [-0.12, -0.07, -0.025];

const COLOURS = { board: 0x9a8f74, groove: 0x7d7359, bars: 0x24272a, amber: 0xe0a01e, black: 0x141516, vest: 0x20242b, strip: 0xc9cdc8, red: 0x8e1f1c, green: 0x3e4b2c, card: 0xd8d0b8 } as const;
type Ink = keyof typeof COLOURS;

interface Look {
  readonly rough?: number;
  readonly metal?: number;
  /** Share of its colour that it gives off, so that it can be seen at night. */
  readonly glow?: number;
}

const tint = new Color();

/** What the shared material reads from every corner. */
function finished(geometry: BufferGeometry, ink: Ink | undefined, { rough = 0.7, metal = 0, glow = LAMP }: Look = {}): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  const { count } = flat.getAttribute('position');
  if (ink !== undefined) {
    tint.setHex(COLOURS[ink]);
    flat.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).map((_, i) => tint.toArray()[i % 3] ?? 0), 3));
    flat.setAttribute('look', new BufferAttribute(new Float32Array(count * 2).map((_, i) => (i % 2 === 0 ? rough : metal)), 2));
  }
  flat.setAttribute('glow', new BufferAttribute(new Float32Array(count).fill(glow), 1));
  return flat;
}

/** The lamp over the goods, and paint that is lit from inside. */
const [LAMP, LIT] = [0.08, 0.1];

const box = (ink: Ink, [x, y, z]: readonly [number, number, number], [wide, tall, deep]: readonly [number, number, number], look?: Look): BufferGeometry =>
  finished(new BoxGeometry(wide, tall, deep).translate(x, y, z), ink, look);

const [turn, move, size] = [new Quaternion(), new Vector3(), new Vector3()];

interface Pose {
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  /** Radians that the barrel points up. */
  readonly tilt?: number;
  /** The barrel points to the left as seen from the street, and not to the right. */
  readonly left?: boolean;
  /** Out over the street instead. */
  readonly out?: boolean;
  readonly scale?: number;
}

/** A weapon from the player's own hands, hung up by its middle. */
function arm(id: WeaponId, { x, y, z = GOODS_AT, tilt = 0, left = false, out = false, scale = 1 }: Pose, look: Look & { readonly ink?: Ink } = {}): BufferGeometry[] {
  const model = modelOf(id)?.object;
  if (!model) return [];
  model.updateMatrixWorld(true);
  const back = model.matrixWorld.clone().invert();
  const parts: BufferGeometry[] = [];
  model.traverse((child) => {
    if (child instanceof Mesh) parts.push((child as Mesh).geometry.clone().applyMatrix4(back.clone().multiply(child.matrixWorld)));
  });
  const whole = mergeGeometries(parts);
  whole.computeBoundingBox();
  const middle = whole.boundingBox?.getCenter(new Vector3()) ?? new Vector3();
  whole.translate(-middle.x, -middle.y, -middle.z);
  // Its barrel is along -z. The street is at +z here, and x runs to the right as seen from there.
  const about = out ? Math.PI : left ? Math.PI / 2 : -Math.PI / 2;
  turn.setFromEuler(new Euler(tilt, about, 0, 'YXZ'));
  whole.applyMatrix4(new Matrix4().compose(move.set(x, y, z), turn, size.setScalar(scale)));
  return [finished(whole, look.ink, look)];
}

/** A stab vest on a hanger, from the front. */
function vest(x: number, y: number): BufferGeometry[] {
  const half: readonly (readonly [number, number])[] = [[0, -0.3], [0.24, -0.3], [0.25, 0.02], [0.2, 0.1], [0.2, 0.3], [0.1, 0.33], [0.075, 0.24], [0, 0.2]];
  const outline = [...half, ...half.slice(1, -1).toReversed().map(([a, b]) => [-a, b] as const)].map(([a, b]) => new Vector2(a, b));
  const body = new ExtrudeGeometry(new Shape(outline), { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  const front = GOODS_AT + 0.022;
  return [
    finished(body.translate(x, y, GOODS_AT - 0.03), 'vest', { rough: 0.9 }),
    box('strip', [x, y - 0.16, front], [0.5, 0.045, 0.006], { rough: 0.35, glow: LIT }),
    box('strip', [x, y - 0.04, front], [0.5, 0.045, 0.006], { rough: 0.35, glow: LIT }),
    box('black', [x - 0.1, y + 0.08, front], [0.13, 0.1, 0.03], { rough: 0.9 }),
    box('black', [x + 0.1, y + 0.08, front], [0.13, 0.1, 0.03], { rough: 0.9 }),
  ];
}

/** Boxes of rounds on the sill. */
const rounds = (x: number, wide: number): BufferGeometry[] =>
  Array.from({ length: Math.floor(wide / 0.17) }, (_, i) => {
    const at = x - wide / 2 + 0.1 + i * 0.17;
    const tall = 0.08 + (i % 3) * 0.035;
    return [box(i % 2 === 0 ? 'red' : 'green', [at, SILL + 0.02 + tall / 2, GOODS_AT], [0.13, tall, 0.07]), box('card', [at, SILL + 0.02 + tall * 0.55, GOODS_AT + 0.036], [0.1, tall * 0.4, 0.002])];
  }).flat();

/** How much larger than life the long guns are, to fill their pane. */
const long = (wide: number): number => Math.min(1.12, wide / 1.02);

/** What hangs in a pane, around its middle. The first pane is the one beside the door. */
const PANES: readonly ((x: number, wide: number) => BufferGeometry[])[] = [
  (x, wide) => [
    ...arm('rifle', { x, y: 1.86, tilt: 0.06, scale: long(wide) }),
    ...arm('shotgun', { x, y: 1.6, tilt: 0.06, scale: 0.92 * long(wide) }),
    ...arm('rifle', { x, y: 1.28, tilt: 0.06, scale: long(wide) }),
    ...arm('shotgun', { x, y: 1, tilt: 0.06, scale: 0.92 * long(wide) }),
    ...rounds(x, wide),
  ],
  (x, wide) => [
    ...vest(x, 1.68),
    ...[-0.27, 0.27].flatMap((aside) => [1.16, 0.92].flatMap((y) => arm('pistol', { x: x + aside, y, left: aside > 0, scale: 1.4 }))),
    ...rounds(x, wide),
  ],
  (x, wide) => [
    ...[1.86, 1.52, 1.18].flatMap((y) => [...arm('smg', { x: x - 0.26, y, scale: 1.2 }), ...arm('pistol', { x: x + 0.3, y, scale: 1.4 })]),
    ...rounds(x, wide),
  ],
  (x, wide) => [
    ...arm('bat', { x, y: 1.9, tilt: 0.08 }),
    ...arm('bat', { x, y: 1.74, tilt: 0.08, left: true }),
    ...[-0.36, -0.12, 0.12, 0.36].flatMap((aside) => arm('knife', { x: x + aside, y: 1.38, tilt: Math.PI / 2, scale: 1.3 })),
    ...[-0.36, -0.12, 0.12, 0.36].flatMap((aside) => arm('knife', { x: x + aside, y: 1, tilt: Math.PI / 2, scale: 1.3 })),
    ...rounds(x, wide),
  ],
];

const CELL = { wide: 420, tall: 160 } as const;
const WORDS = [['YOU HAVE', 'THE RIGHT', 'TO REMAIN', 'ARMED'], ['YOU', 'HAVE']] as const;
const [ROWS, COLUMNS] = [WORDS.length, WORDS[0].length];
/** What is written above each pane, from the left, as a place in `WORDS`. The bars between them would cut through longer words. */
const ADVICE: Readonly<Record<number, readonly (readonly [row: number, column: number])[]>> = {
  4: [[0, 0], [0, 1], [0, 2], [0, 3]],
  5: [[1, 0], [1, 1], [0, 1], [0, 2], [0, 3]],
};

function lettering(): CanvasTexture {
  const element = document.createElement('canvas');
  element.width = CELL.wide * COLUMNS;
  element.height = CELL.tall * ROWS;
  const context = element.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the windows');
  context.fillStyle = '#15161a';
  context.fillRect(0, 0, element.width, element.height);
  context.fillStyle = '#e8ab2a';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = "600 90px 'Barlow Semi Condensed', sans-serif";
  WORDS.forEach((row, r) => {
    row.forEach((word, c) => {
      context.fillText(word, CELL.wide * (c + 0.5), CELL.tall * (r + 0.5) + 6, CELL.wide - 90);
    });
  });
  const texture = new CanvasTexture(element);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The top panes: a word of advice. */
function advice([from, to]: Armed['window']): BufferGeometry {
  const { panes, pitch } = divided(to - from);
  const tall = HEAD - BAR - 0.04;
  const parts = Array.from({ length: panes }, (_, i) => {
    const [row, column] = ADVICE[panes]?.[i] ?? [1, 2];
    const plane = new PlaneGeometry(pitch, tall).translate(from + 0.03 + pitch * (i + 0.5), (HEAD + BAR + 0.04) / 2, BOARD_AT);
    const uv = plane.getAttribute('uv');
    // Its middle, in the shape of the pane.
    const share = Math.min(1, (pitch * CELL.tall) / (tall * CELL.wide));
    for (let v = 0; v < uv.count; v++) uv.setXY(v, (column + 0.5 + (uv.getX(v) - 0.5) * share) / COLUMNS, 1 - (row + 1 - uv.getY(v)) / ROWS);
    return plane;
  });
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return whole;
}

type Armed = Shop & { readonly window: readonly [from: number, to: number] };

/** The panes of a window, as the shopfront divides it. */
function divided(wide: number): { readonly panes: number; readonly pitch: number } {
  const panes = Math.max(1, Math.round(wide / PANE));
  return { panes, pitch: (wide - 0.06) / panes };
}

/** Everything that hangs at one shop. x is 0 at the door. */
function display([from, to]: Armed['window']): BufferGeometry {
  const wide = to - from;
  const middle = (from + to) / 2;
  const { panes, pitch } = divided(wide);
  const beside = from > 0 ? 1 : -1;
  const parts = [box('board', [middle, (SILL + BAR) / 2, BOARD_AT], [wide, BAR - SILL, 0.004], { rough: 0.95 })];
  // A slatted board, as shops have.
  for (let y = SILL + 0.13; y < BAR; y += 0.14) parts.push(box('groove', [middle, y, BOARD_AT + 0.003], [wide, 0.012, 0.002], { rough: 1, glow: 0 }));
  for (let i = 0; i < panes; i++) {
    const x = (beside > 0 ? from : to) + beside * (0.03 + pitch * (i + 0.5));
    parts.push(...(PANES[i % PANES.length]?.(x, pitch - 0.12) ?? []));
    // Bars, let into the frame.
    const count = Math.round(pitch / 0.2);
    for (let k = 1; k < count; k++) parts.push(finished(new CylinderGeometry(0.007, 0.007, BAR - SILL, 6, 1, true).translate(x - pitch / 2 + (pitch * k) / count, (SILL + BAR) / 2, BARS_AT), 'bars', { rough: 0.5, metal: 0.6, glow: 0 }));
  }
  for (const y of [SILL + 0.25, BAR - 0.2]) parts.push(box('bars', [middle, y, BARS_AT], [wide, 0.03, 0.008], { rough: 0.5, metal: 0.6, glow: 0 }));

  // Over the door, on the side away from the window, where the wall upstairs has no windows.
  const x = -beside * 0.42;
  parts.push(
    box('bars', [x, 4.4, 0.75], [0.05, 0.05, 1.5], { glow: 0 }),
    box('bars', [x, 4.4, 0.02], [0.16, 0.3, 0.04], { glow: 0 }),
    ...[0.5, 1.2].map((z) => box('bars', [x, 4.27, z], [0.015, 0.26, 0.015], { glow: 0 })),
    ...arm('pistol', { x, y: 3.82, z: 0.82, out: true, scale: 5.6 }, { ink: 'amber', rough: 0.4, glow: LIT }),
  );
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  whole.computeBoundingSphere();
  return whole;
}

/** The dressed fronts of all gun shops. */
export class Fronts {
  readonly object = new Group();
  readonly #shops: { readonly x: number; readonly z: number; readonly object: Group }[] = [];
  readonly #goods = new MeshStandardNodeMaterial({ name: 'gun-shop', vertexColors: true });
  readonly #letters: MeshStandardNodeMaterial;

  constructor(places: readonly Place[]) {
    this.object.name = 'gun-shops';
    const look = attribute<'vec2'>('look', 'vec2');
    this.#goods.roughnessNode = look.x;
    this.#goods.metalnessNode = look.y;
    this.#goods.emissiveNode = attribute<'vec3'>('color', 'vec3').mul(attribute<'float'>('glow', 'float'));
    const map = lettering();
    this.#letters = new MeshStandardNodeMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: LIT, roughness: 0.4 });
    for (const place of places) {
      if (place.kind !== 'shop' || !place.window) continue;
      const object = new Group();
      const goods = new Mesh(display(place.window), this.#goods);
      const letters = new Mesh(advice(place.window), this.#letters);
      goods.receiveShadow = letters.receiveShadow = true;
      object.add(goods, letters);
      const out = wayOf(place.heading);
      object.position.set(place.x - out.x * WALL, place.y, place.z - out.z * WALL);
      object.rotation.y = place.heading + Math.PI;
      this.#shops.push({ x: place.x, z: place.z, object });
      this.object.add(object);
    }
  }

  update({ x, z }: Readonly<{ x: number; z: number }>): void {
    for (const shop of this.#shops) shop.object.visible = Math.hypot(shop.x - x, shop.z - z) < FAR;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.traverse((child) => {
      if (child instanceof Mesh) (child as Mesh).geometry.dispose();
    });
    this.#goods.dispose();
    this.#letters.map?.dispose();
    this.#letters.dispose();
  }
}

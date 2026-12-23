/** Joins the chosen body, face, hair and clothes into one mesh, so that a person is one draw call. */
import { Color } from 'three/webgpu';
import { BONES, type Cell, KITS, type KitInfo, type KitLevel, type KitName, type Morph, type PieceMesh, type Slot } from './kit.ts';

export interface Worn {
  piece: string;
  /** Which way to paint it. `plain` if left out. */
  look?: string;
  /** Main and second colour, as sRGB hex numbers. */
  colors: readonly [number, number];
}

/** Everything that decides what a person looks like. Plain data, so it can be saved. */
export interface Appearance {
  kit: KitName;
  /** Index into the kit's bodies. */
  body: number;
  /** Index into the kit's faces. */
  face: number;
  hair: number;
  eyes: number;
  worn: Worn[];
}

/** How the material lights a vertex. */
export const Kind = { cloth: 0, skin: 1, hair: 2, eye: 3 } as const;
type Kind = (typeof Kind)[keyof typeof Kind];

export interface PersonGeometry {
  position: Float32Array;
  /** Signed bytes, four per vertex. */
  normal: Int8Array;
  uv: Float32Array;
  skinIndex: Uint8Array;
  skinWeight: Uint8Array;
  /** The square root of a linear colour, and the texture layer. */
  tintA: Uint8Array;
  /** The square root of the second linear colour, and the kind. */
  tintB: Uint8Array;
  index: Uint32Array;
  /** Height of the lowest point, which is below zero because soles have a thickness. */
  floor: number;
}

interface Part {
  mesh: PieceMesh;
  /** The shape on this build or face. */
  morph: Morph | undefined;
  /** For the body, the shape of the face. */
  face?: Morph | undefined;
  /** Share of `SET_BACK`. The body's depends on the bone. */
  depth: number;
  /** Moves with the neck, not with the build. */
  onHead: boolean;
  kind: Kind;
  cell: Cell;
  /** For the body, the picture and tints of the face. */
  faceCell?: Cell;
  tints: readonly [Color, Color];
  faceTints?: readonly [Color, Color];
}

const GREY = new Color(0.5, 0.5, 0.5);
const NECK = BONES.indexOf('Neck');
const LEGS: ReadonlySet<number> = new Set(BONES.flatMap((name, i) => (name.endsWith('Leg') ? [i] : [])));
const ON_HEAD: ReadonlySet<Slot> = new Set<Slot>(['hair', 'hat', 'glasses']);

export function pieceInfo(kit: KitName, name: string): KitInfo['pieces'][string] {
  const info = KITS[kit].pieces[name];
  if (!info) throw new Error(`the ${kit} kit has no ${name}`);
  return info;
}

/** The bits of `PieceMesh.cover` for what this person wears. */
export function coverOf(kit: KitName, worn: readonly Worn[]): Uint16Array {
  const names = Object.keys(KITS[kit].pieces);
  const bits = new Uint16Array(4);
  for (const { piece } of worn) {
    const number = names.indexOf(piece);
    if (number < 0) throw new Error(`the ${kit} kit has no ${piece}`);
    bits[number >> 4] = (bits[number >> 4] ?? 0) | (1 << (number & 15));
  }
  return bits;
}

function partsOf(level: KitLevel, person: Appearance): Part[] {
  const info = KITS[person.kit];
  const { bodies, faces } = info;
  const face = faces[person.face];
  const body = level.get('body');
  if (!face || !body || person.body >= bodies.length) throw new Error(`no such ${person.kit} body or face`);
  const hair = new Color(person.hair);
  const skin = new Color(...face.tone);
  // Cropped hair is shorter than its cards can show, so the scalp under any hair is coloured too.
  const haired = person.worn.some(({ piece }) => pieceInfo(person.kit, piece).slot === 'hair');
  const parts: Part[] = [
    {
      mesh: body,
      morph: person.body > 0 ? body.morphs[person.body - 1] : undefined,
      face: body.morphs[bodies.length - 1 + person.face],
      onHead: false,
      kind: Kind.skin,
      depth: 1,
      cell: info.limbs,
      faceCell: face.look,
      tints: [skin, GREY],
      faceTints: [haired ? hair : GREY, hair],
    },
  ];
  const onFace = (mesh: PieceMesh): Morph | undefined => (person.face > 0 ? mesh.morphs[person.face - 1] : undefined);
  const eyes = level.get('eyes');
  if (eyes) parts.push({ mesh: eyes, morph: onFace(eyes), onHead: true, depth: 0, kind: Kind.eye, cell: info.eyes, tints: [new Color(person.eyes), GREY] });
  for (const { piece, look = 'plain', colors } of person.worn) {
    const { slot, looks } = pieceInfo(person.kit, piece);
    const mesh = level.get(piece);
    const cell = looks[look];
    if (!cell) throw new Error(`${piece} has no look ${look}`);
    if (!mesh) continue; // Glasses are too small for the last level.
    const head = ON_HEAD.has(slot);
    parts.push({
      mesh,
      morph: head ? onFace(mesh) : person.body > 0 ? mesh.morphs[person.body - 1] : undefined,
      onHead: head,
      depth: depthOf(person.kit, piece),
      kind: slot === 'hair' ? Kind.hair : Kind.cloth,
      cell,
      tints: slot === 'hair' ? [hair, hair] : [new Color(colors[0]), new Color(colors[1])],
    });
  }
  return parts;
}

/**
 * Metres. Triangles at the edge of what clothes hide have corners under the cloth. Those corners sink, so that
 * the triangle dives under the hem and cannot cut through it.
 */
const [SUNK_DEEP, SUNK_CLOTH] = [0.018, 0.008];

/** Height of the hem of this person's skirt, or infinity. */
function hemOf(level: KitLevel, person: Appearance): number {
  const name = person.worn.find(({ piece }) => piece.includes('skirt'))?.piece;
  const mesh = name === undefined ? undefined : level.get(name);
  if (!mesh) return Infinity;
  const { position, morphs } = mesh;
  const morph = person.body > 0 ? morphs[person.body - 1] : undefined;
  let hem = Infinity;
  for (let i = 1; i < position.length; i += 3) hem = Math.min(hem, (position[i] ?? 0) + (morph?.position[i] ?? 0));
  return hem;
}

/**
 * How far behind its place each layer is drawn, as a share of `SET_BACK`. Two layers that touch would otherwise
 * cut through each other in some pose.
 */
const LAYER: Readonly<Record<Slot, number>> = { top: 0.25, over: 0, bottom: 0.4, shoes: 0.7, hat: 0, glasses: 0, hair: 0 };
/** Bones whose skin lies in front of clothes: a hand on a knee. */
const BARE: ReadonlySet<number> = new Set(BONES.flatMap((name, i) => (/Hand|Neck|Head/.test(name) ? [i] : [])));

function depthOf(kit: KitName, name: string): number {
  const { slot, tucked } = pieceInfo(kit, name);
  return tucked ? 0.5 : LAYER[slot];
}

const toByte = (value: number): number => Math.round(Math.sqrt(Math.min(1, Math.max(0, value))) * 255);

/** Builds a person at one level of detail. Takes about a millisecond, so spread many over frames. */
export function assemble(level: KitLevel, person: Appearance): PersonGeometry {
  const parts = partsOf(level, person);
  const worn = coverOf(person.kit, person.worn);
  const info = KITS[person.kit];
  const [first, own] = [info.joints[0]?.[NECK], info.joints[person.body]?.[NECK]];
  if (!first || !own) throw new Error('the kit has no neck');
  const offset = [own[0] - first[0], own[1] - first[1], own[2] - first[2]] as const;

  const hidden = (mesh: PieceMesh, vertex: number): boolean => {
    const { cover } = mesh;
    const at = vertex * 4;
    return (
      (((cover[at] ?? 0) & (worn[0] ?? 0)) |
        ((cover[at + 1] ?? 0) & (worn[1] ?? 0)) |
        ((cover[at + 2] ?? 0) & (worn[2] ?? 0)) |
        ((cover[at + 3] ?? 0) & (worn[3] ?? 0) & 0x7fff)) !==
      0
    );
  };

  // First the triangles that show, and the vertices that they use.
  let vertices = 0;
  let corners = 0;
  const plans = parts.map((part) => {
    const { mesh } = part;
    const number = new Int32Array(mesh.position.length / 3).fill(-1);
    const kept: number[] = [];
    const { index } = mesh;
    for (let i = 0; i < index.length; i += 3) {
      const [a = 0, b = 0, c = 0] = [index[i], index[i + 1], index[i + 2]];
      if (hidden(mesh, a) && hidden(mesh, b) && hidden(mesh, c)) continue;
      for (const vertex of [a, b, c]) {
        if ((number[vertex] ?? 0) < 0) number[vertex] = vertices++;
        kept.push(number[vertex] ?? 0);
      }
    }
    corners += kept.length;
    return { part, number, kept };
  });

  const result: PersonGeometry = {
    position: new Float32Array(vertices * 3),
    normal: new Int8Array(vertices * 4),
    uv: new Float32Array(vertices * 2),
    skinIndex: new Uint8Array(vertices * 4),
    skinWeight: new Uint8Array(vertices * 4),
    tintA: new Uint8Array(vertices * 4),
    tintB: new Uint8Array(vertices * 4),
    index: new Uint32Array(corners),
    floor: 0,
  };
  const hem = hemOf(level, person);
  let at = 0;
  for (const { part, number, kept } of plans) {
    result.index.set(kept, at);
    at += kept.length;
    const { mesh, morph, face, kind, depth, cell, faceCell, tints, faceTints, onHead } = part;
    const turned = [0, 0, 0];
    for (let vertex = 0; vertex < number.length; vertex++) {
      const to = number[vertex] ?? -1;
      if (to < 0) continue;
      const follow = mesh.head ? (mesh.head[vertex * 2] ?? 0) : onHead ? 1 : 0;
      for (let axis = 0; axis < 3; axis++) {
        const from = vertex * 3 + axis;
        const base = mesh.position[from] ?? 0;
        const straight = mesh.normal[from] ?? 0;
        const ownMove = morph?.position[from] ?? 0;
        const ownTurn = morph?.normal[from] ?? 0;
        const move = face ? ownMove + ((face.position[from] ?? 0) - ownMove) * follow : ownMove;
        turned[axis] = straight + (face ? ownTurn + ((face.normal[from] ?? 0) - ownTurn) * follow : ownTurn);
        result.position[to * 3 + axis] = base + move + (offset[axis] ?? 0) * follow;
      }
      result.floor = Math.min(result.floor, result.position[to * 3 + 1] ?? 0);
      const size = Math.hypot(turned[0] ?? 0, turned[1] ?? 0, turned[2] ?? 0) || 1;
      let sunk = hidden(mesh, vertex) ? (kind === Kind.skin || depth === LAYER.shoes ? SUNK_DEEP : SUNK_CLOTH) : 0;
      if (kind === Kind.skin && LEGS.has(mesh.joints[vertex * 4] ?? 0)) {
        // Legs show a little way up a skirt, so they get slimmer there instead of touching it.
        const inside = ((result.position[to * 3 + 1] ?? 0) - hem) / 0.04;
        sunk = Math.max(sunk, SUNK_DEEP * Math.min(1, Math.max(0, inside)));
      }
      for (let axis = 0; axis < 3; axis++) {
        const along = (turned[axis] ?? 0) / size;
        result.normal[to * 4 + axis] = Math.round(along * 127);
        result.position[to * 3 + axis] = (result.position[to * 3 + axis] ?? 0) - along * sunk;
      }

      let share = depth;
      if (kind === Kind.skin) {
        for (let j = 0; j < 4; j++) if (BARE.has(mesh.joints[vertex * 4 + j] ?? 0)) share -= (mesh.weights[vertex * 4 + j] ?? 0) / 255;
      }
      result.normal[to * 4 + 3] = Math.round(Math.max(0, share) * 127);

      const showsFace = mesh.head !== undefined && (mesh.head[vertex * 2 + 1] ?? 0) > 0.5;
      const [layer, x, y, scale] = showsFace && faceCell ? faceCell : cell;
      result.uv[to * 2] = (mesh.uv[vertex * 2] ?? 0) * scale + x;
      result.uv[to * 2 + 1] = (mesh.uv[vertex * 2 + 1] ?? 0) * scale + y;
      for (let j = 0; j < 4; j++) {
        result.skinIndex[to * 4 + j] = mesh.joints[vertex * 4 + j] ?? 0;
        result.skinWeight[to * 4 + j] = mesh.weights[vertex * 4 + j] ?? 0;
      }
      const [a, b] = showsFace && faceTints ? faceTints : tints;
      result.tintA.set([toByte(a.r), toByte(a.g), toByte(a.b), layer], to * 4);
      result.tintB.set([toByte(b.r), toByte(b.g), toByte(b.b), kind], to * 4);
    }
  }
  return result;
}

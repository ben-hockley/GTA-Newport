/**
 * The kits that people are assembled from: bodies, faces, hair and clothes at three levels of detail.
 * `tools/blender/characters/` makes them, and `docs/characters.md` explains how they fit together.
 */
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type BufferAttribute, type InterleavedBufferAttribute, Mesh, type Object3D, Vector3 } from 'three/webgpu';
import femaleUrl from '../../../assets/characters/female.glb?url';
import maleUrl from '../../../assets/characters/male.glb?url';
import playerUrl from '../../../assets/characters/player.glb?url';
import data from '../../../assets/characters/kit.json' with { type: 'json' };

export type KitName = 'male' | 'female' | 'player';
export type Slot = 'top' | 'over' | 'bottom' | 'shoes' | 'hat' | 'glasses' | 'hair';
/** Where a picture is: texture layer, left, top, and size as a share of the layer. */
export type Cell = readonly [layer: number, x: number, y: number, scale: number];

export interface PieceInfo {
  slot: Slot;
  /** Ways to paint this piece. */
  looks: Record<string, Cell>;
  /** Covers the legs too, so nothing is worn below it. */
  whole?: boolean;
  /** Goes inside the trousers. */
  tucked?: boolean;
}

export interface FaceInfo {
  name: string;
  /** Skin colour at the neck, linear. The rest of the skin is tinted with it. */
  tone: readonly [number, number, number];
  /** How grey the hair of someone this old usually is. */
  grey: 'none' | 'some' | 'most';
  /** MakeHuman's sliders, from 0 to 1, for choosing a body that fits. */
  weight: number;
  age: number;
  look: Cell;
}

export interface KitInfo {
  bodies: string[];
  /** For each body, the rest position of each bone in metres. */
  joints: (readonly [number, number, number])[][];
  faces: FaceInfo[];
  limbs: Cell;
  eyes: Cell;
  pieces: Record<string, PieceInfo>;
}

interface Data {
  layers: Record<'crowd' | 'player', number>;
  bones: string[];
  parents: number[];
  kits: Record<KitName, KitInfo>;
}

const typed = data as unknown as Data;
/** Bone names, parents first. They match Mixamo's without the `mixamorig:` prefix. */
export const BONES: readonly string[] = typed.bones;
/** The index of each bone's parent, or -1. */
export const PARENTS: readonly number[] = typed.parents;
export const KITS: Readonly<Record<KitName, KitInfo>> = typed.kits;
export const LAYERS = typed.layers;
export const LEVELS = 3;

/** How far each vertex of a piece moves on another body, or on another face. */
export interface Morph {
  position: Float32Array;
  normal: Float32Array;
}

/** One piece at one level of detail, on the first body or face. */
export interface PieceMesh {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  /** Four per vertex. */
  joints: Uint8Array;
  /** Four per vertex, adding up to 255. */
  weights: Uint8Array;
  /** Four per vertex. Bit `n` is set where the `n`th piece of the kit hides the vertex. */
  cover: Uint16Array;
  /** The body only. Two per vertex, 0 to 1: how much it follows the head, and whether it is on the face's picture. */
  head?: Float32Array;
  /** For the body: the other bodies and then every face. For clothes: the other bodies. Otherwise: the other faces. */
  morphs: Morph[];
  index: Uint32Array;
}

export type KitLevel = ReadonlyMap<string, PieceMesh>;

type Attribute = BufferAttribute | InterleavedBufferAttribute;

function read(from: Attribute, size: number, out: { [index: number]: number }, scale = 1): void {
  for (let i = 0; i < from.count; i++) {
    for (let j = 0; j < size; j++) out[i * size + j] = from.getComponent(i, j) * scale;
  }
}

function decode(object: Mesh): PieceMesh {
  const geometry = object.geometry;
  const get = (name: string): Attribute => geometry.getAttribute(name);
  const place = new Vector3().setFromMatrixPosition(object.matrixWorld);
  const scale = new Vector3().setFromMatrixScale(object.matrixWorld);
  const { count } = get('position');
  const vectors = (attribute: Attribute): Float32Array => {
    const values = new Float32Array(count * 3);
    read(attribute, 3, values);
    return values;
  };
  // The file stores small whole numbers. The node says how to turn them into metres.
  const metres = (attribute: Attribute, offset: Vector3 | undefined): Float32Array => {
    const values = vectors(attribute);
    for (let i = 0; i < values.length; i += 3) {
      values[i] = (values[i] ?? 0) * scale.x + (offset?.x ?? 0);
      values[i + 1] = (values[i + 1] ?? 0) * scale.y + (offset?.y ?? 0);
      values[i + 2] = (values[i + 2] ?? 0) * scale.z + (offset?.z ?? 0);
    }
    return values;
  };

  const uv = new Float32Array(count * 2);
  read(get('uv'), 2, uv);
  const joints = new Uint8Array(count * 4);
  read(get('skinIndex'), 4, joints);
  const weights = new Uint8Array(count * 4);
  read(get('skinWeight'), 4, weights, 255.4); // Whole numbers after rounding down.
  const cover = new Uint16Array(count * 4);
  read(get('_cover'), 4, cover);
  const index = geometry.getIndex();
  if (!index) throw new Error(`${object.name} has no index`);

  const { position: moves = [], normal: turns = [] } = geometry.morphAttributes;
  const mesh: PieceMesh = {
    position: metres(get('position'), place),
    normal: vectors(get('normal')),
    uv,
    joints,
    weights,
    cover,
    morphs: moves.map((move, i) => {
      const turn = turns[i];
      if (!turn) throw new Error(`${object.name} has a morph target without normals`);
      return { position: metres(move, undefined), normal: vectors(turn) };
    }),
    index: Uint32Array.from(index.array),
  };
  if (geometry.hasAttribute('_head')) {
    const from = get('_head');
    mesh.head = new Float32Array(count * 2);
    read(from, 2, mesh.head, 1 / 65535);
  }
  return mesh;
}

/** Reads a loaded kit. */
export function levelsOf(scene: Object3D): KitLevel[] {
  scene.updateMatrixWorld(true);
  return Array.from({ length: LEVELS }, (_, level) => {
    const top = scene.children.find((child) => child.name === `LOD${String(level)}`);
    if (!top) throw new Error(`the kit has no LOD${String(level)}`);
    const pieces = new Map<string, PieceMesh>();
    for (const child of top.children) {
      // The loader renames nodes whose name another level has used, and keeps the real one here.
      const name = String(child.userData.name ?? child.name);
      child.traverse((object) => {
        if (object instanceof Mesh) pieces.set(name, decode(object as Mesh));
      });
    }
    return pieces;
  });
}

export type Kits = Readonly<Record<KitName, readonly KitLevel[]>>;

export async function loadKits(): Promise<Kits> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const load = async (url: string): Promise<KitLevel[]> => levelsOf((await loader.loadAsync(url)).scene);
  const [male, female, player] = await Promise.all([load(maleUrl), load(femaleUrl), load(playerUrl)]);
  return { male, female, player };
}

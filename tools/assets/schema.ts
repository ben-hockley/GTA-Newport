/**
 * The shape of `assets/manifest.json`. Used by the pipeline (Node) and the viewer (browser),
 * so this file must not import anything from Node.
 *
 * `tools/assets/README.md` explains each field with examples.
 */

import type { SoundFile } from '../audio/sounds.ts';

export type Vec3 = [x: number, y: number, z: number];

export interface SourceFile {
  /** Where the file is kept, relative to the asset's raw folder. Subfolders are allowed. */
  path: string;
  sha256: string;
}

export interface DownloadedFile extends SourceFile {
  url: string;
  /** The file is a zip. Its contents are unpacked next to it. */
  unzip?: boolean;
}

export type Source =
  /** Files anyone can fetch. Kept in `assets/raw/<id>/`. */
  | { type: 'download'; page: string; files: DownloadedFile[] }
  /** Files the owner put in `assets/raw/` by hand, because they need a login. Paths start there. */
  | { type: 'raw'; page: string; files: SourceFile[] }
  /** A Blender script in `tools/blender/`, run with `params`. `modules` are files beside it that it imports. */
  | { type: 'blender'; script: string; modules?: string[]; params?: Record<string, unknown> }
  /** Made by the pipeline itself, from nothing. Sounds only. */
  | { type: 'script'; script: string; files: [] };

/** Written by `npm run assets`. Never edit it by hand. */
export interface Built {
  /** Hash of everything that affects the result. A different hash means a rebuild. */
  key: string;
  /** Triangles in each LOD, most detailed first. Models only. */
  triangles?: number[];
  files: { path: string; bytes: number; sha256: string }[];
}

interface Entry {
  /** Lower case with hyphens. Unique. */
  id: string;
  source: Source;
  /** SPDX licence id, such as `CC0-1.0`, or `original` for work made for this game. */
  licence: string;
  author: string;
  /**
   * Stores colour as UASTC, six times larger on disk. Use it when close shots show square blotches,
   * which happens on dark or smooth surfaces.
   */
  fineColor?: boolean;
  /** Keeps a model's UVs although its file has no textures, because the game gives it library materials. */
  keepUvs?: boolean;
  /** Why this asset may use textures over 2048 pixels. */
  textureExemption?: string;
  built?: Built;
}

/** One picture in an atlas. */
export interface AtlasCell {
  name: string;
  /** Left, top, width and height in the finished colour map, in pixels. */
  at: [x: number, y: number, width: number, height: number];
  /** Part of the source to use: left, top, width and height, from 0 to 1. All of it by default. */
  crop?: [x: number, y: number, width: number, height: number];
  /** Source files. Without a normal map the cell is flat. */
  color?: string;
  opacity?: string;
  normal?: string;
  roughness?: string;
  /**
   * A PNG in the repository, made for this game. Without `color` it supplies colour and opacity;
   * with it, only the opacity.
   */
  art?: { path: string; sha256: string };
  /** Replaces the colour, such as for spray paint. */
  ink?: string;
  /** Calibrates a photograph: `gain` multiplies its brightness and `saturation` its colourfulness. */
  tone?: { gain: number; saturation: number };
}

export interface MaterialEntry extends Entry {
  kind: 'material';
  /** Real size of one repeat, in metres. */
  tileMetres: number;
  /**
   * Makes this material an atlas with transparency, put together from these cells. `maps` then
   * names files that the pipeline writes itself, and `tileMetres` is the size of the whole atlas.
   */
  atlas?: AtlasCell[];
  /** Source files. Normal maps are OpenGL style (green up). */
  maps: {
    color: string;
    normal: string;
    /** Occlusion, roughness and metalness, either packed in R, G and B or one file each. */
    orm: string | { occlusion?: string; roughness: string; metalness?: string };
  };
  /** Output width and height of each map in pixels. */
  textures: { color: number; normal: number; orm: number };
  /** Folder that receives `color.ktx2`, `normal.ktx2` and `orm.ktx2`. */
  output: string;
}

export interface ModelEntry extends Entry {
  kind: 'model';
  /** The .gltf or .glb file among the source files. Not used for Blender sources. */
  entry?: string;
  /** Multiplies the source to bring it to metres. */
  scale?: number;
  /** Turns the source about +y, in degrees, so that it faces -z. */
  turn?: number;
  /** Expected width, height and depth in metres. The validator compares it with the result. */
  size: Vec3;
  /** `base`: the origin is on the ground under the middle. `free`: anywhere, for parts that attach to others. */
  origin: 'base' | 'free';
  /** Most detailed first. `error` is how far simplifying may move the surface, as a share of the size. */
  lods: { triangles: number; error?: number }[];
  collider: 'box' | 'hull' | 'mesh' | 'none';
  /** Largest texture width or height in pixels. */
  textures: { max: number };
  /** The source's roughness map has occlusion in its red channel, although the source file does not say so. */
  packedOcclusion?: boolean;
  /** The .glb to write. */
  output: string;
}

/** Clips for characters. `tools/animation/clips.ts` says which parts of the source files are used. */
export interface AnimationEntry extends Entry {
  kind: 'animation';
  library: 'mixamo' | 'quaternius';
  /** The .bin to write. */
  output: string;
}

/** A loop, or one or more takes. `tools/audio/sounds.ts` says how it is cut. */
export interface SoundEntry extends Entry {
  kind: 'sound';
  /** The name of its recipe, and of the sound in the game. */
  sound: SoundFile;
  /** The .ogg to write. */
  output: string;
}

/** Everything that people say. `data/barks/` holds the lines, and `tools/voices/` speaks them. */
export interface VoicesEntry extends Entry {
  kind: 'voices';
  /** Folder that receives a `.bin` with the clips of each voice, and `index.json`, which says where each clip is. */
  output: string;
}

export type AssetEntry = MaterialEntry | ModelEntry | AnimationEntry | SoundEntry | VoicesEntry;

export interface Manifest {
  assets: AssetEntry[];
}

/** Names of the top-level nodes in every model. */
export const lodName = (level: number): string => `LOD${String(level)}`;
export const COLLIDER = 'COL';

export const LIMITS = {
  texture: 2048,
  fileBytes: 25 * 1024 * 1024,
  totalBytes: 1024 * 1024 * 1024,
  /** Largest allowed difference between the expected and the real size. */
  sizeTolerance: 0.03,
} as const;

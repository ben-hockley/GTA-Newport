/**
 * The clips that `tools/animation/` packs, and how to read a pose from one.
 *
 * File: the length of the header, the header as JSON, then every clip's movements (six floats a frame: hips
 * x, y, z, and the character's own x, z and turn), turns (three 16-bit numbers for each bone and frame, or one
 * frame for bones that stay still) and one byte a frame for the feet.
 */
import mixamoUrl from '../../../assets/animation/mixamo.bin?url';
import quaterniusUrl from '../../../assets/animation/quaternius.bin?url';
import type { ClipName } from './names.ts';
import { BONE_COUNT, MIRROR, type Pose } from './pose.ts';

export interface Mark {
  name: string;
  frame: number;
}

export interface Clip {
  readonly name: string;
  readonly loop: boolean;
  /** Frames a second. */
  readonly rate: number;
  /** The last frame. In a loop it equals the first. */
  readonly last: number;
  readonly seconds: number;
  /** Hip heights a second over the ground, or 0. */
  readonly speed: number;
  /** Four 16-bit parts for each bone of each frame. */
  readonly turns: Int16Array;
  /** Six for each frame; lengths are in hip heights. */
  readonly moves: Float32Array;
  /** For each frame, 1 if the left foot is down plus 2 if the right one is. */
  readonly down: Uint8Array;
  readonly marks: readonly Mark[];
}

interface Head {
  rate: number;
  bones: number;
  turns: number;
  moves: number;
  clips: { name: string; loop: boolean; speed: number; frames: number; still: number[]; marks: Mark[]; turns: number; moves: number; down: number }[];
}

const UNIT = 32767;
const PACKED = 1 / (16383 * Math.SQRT2);

function unpackTurns(words: Int16Array, from: number, frames: number, bones: number, still: ReadonlySet<number>): Int16Array {
  const out = new Int16Array(frames * bones * 4);
  const q = [0, 0, 0, 0];
  let at = from * 3;
  for (let bone = 0; bone < bones; bone++) {
    let before = -1;
    for (let frame = 0; frame < frames; frame++) {
      const to = (frame * bones + bone) * 4;
      if (frame > 0 && still.has(bone)) {
        out.copyWithin(to, bone * 4, bone * 4 + 4);
        continue;
      }
      const [a, b, c] = [words[at] ?? 0, words[at + 1] ?? 0, words[at + 2] ?? 0];
      at += 3;
      const big = (a & 1) | ((b & 1) << 1);
      const [x, y, z] = [(a >> 1) * PACKED, (b >> 1) * PACKED, (c >> 1) * PACKED];
      const rest = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
      let next = 0;
      for (let i = 0; i < 4; i++) q[i] = i === big ? rest : ([x, y, z][next++] ?? 0);
      // Neighbours have the same sign, so that a value between two frames is a plain mix.
      let sign = 1;
      if (before >= 0) {
        let dot = 0;
        for (let i = 0; i < 4; i++) dot += (q[i] ?? 0) * (out[before + i] ?? 0);
        if (dot < 0) sign = -1;
      }
      for (let i = 0; i < 4; i++) out[to + i] = Math.round((q[i] ?? 0) * sign * UNIT);
      before = to;
    }
  }
  return out;
}

export function unpack(file: ArrayBuffer): Clip[] {
  const size = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as Head;
  if (head.bones !== BONE_COUNT) throw new Error('the clips are for another skeleton: run "npm run assets"');
  const start = 4 + size;
  const moves = new Float32Array(file, start, head.moves);
  const words = new Int16Array(file, start + head.moves * 4, head.turns);
  const down = new Uint8Array(file, start + head.moves * 4 + head.turns * 2);
  return head.clips.map((clip) => ({
    name: clip.name,
    loop: clip.loop,
    rate: head.rate,
    last: clip.frames - 1,
    seconds: (clip.frames - 1) / head.rate,
    speed: clip.speed,
    turns: unpackTurns(words, clip.turns, clip.frames, head.bones, new Set(clip.still)),
    moves: moves.slice(clip.moves * 6, (clip.moves + clip.frames) * 6),
    down: down.slice(clip.down, clip.down + clip.frames),
    marks: clip.marks,
  }));
}

export class ClipLibrary {
  readonly #clips: ReadonlyMap<string, Clip>;

  constructor(clips: readonly Clip[]) {
    this.#clips = new Map(clips.map((clip) => [clip.name, clip]));
  }

  /** Use `loadClips`, which loads it once. */
  static async load(): Promise<ClipLibrary> {
    const files = await Promise.all(
      [mixamoUrl, quaterniusUrl].map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`cannot load ${url}`);
        return response.arrayBuffer();
      }),
    );
    return new ClipLibrary(files.flatMap(unpack));
  }

  get names(): string[] {
    return [...this.#clips.keys()];
  }

  get(name: ClipName): Clip {
    const clip = this.#clips.get(name);
    if (!clip) throw new Error(`there is no clip "${name}"`);
    return clip;
  }
}

let shared: Promise<ClipLibrary> | undefined;

/** The one library that everyone uses. */
export function loadClips(): Promise<ClipLibrary> {
  shared ??= ClipLibrary.load();
  return shared;
}

/** Keeps a frame number inside a clip: loops go round, others stop at their ends. */
export function wrap(clip: Clip, frame: number): number {
  const { last } = clip;
  if (last === 0) return 0;
  if (!clip.loop) return Math.min(last, Math.max(0, frame));
  const inside = frame % last;
  return inside < 0 ? inside + last : inside;
}

/**
 * Adds a share of a clip's pose to `out`, which `clearPose` has emptied. Call `finishPose` after the last share.
 * `ranges` lists the first bone and the end of each run of bones to read.
 */
export function addClip(out: Pose, clip: Clip, frame: number, share: number, mirrored: boolean, ranges: readonly number[]): void {
  const at = wrap(clip, frame);
  const before = Math.min(clip.last, Math.floor(at));
  const after = Math.min(clip.last, before + 1);
  const later = at - before;
  const { turns, moves } = clip;
  const to = out.turns;
  const [scaleA, scaleB] = [((1 - later) * share) / UNIT, (later * share) / UNIT];
  const side = mirrored ? -1 : 1;
  for (let r = 0; r < ranges.length; r += 2) {
    const end = ranges[r + 1] ?? 0;
    for (let bone = ranges[r] ?? 0; bone < end; bone++) {
      const from = mirrored ? (MIRROR[bone] ?? bone) : bone;
      const a = (before * BONE_COUNT + from) * 4;
      const b = (after * BONE_COUNT + from) * 4;
      const x = (turns[a] ?? 0) * scaleA + (turns[b] ?? 0) * scaleB;
      const y = ((turns[a + 1] ?? 0) * scaleA + (turns[b + 1] ?? 0) * scaleB) * side;
      const z = ((turns[a + 2] ?? 0) * scaleA + (turns[b + 2] ?? 0) * scaleB) * side;
      const w = (turns[a + 3] ?? 0) * scaleA + (turns[b + 3] ?? 0) * scaleB;
      const i = bone * 4;
      const [ox, oy, oz, ow] = [to[i] ?? 0, to[i + 1] ?? 0, to[i + 2] ?? 0, to[i + 3] ?? 0];
      const sign = x * ox + y * oy + z * oz + w * ow < 0 ? -1 : 1;
      to[i] = ox + x * sign;
      to[i + 1] = oy + y * sign;
      to[i + 2] = oz + z * sign;
      to[i + 3] = ow + w * sign;
    }
  }
  const [a, b] = [before * 6, after * 6];
  const [shareA, shareB] = [(1 - later) * share, later * share];
  const hips = out.hips;
  hips[0] = (hips[0] ?? 0) + ((moves[a] ?? 0) * shareA + (moves[b] ?? 0) * shareB) * side;
  hips[1] = (hips[1] ?? 0) + (moves[a + 1] ?? 0) * shareA + (moves[b + 1] ?? 0) * shareB;
  hips[2] = (hips[2] ?? 0) + (moves[a + 2] ?? 0) * shareA + (moves[b + 2] ?? 0) * shareB;
}

/** The character's own movement by a frame: 3 is x, 4 is z (both in hip heights) and 5 is the turn. */
export function rootAt(clip: Clip, frame: number, part: 3 | 4 | 5): number {
  const at = Math.min(clip.last, Math.max(0, frame));
  const before = Math.floor(at);
  const from = clip.moves[before * 6 + part] ?? 0;
  const to = clip.moves[Math.min(clip.last, before + 1) * 6 + part] ?? 0;
  return from + (to - from) * (at - before);
}

/** Which feet are down: 1 for the left plus 2 for the right. */
export function feetAt(clip: Clip, frame: number, mirrored: boolean): number {
  const feet = clip.down[Math.min(clip.last, Math.round(wrap(clip, frame)))] ?? 0;
  return mirrored ? ((feet & 1) << 1) | (feet >> 1) : feet;
}

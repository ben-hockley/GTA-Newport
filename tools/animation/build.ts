/**
 * Turns downloaded clips into one small file for the game: moved onto the game's skeleton, cut, looped, with
 * the feet on the ground, footsteps found, and packed. `npm run assets` calls this.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Document } from '@gltf-transform/core';
import { unzipSync } from 'fflate';
import { Quaternion, Vector3 } from 'three';
import { inside, RAW } from '../assets/manifest.ts';
import type { AnimationEntry } from '../assets/schema.ts';
import { type ClipPlan, MIXAMO, QUATERNIUS } from './clips.ts';
import { type BuiltClip, FRAME_RATE, pack } from './pack.ts';
import { type Frame, place, readRest, type Rest, retarget } from './retarget.ts';
import { readLibrary, readMixamo, readQuaternius, type SourceClip } from './source.ts';

/** Frames over which the end of a `blend` loop turns into its beginning. */
const SEAM = 12;
/** A foot counts as on the ground when its sole is this low, in metres, and this slow, in metres a second. */
const [LOW, SLOW] = [0.035, 0.55];
const SMOOTH = 5;

const mix = (a: Frame, b: Frame, share: number): Frame => ({
  hips: a.hips.clone().lerp(b.hips, share),
  turns: a.turns.map((turn, i) => turn.clone().slerp(b.turns[i] ?? turn, share)),
});
const smoothstep = (x: number): number => x * x * (3 - 2 * x);

/** Smooths a line of values, carrying on straight past its ends so that they stay where they are. */
function smooth(values: readonly number[]): number[] {
  const last = values.length - 1;
  const at = (i: number): number => {
    if (i < 0) return 2 * (values[0] ?? 0) - (values[Math.min(last, -i)] ?? 0);
    if (i > last) return 2 * (values[last] ?? 0) - (values[Math.max(0, 2 * last - i)] ?? 0);
    return values[i] ?? 0;
  };
  return values.map((_, i) => {
    let [sum, total] = [0, 0];
    for (let j = -3 * SMOOTH; j <= 3 * SMOOTH; j++) {
      const weight = Math.exp(-(j * j) / (2 * SMOOTH * SMOOTH));
      sum += at(i + j) * weight;
      total += weight;
    }
    return sum / total;
  });
}

/** How far a figure faces to the left, in radians, by its hips. */
function headingOf(turn: Quaternion): number {
  const ahead = new Vector3(0, 0, -1).applyQuaternion(turn);
  return Math.atan2(-ahead.x, -ahead.z);
}

const UP = new Vector3(0, 1, 0);

interface Soles {
  /** Lowest point of the left and right foot in each frame. Only the axes of that point's path matter. */
  heel: Vector3[];
  toe: Vector3[];
}

/** Where the heels and the balls of the feet are, with the soles' thickness taken off. */
function solesOf(frames: readonly Frame[], rest: Rest): [Soles, Soles] {
  const feet = (['Left', 'Right'] as const).map((side) => {
    const [ankle, ball] = [rest.bones.indexOf(`${side}Foot`), rest.bones.indexOf(`${side}ToeBase`)];
    const soles: Soles = { heel: [], toe: [] };
    return { ankle, ball, drop: rest.joints[ankle]?.y ?? 0, thin: rest.joints[ball]?.y ?? 0, soles };
  });
  for (const frame of frames) {
    const { at, turn } = place(frame, rest);
    for (const { ankle, ball, drop, thin, soles } of feet) {
      const foot = turn[ankle] ?? new Quaternion();
      soles.heel.push(new Vector3(0, -drop, 0.05).applyQuaternion(foot).add(at[ankle] ?? new Vector3()));
      soles.toe.push(new Vector3(0, -thin, 0).applyQuaternion(foot).add(at[ball] ?? new Vector3()));
    }
  }
  const [left, right] = feet;
  if (!left || !right) throw new Error('two feet are needed');
  return [left.soles, right.soles];
}

const lowest = ({ heel, toe }: Soles, i: number): Vector3 => {
  const [a, b] = [heel[i] ?? new Vector3(), toe[i] ?? new Vector3()];
  return a.y < b.y ? a : b;
};

/** Metres a second at which the lowest point of a foot moves between a frame and the next. */
function drift(soles: Soles, i: number, last: number): Vector3 {
  const from = Math.min(i, last - 1);
  const heel = (soles.heel[from]?.y ?? 0) < (soles.toe[from]?.y ?? 0);
  const line = heel ? soles.heel : soles.toe;
  return (line[from + 1] ?? new Vector3()).clone().sub(line[from] ?? new Vector3()).multiplyScalar(FRAME_RATE);
}

const median = (values: number[]): number => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

export function buildClip(name: string, plan: ClipPlan, source: SourceClip, rest: Rest): BuiltClip {
  const all = Math.round(source.seconds * FRAME_RATE);
  const [first, end] = plan.range ?? [0, all];
  if (first < 0 || end > all || end < first) throw new Error(`${name}: the download has frames 0 to ${String(all)}`);
  const take = (i: number): Frame => retarget(source.at(i / FRAME_RATE), source.rest, rest);
  let frames = Array.from({ length: end - first + 1 }, (_, i) => take(first + i));
  if (plan.face) {
    const turn = new Quaternion().setFromAxisAngle(UP, (plan.face * Math.PI) / 180);
    for (const { hips, turns } of frames) {
      hips.applyQuaternion(turn);
      turns[0]?.premultiply(turn);
    }
  }
  const last = frames.length - 1;
  if (plan.leap) {
    const { leave = 0, land = 0 } = plan.marks ?? {};
    const [up, down] = [leave - first, land - first];
    const line = (i: number): number => {
      const share = (i - up) / (down - up);
      return (frames[up]?.hips.y ?? 0) * (1 - share) + (frames[down]?.hips.y ?? 0) * share;
    };
    const top = Math.max(...frames.map(({ hips }, i) => (i > up && i < down ? hips.y - line(i) : 0)));
    frames.forEach(({ hips }, i) => {
      const share = Math.min(1, Math.max(0, (i - up) / (down - up)));
      hips.y -= 4 * top * share * (1 - share);
    });
  }
  const height = rest.joints[0]?.y ?? 1;

  // What the character's own position and heading do.
  const root = frames.map(() => ({ x: 0, z: 0, turn: 0 }));
  if (plan.root === 'steady') {
    const move = (frames[last]?.hips.clone() ?? new Vector3()).sub(frames[0]?.hips ?? new Vector3());
    root.forEach((at, i) => {
      at.x = (move.x * i) / last;
      at.z = (move.z * i) / last;
    });
  } else if (plan.root) {
    let before = headingOf(frames[0]?.turns[0] ?? new Quaternion());
    let sum = 0;
    const headings = frames.map(({ turns }) => {
      const now = headingOf(turns[0] ?? new Quaternion());
      sum += Math.atan2(Math.sin(now - before), Math.cos(now - before));
      before = now;
      return sum;
    });
    const whole = ((plan.turned ?? 0) * Math.PI) / 180;
    // Hips sway on the way round, and may start and end at an angle to the feet.
    const eased = smooth(headings);
    const [from, to] = [eased[0] ?? 0, eased[last] ?? 1];
    const [xs, zs] = [smooth(frames.map(({ hips }) => hips.x)), smooth(frames.map(({ hips }) => hips.z))];
    root.forEach((at, i) => {
      if (whole !== 0) at.turn = (whole * ((eased[i] ?? 0) - from)) / (to - from);
      if (plan.root === 'path') {
        at.x = (xs[i] ?? 0) - (xs[0] ?? 0);
        at.z = (zs[i] ?? 0) - (zs[0] ?? 0);
      }
    });
  }
  frames = frames.map(({ hips, turns }, i) => {
    const { x, z, turn } = root[i] ?? { x: 0, z: 0, turn: 0 };
    const back = new Quaternion().setFromAxisAngle(UP, -turn);
    return {
      hips: new Vector3(hips.x - x, hips.y, hips.z - z).applyQuaternion(back),
      turns: turns.map((each, bone) => (bone === 0 ? back.clone().multiply(each) : each)),
    };
  });

  if (plan.loop === 'blend') {
    // The last frames turn into the ones that led up to the first.
    for (let i = 0; i <= SEAM; i++) {
      const at = last - SEAM + i;
      const [own, lead] = [frames[at], first - SEAM + i >= 0 ? take(first - SEAM + i) : undefined];
      if (!own || !lead) throw new Error(`${name}: a blended loop must begin ${String(SEAM)} frames into the download`);
      frames[at] = mix(own, lead, smoothstep(i / SEAM));
    }
  } else if (plan.loop) {
    // Downloads end where they began, to within a fraction of a degree.
    const [begin, finish] = [frames[0], frames[last]];
    if (begin && finish) {
      const [gap, off] = [finish.turns.map((turn, i) => turn.clone().invert().multiply(begin.turns[i] ?? turn)), begin.hips.clone().sub(finish.hips)];
      frames = frames.map(({ hips, turns }, i) => ({
        hips: hips.clone().addScaledVector(off, i / last),
        turns: turns.map((turn, j) => turn.clone().multiply(new Quaternion().slerp(gap[j] ?? new Quaternion(), i / last))),
      }));
    }
  }
  if (plan.loop) {
    // Cycles stay over the character's position.
    const middle = frames.slice(1).reduce((sum, { hips }) => sum.add(hips), new Vector3()).divideScalar(Math.max(1, last));
    for (const { hips } of frames) hips.sub(middle.setY(0));
  }
  if (plan.twice) {
    const half = [...frames];
    const quarter = root[last]?.turn ?? 0;
    const whole = [...root];
    // The second turn begins where the first one ends, so the feet of the first have to be brought back together.
    const join = 8;
    const second = half.map((frame, i) => {
      const ended = half[last] ?? frame;
      return i < join ? mix(ended, frame, smoothstep(i / join)) : frame;
    });
    frames = [...half, ...second.slice(1)];
    root.push(...whole.slice(1).map(({ x, z, turn }) => ({ x, z, turn: turn + quarter })));
  }

  let soles = solesOf(frames, rest);
  const count = frames.length - 1;
  if (!plan.loose) {
    // Legs of another length leave the feet a little above or below the ground.
    const lows = frames.map((_, i) => Math.min(...soles.map((each) => lowest(each, i).y)));
    const off = median(lows);
    for (const { hips } of frames) hips.y -= off / height;
    soles = solesOf(frames, rest);
  }

  // Cycles on the spot: the ground moves back as fast as the foot that stands on it.
  let speed = 0;
  if (plan.loop === 'walk' && plan.root !== 'steady') {
    const standing = Array.from({ length: count }, (_, i) => {
      const lower = lowest(soles[0], i).y < lowest(soles[1], i).y ? soles[0] : soles[1];
      return { z: drift(lower, i, count).z, y: lowest(lower, i).y };
    }).filter(({ y, z }) => y < LOW && z > 0.2);
    speed = median(standing.map(({ z }) => z));
  } else if (plan.root === 'steady') speed = (Math.hypot(root[last]?.x ?? 0, root[last]?.z ?? 0) * height * FRAME_RATE) / last;

  const down = soles.map((each) =>
    frames.map((_, i) => {
      const at = Math.min(i, count - 1);
      const { x = 0, z = 0, turn = 0 } = root[at] ?? {};
      const next = root[at + 1] ?? { x, z, turn };
      const move = drift(each, i, count);
      if (plan.loop === 'walk' && plan.root !== 'steady') move.z -= speed;
      else if (plan.root) {
        // Where the point goes in the world, with the character's own movement and turning put back.
        const point = lowest(each, at);
        const line = (each.heel[at]?.y ?? 0) < (each.toe[at]?.y ?? 0) ? each.heel : each.toe;
        const here = point.clone().applyAxisAngle(UP, turn).add(new Vector3(x * height, 0, z * height));
        const there = (line[at + 1] ?? point).clone().applyAxisAngle(UP, next.turn).add(new Vector3(next.x * height, 0, next.z * height));
        move.copy(there.sub(here).multiplyScalar(FRAME_RATE));
      }
      return lowest(each, i).y < LOW && Math.hypot(move.x, move.z) < Math.max(SLOW, speed * 0.35);
    }),
  );
  // A frame's gap or a frame's touch is noise.
  for (const line of down) {
    for (let i = 1; i < line.length - 1; i++) if (line[i - 1] === line[i + 1]) line[i] = line[i - 1] ?? false;
  }

  if (plan.loop === 'walk') {
    // Turned round so that the left foot lands in the first frame.
    const [left] = down;
    const lands = left?.findIndex((on, i) => on && !left[(i + count - 1) % count]) ?? -1;
    if (lands < 0) throw new Error(`${name}: the left foot never lands`);
    const turned = <T>(line: readonly T[]): T[] => Array.from({ length: line.length }, (_, i) => line[(i + lands) % count] as T);
    frames = turned(frames);
    down.forEach((line, i) => (down[i] = turned(line)));
  }

  const marks = Object.entries(plan.marks ?? {}).map(([mark, frame]) => ({ name: mark, frame: frame - first }));
  if (marks.some(({ frame }) => frame < 0 || frame > count)) throw new Error(`${name}: a mark is outside the clip`);
  return { name, loop: plan.loop !== undefined, speed: speed / height, frames, root, down: frames.map((_, i) => (down[0]?.[i] ? 1 : 0) | (down[1]?.[i] ? 2 : 0)), marks };
}

export async function buildAnimation(asset: AnimationEntry): Promise<Map<string, Uint8Array>> {
  const rest = readRest();
  const clips: BuiltClip[] = [];
  const { source } = asset;
  if (source.type !== 'raw') throw new Error('clips come from assets/raw/');
  if (asset.library === 'mixamo') {
    for (const [name, plan] of Object.entries(MIXAMO)) {
      const file = source.files.find((each) => each.path.startsWith(`mixamo/${plan.from}/`));
      if (!file) throw new Error(`${name}: the manifest lists no mixamo/${plan.from}`);
      clips.push(buildClip(name, plan, readMixamo(inside(RAW, file.path)), rest));
    }
  } else {
    const folder = mkdtempSync(path.join(tmpdir(), 'clips-'));
    try {
      const libraries: Document[] = [];
      for (const { path: zip } of source.files) {
        const [data] = Object.values(unzipSync(readFileSync(inside(RAW, zip)), { filter: ({ name }) => /UAL\d_Standard\.glb$/.test(name) }));
        if (!data) throw new Error(`${zip} holds no library`);
        const file = path.join(folder, 'library.glb');
        writeFileSync(file, data);
        libraries.push(await readLibrary(file));
      }
      for (const [name, plan] of Object.entries(QUATERNIUS)) {
        const library = libraries.find((each) => each.getRoot().listAnimations().some((clip) => clip.getName() === plan.from));
        if (!library) throw new Error(`${name}: no library has ${plan.from}`);
        clips.push(buildClip(name, plan, readQuaternius(library, plan.from), rest));
      }
    } finally {
      rmSync(folder, { recursive: true });
    }
  }
  return new Map([[path.posix.basename(asset.output), pack(clips, rest.bones)]]);
}

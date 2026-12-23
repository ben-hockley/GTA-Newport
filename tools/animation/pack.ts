/**
 * The file that holds clips. `src/characters/animation/clips.ts` reads it, and explains the layout.
 */
import type { Frame } from './retarget.ts';

export const FRAME_RATE = 30;

export interface BuiltClip {
  name: string;
  loop: boolean;
  /** Speed over the ground that suits the feet, in hip heights a second. */
  speed: number;
  /** One more than the number of steps between them. A loop's last frame equals its first. */
  frames: Frame[];
  /** Movement of the character itself, in hip heights and radians to the left. */
  root: { x: number; z: number; turn: number }[];
  /** For each frame, 1 if the left foot is on the ground plus 2 if the right one is. */
  down: number[];
  marks: { name: string; frame: number }[];
}

const RANGE = 32767;
/** Below this, in radians, a bone counts as still. */
const STILL = 0.002;

export function pack(clips: readonly BuiltClip[], bones: readonly string[]): Uint8Array {
  const words: number[] = [];
  const floats: number[] = [];
  const bytes: number[] = [];
  const list = clips.map(({ name, loop, speed, frames, root, down, marks }) => {
    const [first] = frames;
    if (!first) throw new Error(`${name} has no frames`);
    const start = { turns: words.length / 3, moves: floats.length / 6, down: bytes.length };
    const still: number[] = [];
    bones.forEach((_, bone) => {
      const rest = first.turns[bone];
      if (!rest) throw new Error(`${name} lacks a bone`);
      const fixed = frames.every(({ turns }) => (turns[bone]?.angleTo(rest) ?? 0) < STILL);
      if (fixed) still.push(bone);
      for (const { turns } of fixed ? [first] : frames) {
        const q = (turns[bone] ?? rest).toArray();
        const big = q.reduce((best, value, i) => (Math.abs(value) > Math.abs(q[best] ?? 0) ? i : best), 0);
        const sign = (q[big] ?? 0) < 0 ? -1 : 1;
        // The largest part follows from the rest. Which one it is goes in the lowest bits.
        const others = q.filter((_, i) => i !== big).map((value) => Math.round(value * sign * Math.SQRT2 * (RANGE >> 1)) * 2);
        words.push((others[0] ?? 0) | (big & 1), (others[1] ?? 0) | (big >> 1), others[2] ?? 0);
      }
    });
    frames.forEach(({ hips }, i) => {
      const { x = 0, z = 0, turn = 0 } = root[i] ?? {};
      floats.push(hips.x, hips.y, hips.z, x, z, turn);
    });
    bytes.push(...down);
    return { name, loop, speed: Math.round(speed * 1e4) / 1e4, frames: frames.length, still, marks, ...start };
  });

  const head = { rate: FRAME_RATE, bones: bones.length, turns: words.length, moves: floats.length, down: bytes.length, clips: list };
  const text = new TextEncoder().encode(JSON.stringify(head));
  const padded = Math.ceil((text.length + 4) / 4) * 4;
  const file = new Uint8Array(padded + floats.length * 4 + words.length * 2 + bytes.length);
  file.fill(0x20, 4, padded);
  new DataView(file.buffer).setUint32(0, padded - 4, true);
  file.set(text, 4);
  file.set(new Uint8Array(Float32Array.from(floats).buffer), padded);
  file.set(new Uint8Array(Int16Array.from(words).buffer), padded + floats.length * 4);
  file.set(bytes, padded + floats.length * 4 + words.length * 2);
  return file;
}

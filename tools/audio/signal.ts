/** Arithmetic on sound, for `build.ts`. Channels are arrays of samples, normally from -1 to 1. */

export const RATE = 48_000;
export const samples = (seconds: number): number => Math.round(seconds * RATE);

/** The same numbers in every run. */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A Butterworth filter of the second order, run over the sound in place. */
export function filter(channel: Float32Array, kind: 'highpass' | 'lowpass', hertz: number): void {
  const w = (2 * Math.PI * hertz) / RATE;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / Math.SQRT2;
  const middle = kind === 'lowpass' ? 1 - cos : -(1 + cos);
  const a0 = 1 + alpha;
  const [b0, b1, a1, a2] = [Math.abs(middle) / 2 / a0, middle / a0, (-2 * cos) / a0, (1 - alpha) / a0];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < channel.length; i++) {
    const x = channel[i] ?? 0;
    const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    channel[i] = y;
  }
}

export function rms(channel: Float32Array): number {
  let sum = 0;
  for (const value of channel) sum += value * value;
  return Math.sqrt(sum / Math.max(1, channel.length));
}

export function peak(channels: readonly Float32Array[]): number {
  let highest = 0;
  for (const channel of channels) for (const value of channel) highest = Math.max(highest, Math.abs(value));
  return highest;
}

/** Brings the volume of every moment to that of the whole. All channels get the same change. */
export function evenOut(channels: readonly Float32Array[], seconds: number): void {
  const step = samples(seconds / 4);
  const count = Math.ceil((channels[0]?.length ?? 0) / step) + 1;
  const power = new Float64Array(count);
  for (const channel of channels) channel.forEach((value, i) => { power[Math.floor(i / step)] = (power[Math.floor(i / step)] ?? 0) + value * value; });
  const smooth = Float64Array.from(power, (_, i) => {
    let [sum, weight] = [0, 0];
    for (let j = Math.max(0, i - 2); j <= Math.min(count - 2, i + 2); j++) {
      const share = 3 - Math.abs(i - j);
      sum += share * (power[j] ?? 0);
      weight += share;
    }
    return Math.sqrt(sum / Math.max(weight, 1));
  });
  const mean = smooth.reduce((a, b) => a + b, 0) / count;
  const gain = Float64Array.from(smooth, (value) => mean / Math.max(value, mean * 0.05));
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i++) {
      const at = Math.max(0, i / step - 0.5);
      const k = Math.floor(at);
      const from = gain[k] ?? 1;
      channel[i] = (channel[i] ?? 0) * (from + ((gain[k + 1] ?? from) - from) * (at - k));
    }
  }
}

/** Rounds off peaks above `times` the average volume. */
export function soften(channels: readonly Float32Array[], times: number): void {
  const limit = times * Math.max(1e-6, ...channels.map(rms));
  for (const channel of channels) for (let i = 0; i < channel.length; i++) channel[i] = limit * Math.tanh((channel[i] ?? 0) / limit);
}

/** Between two samples, along a curve through four. */
export function between(channel: Float32Array, at: number): number {
  const i = Math.floor(at);
  const t = at - i;
  const [a, b, c, d] = [channel[i - 1] ?? 0, channel[i] ?? 0, channel[i + 1] ?? 0, channel[i + 2] ?? 0];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

/** How strong a frequency is around a moment. */
function strength(channel: Float32Array, middle: number, width: number, hertz: number): number {
  let [re, im] = [0, 0];
  const first = Math.max(0, Math.round(middle - width / 2));
  const last = Math.min(channel.length, first + width);
  for (let i = first; i < last; i += 4) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - first)) / width);
    const angle = (2 * Math.PI * hertz * i) / RATE;
    const value = (channel[i] ?? 0) * window;
    re += value * Math.cos(angle);
    im += value * Math.sin(angle);
  }
  return Math.hypot(re, im);
}

type Guide = readonly (readonly [time: number, hertz: number])[];

function guideAt(guide: Guide, time: number): number {
  let previous = guide[0] ?? [0, 1];
  for (const point of guide) {
    if (point[0] >= time) {
      const span = point[0] - previous[0];
      return span > 0 ? previous[1] + ((point[1] - previous[1]) * (time - previous[0])) / span : point[1];
    }
    previous = point;
  }
  return previous[1];
}

/** Finds the pitch near a guide, every 10 ms from `start` to `end`. */
export function followPitch(channel: Float32Array, guide: Guide, start: number, end: number): number[] {
  const found: number[] = [];
  for (let time = start; time <= end + 0.01; time += 0.01) {
    const about = guideAt(guide, time);
    let [best, most] = [about, 0];
    for (let k = -12; k <= 12; k++) {
      const hertz = about * (1 + k * 0.005);
      // The first two harmonics. Higher ones smear while the pitch moves.
      const total = strength(channel, time * RATE, samples(6 / about), hertz) + strength(channel, time * RATE, samples(6 / about), hertz * 2);
      if (total > most) [best, most] = [hertz, total];
    }
    found.push(best);
  }
  // Without the odd wrong ones.
  return found.map((_, i) => {
    const near = found.slice(Math.max(0, i - 3), i + 4).toSorted((a, b) => a - b);
    return near[Math.floor(near.length / 2)] ?? 0;
  });
}

/** Stretches a part of a sound so that its pitch stays at `hertz`. */
export function steadyPitch(channel: Float32Array, pitch: readonly number[], start: number, end: number, hertz: number): Float32Array {
  const out: number[] = [];
  let at = start * RATE;
  while (at < end * RATE) {
    out.push(between(channel, at));
    const k = (at / RATE - start) * 100;
    const from = pitch[Math.floor(k)] ?? hertz;
    const now = from + ((pitch[Math.floor(k) + 1] ?? from) - from) * (k % 1);
    at += hertz / now;
  }
  return Float32Array.from(out);
}

const STRIDE = 4;

/** From -1 to 1: how alike two stretches are. */
function likeness(a: Float32Array, atA: number, b: Float32Array, atB: number, length: number): number {
  let [ab, aa, bb] = [0, 1e-12, 1e-12];
  for (let i = 0; i < length; i += STRIDE) {
    const x = a[atA + i] ?? 0;
    const y = b[atB + i] ?? 0;
    ab += x * y;
    aa += x * x;
    bb += y * y;
  }
  return ab / Math.sqrt(aa * bb);
}

/** Shares of the old and the new sound during a fade, so that the volume stays the same however alike they are. */
export function fade(t: number, alike: number): [old: number, next: number] {
  const next = 0.5 - 0.5 * Math.cos(Math.PI * t);
  const old = 1 - next;
  const size = Math.sqrt(old * old + next * next + 2 * Math.max(0, alike) * old * next);
  return [old / size, next / size];
}

const mono = (channels: readonly Float32Array[]): Float32Array => {
  const [first = new Float32Array(), second] = channels;
  return second ? Float32Array.from(first, (value, i) => (value + (second[i] ?? 0)) / 2) : first;
};

/** One piece whose end fades into what came before its start. Chooses the piece where that is heard least. */
export function closeLoop(channels: readonly Float32Array[], length: number, seam: number): Float32Array[] {
  const all = mono(channels);
  const room = all.length - length - seam;
  if (room < 0) throw new Error(`the loop needs ${((length + seam) / RATE).toFixed(1)} s of sound, and there are ${(all.length / RATE).toFixed(1)} s`);
  let [start, alike] = [0, -1];
  // A rough search, then one around the best place.
  const search = (from: number, to: number, step: number): void => {
    for (let at = Math.max(0, from); at <= Math.min(room, to); at += step) {
      const score = likeness(all, at, all, at + length, seam);
      if (score > alike) [start, alike] = [at, score];
    }
  };
  search(0, room, Math.max(16, Math.floor(room / 3000)));
  search(start - 64, start + 64, 1);
  return channels.map((channel) =>
    Float32Array.from({ length }, (_, i) => {
      const value = channel[start + i] ?? 0;
      if (i >= seam) return value;
      const [old, next] = fade(i / seam, alike);
      return (channel[start + length + i] ?? 0) * old + value * next;
    }));
}

interface Piece {
  readonly part: Float32Array;
  readonly at: number;
  readonly size: number;
}

/**
 * Pieces from anywhere in `parts`, each picked to fit the last one, in a ring. The start of the last piece may move by
 * `slack`, because it has to fit on both sides: half a period of the sound is enough.
 */
export function weaveLoop(parts: readonly Float32Array[], length: number, grain: number, seam: number, slack: number, random: () => number): Float32Array {
  const count = Math.max(2, Math.round(length / (grain - seam)));
  const places = Array.from({ length: count + 1 }, (_, i) => Math.round((i * length) / count));

  /** Every piece there is, the one that fits best between two others first. */
  const rank = (size: number, before: Piece | undefined, after: Piece | undefined): { piece: Piece; score: number }[] => {
    const options: { piece: Piece; score: number }[] = [];
    for (const part of parts) {
      for (let at = 0; at + size + seam <= part.length; at += 3) {
        const start = before ? likeness(before.part, before.at + before.size, part, at, seam) : 1;
        const end = after ? likeness(part, at + size, after.part, after.at, seam) : 1;
        options.push({ piece: { part, at, size }, score: Math.min(start, end) });
      }
    }
    if (options.length === 0) throw new Error('every part must be longer than a grain and its seam');
    return options.sort((a, b) => b.score - a.score);
  };
  const isNear = (a: Piece, b: Piece, gap: number): boolean => a.part === b.part && Math.abs(a.at - b.at) < gap;

  // Follow the best fits for a while. They settle on the kind of sound that the recording has most of, and the loop
  // starts from there. Otherwise its first piece could stand out in every round.
  let settled: Piece | undefined;
  const size = places[1] ?? 0;
  for (let i = 0; i < 7; i++) settled = rank(size, settled, undefined)[0]?.piece;
  // Of the best fits then, the one that most pieces can lead up to, because one of them has to close the loop.
  const firsts: Piece[] = [];
  for (const { piece } of rank(size, settled, undefined)) {
    if (firsts.length === 8) break;
    if (!firsts.some((other) => isNear(piece, other, grain / 10))) firsts.push(piece);
  }
  let easiest = -1;
  for (const first of firsts) {
    const leaders = rank(size, undefined, first).filter(({ piece }) => !isNear(piece, first, grain / 5));
    const score = leaders[Math.min(leaders.length, 100) - 1]?.score ?? 0;
    if (score > easiest) [easiest, settled] = [score, first];
  }

  const pieces: Piece[] = settled ? [settled] : [];
  while (pieces.length < count - 1) {
    const i = pieces.length;
    const options = rank((places[i + 1] ?? 0) - (places[i] ?? 0), pieces.at(-1), undefined);
    const good = Math.min(0.75, (options[0]?.score ?? 0) * 0.9);
    // One that is far from every piece so far, or at least from the latest, if that is still a good fit.
    const clear = (others: readonly Piece[], gap: number): typeof options =>
      options.filter(({ piece, score }) => score > good && !others.some((other) => isNear(piece, other, gap)));
    const fresh = [clear(pieces, grain / 3), clear(pieces, grain / 10), clear(pieces.slice(-6), grain / 5), clear(pieces.slice(-3), grain / 5)].find((some) => some.length > 0);
    const best = (fresh ?? options).slice(0, 12);
    const pick = best[Math.floor(random() * best.length)];
    if (!pick) break;
    pieces.push(pick.piece);
  }

  // The last one, between the latest and the first.
  const latest = pieces.at(-1);
  if (latest) {
    const [start, before] = [places[count - 1] ?? 0, pieces.at(-2)];
    let best: { score: number; shift: number; piece: Piece } | undefined;
    for (let step = -20; step <= 20; step++) {
      const shift = Math.round((step * slack) / 20);
      const moved = { ...latest, size: latest.size + shift };
      if (moved.at + moved.size + seam > moved.part.length) continue;
      const option = rank(length - start - shift, moved, pieces[0]).find(({ piece }) => !isNear(piece, latest, grain / 5) && !(before && isNear(piece, before, grain / 5)));
      if (option && option.score > (best?.score ?? -1)) best = { ...option, shift };
      if (slack === 0) break;
    }
    if (!best) throw new Error('no piece closes the loop');
    pieces[pieces.length - 1] = { ...latest, size: latest.size + best.shift };
    places[count - 1] = start + best.shift;
    pieces.push(best.piece);
  }

  const ring = new Float32Array(length);
  pieces.forEach((piece, i) => {
    const before = pieces.at(i - 1) ?? piece;
    const alike = likeness(before.part, before.at + before.size, piece.part, piece.at, seam);
    for (let k = 0; k < piece.size; k++) {
      let value = piece.part[piece.at + k] ?? 0;
      if (k < seam) {
        const [old, next] = fade(k / seam, alike);
        value = (before.part[before.at + before.size + k] ?? 0) * old + value * next;
      }
      ring[(places[i] ?? 0) + k] = value;
    }
  });
  return ring;
}

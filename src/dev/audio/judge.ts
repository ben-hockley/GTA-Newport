/** Listens to a recording for faults. */

export interface Click {
  /** Seconds from the start. */
  readonly at: number;
  /** How many times sharper it is than the sound around it. */
  readonly sharpness: number;
  /** Size of the jump, where 1 is as loud as can be. */
  readonly size: number;
}

export interface Verdict {
  readonly seconds: number;
  /** Highest peak. 1 is as loud as can be. */
  readonly peak: number;
  /** Share of samples above 0.89, where the limiter bends them. */
  readonly bent: number;
  /** Average volume of the quietest, the middle and the loudest second, in decibels. */
  readonly quietest: number;
  readonly middle: number;
  readonly loudest: number;
  readonly clicks: readonly Click[];
}

const BLOCK = 64;
/** Blocks on each side that a click is compared with: about 13 ms. */
const AROUND = 10;
/** A click is sharper than this. A drum or a slammed door goes on for a while and is not one. */
const SHARP = 14;

/**
 * A click is a jump that the sound around it does not explain: the curve breaks in one place and is as smooth as before
 * right after it. Hiss from tyres and rain covers small ones here, as it does for ears. `large` leaves out what is
 * smaller, and `sharp` what is less sharp.
 */
export function findClicks(channel: Float32Array, rate: number, large = 0.02, sharp = SHARP): Click[] {
  const count = Math.floor(channel.length / BLOCK);
  const sharpest = new Float32Array(count);
  const place = new Uint32Array(count);
  for (let b = 0; b < count; b++) {
    let most = 0;
    for (let i = Math.max(3, b * BLOCK); i < (b + 1) * BLOCK; i++) {
      // The third difference is close to nothing in smooth sound.
      const jump = Math.abs((channel[i] ?? 0) - 3 * (channel[i - 1] ?? 0) + 3 * (channel[i - 2] ?? 0) - (channel[i - 3] ?? 0));
      if (jump > most) [most, place[b]] = [jump, i];
    }
    sharpest[b] = most;
  }
  const clicks: Click[] = [];
  const near: number[] = [];
  for (let b = 1; b < count - 1; b++) {
    const size = sharpest[b] ?? 0;
    if (size < large) continue;
    near.length = 0;
    for (let k = Math.max(0, b - AROUND); k <= Math.min(count - 1, b + AROUND); k++) if (Math.abs(k - b) > 1) near.push(sharpest[k] ?? 0);
    near.sort((x, y) => x - y);
    // Compared with the louder blocks around it.
    const usual = near[Math.floor(near.length * 0.75)] ?? 0;
    const sharpness = size / Math.max(usual, 1e-5);
    if (sharpness > sharp) clicks.push({ at: (place[b] ?? 0) / rate, sharpness, size });
  }
  return clicks;
}

const decibels = (value: number): number => 20 * Math.log10(Math.max(value, 1e-6));

export function judge(channels: readonly Float32Array[], rate: number, large?: number): Verdict {
  const [first = new Float32Array()] = channels;
  let [peak, bent] = [0, 0];
  const seconds: number[] = [];
  for (let from = 0; from + rate <= first.length; from += rate) {
    let sum = 0;
    for (const channel of channels) {
      for (let i = from; i < from + rate; i++) {
        const size = Math.abs(channel[i] ?? 0);
        sum += size * size;
        if (size > peak) peak = size;
        if (size > 0.89) bent++;
      }
    }
    seconds.push(Math.sqrt(sum / (rate * channels.length)));
  }
  seconds.sort((a, b) => a - b);
  return {
    seconds: first.length / rate,
    peak,
    bent: bent / Math.max(1, first.length * channels.length),
    quietest: decibels(seconds[0] ?? 0),
    middle: decibels(seconds[Math.floor(seconds.length / 2)] ?? 0),
    loudest: decibels(seconds.at(-1) ?? 0),
    clicks: channels.flatMap((channel) => findClicks(channel, rate, large)).toSorted((a, b) => a.at - b.at),
  };
}

/** A .wav file with 16 bits. */
export function toWav(channels: readonly Float32Array[], rate: number): Blob {
  const count = channels.length;
  const length = channels[0]?.length ?? 0;
  const data = new Int16Array(length * count);
  channels.forEach((channel, c) => {
    for (let i = 0; i < length; i++) data[i * count + c] = Math.round(Math.min(1, Math.max(-1, channel[i] ?? 0)) * 32767);
  });
  const header = new DataView(new ArrayBuffer(44));
  const text = (at: number, value: string): void => { for (let i = 0; i < value.length; i++) header.setUint8(at + i, value.charCodeAt(i)); };
  text(0, 'RIFF');
  header.setUint32(4, 36 + data.byteLength, true);
  text(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, count, true);
  header.setUint32(24, rate, true);
  header.setUint32(28, rate * count * 2, true);
  header.setUint16(32, count * 2, true);
  header.setUint16(34, 16, true);
  text(36, 'data');
  header.setUint32(40, data.byteLength, true);
  return new Blob([header, data], { type: 'audio/wav' });
}

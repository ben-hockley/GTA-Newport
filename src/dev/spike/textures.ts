/**
 * Makes 4096 x 4096 textures in the page, in the compressed formats that a real asset uses: one byte
 * per pixel. Each repeats a drawn tile of 1024 pixels, which costs the graphics card as much as a
 * unique texture and takes little time to make. The patterns are for the test only.
 */
import {
  CompressedTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RED_GREEN_RGTC2_Format,
  RepeatWrapping,
  RGBA_S3TC_DXT5_Format,
  SRGBColorSpace,
  type CompressedPixelFormat,
} from 'three/webgpu';
import { seeded } from './city.ts';

const TILE = 1024;
const REPEATS = 4;
/** Metres that the whole texture covers, at the 512 pixels per metre of the shared rules. */
export const TEXTURE_METRES = 8;

export type Pattern = 'brick' | 'stone' | 'render' | 'asphalt';

export interface TextureSet {
  colour: CompressedTexture;
  normal: CompressedTexture;
  /** Ambient occlusion, roughness and metalness. */
  orm: CompressedTexture;
}

interface Pixels {
  size: number;
  data: Uint8Array;
}

/** Smooth noise from 0 to 1 that repeats at the tile's edge. `cells` is a power of two. */
function noise(cells: number, seed: number): (u: number, v: number) => number {
  const random = seeded(seed);
  const grid = Float32Array.from({ length: cells * cells }, random);
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  const mask = cells - 1;
  return (u, v) => {
    const [x, y] = [u * cells, v * cells];
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const [tx, ty] = [smooth(x - x0), smooth(y - y0)];
    const at = (i: number, j: number): number => grid[(j & mask) * cells + (i & mask)] ?? 0;
    const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
    const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
    return top * (1 - ty) + bottom * ty;
  };
}

interface Surface {
  /** 0 to 1. */
  height: number;
  /** Brightness that the colour is multiplied with. */
  shade: number;
  roughness: number;
  /** 1 between bricks or stones. */
  joint: number;
}

const COLOURS: Record<Pattern, { face: [number, number, number]; joint: [number, number, number] }> = {
  brick: { face: [142, 80, 62], joint: [150, 142, 130] },
  stone: { face: [178, 164, 136], joint: [120, 112, 98] },
  render: { face: [196, 192, 182], joint: [196, 192, 182] },
  asphalt: { face: [74, 75, 77], joint: [74, 75, 77] },
};

function surface(pattern: Pattern): (u: number, v: number) => Surface {
  const coarse = noise(8, 1);
  const medium = noise(64, 2);
  const fine = noise(512, 3);
  const each = noise(32, 4);
  const courses = { brick: [8, 24, 0.045, 0.13], stone: [4, 8, 0.012, 0.022] } as const;

  return (u, v) => {
    const grain = medium(u, v) * 0.4 + fine(u, v) * 0.6;
    if (pattern === 'render' || pattern === 'asphalt') {
      const rough = pattern === 'asphalt' ? 1 : 0.35;
      const shade = 0.86 + coarse(u, v) * 0.14 + (grain - 0.5) * 0.35 * rough;
      return { height: grain * rough * 0.5, shade, roughness: 0.82 + grain * 0.14, joint: 0 };
    }
    const [across, up, gapX, gapY] = courses[pattern];
    const row = Math.floor(v * up);
    const x = u * across + (row % 2) * 0.5;
    const [inX, inY] = [x - Math.floor(x), v * up - row];
    const edge = Math.min(Math.min(inX, 1 - inX) / gapX, Math.min(inY, 1 - inY) / gapY);
    const joint = 1 - Math.min(Math.max(edge - 0.5, 0) * 2, 1);
    const own = each(((Math.floor(x) % across) + 0.5) / across, (row + 0.5) / up);
    return {
      height: (1 - joint) * 0.7 + grain * 0.2,
      shade: 0.7 + own * 0.35 + (grain - 0.5) * 0.25,
      roughness: 0.78 + joint * 0.15 + grain * 0.06,
      joint,
    };
  };
}

const byte = (value: number): number => Math.min(Math.max(Math.round(value), 0), 255);

function draw(pattern: Pattern): Record<keyof TextureSet, Pixels> {
  const at = surface(pattern);
  const { face, joint } = COLOURS[pattern];
  const create = (): Pixels => ({ size: TILE, data: new Uint8Array(TILE * TILE * 4) });
  const [colour, normal, orm] = [create(), create(), create()];
  const heights = new Float32Array(TILE * TILE);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const i = y * TILE + x;
      const point = at((x + 0.5) / TILE, (y + 0.5) / TILE);
      heights[i] = point.height;
      for (let c = 0; c < 3; c++) {
        const mixed = (face[c] ?? 0) * (1 - point.joint) + (joint[c] ?? 0) * point.joint;
        colour.data[i * 4 + c] = byte(mixed * point.shade);
      }
      colour.data[i * 4 + 3] = 255;
      orm.data[i * 4] = byte(255 * (1 - point.joint * 0.4));
      orm.data[i * 4 + 1] = byte(255 * point.roughness);
      orm.data[i * 4 + 3] = 255;
    }
  }
  const strength = 1.5;
  const mask = TILE - 1;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const height = (dx: number, dy: number): number =>
        heights[((y + dy) & mask) * TILE + ((x + dx) & mask)] ?? 0;
      const slopeX = (height(-1, 0) - height(1, 0)) * strength;
      // Compressed textures are not flipped, so v grows with y.
      const slopeY = (height(0, -1) - height(0, 1)) * strength;
      const scale = 127.5 / Math.hypot(slopeX, slopeY, 1);
      const i = (y * TILE + x) * 4;
      normal.data[i] = byte(127.5 + slopeX * scale);
      normal.data[i + 1] = byte(127.5 + slopeY * scale);
    }
  }
  return { colour, normal, orm };
}

function half({ size, data }: Pixels): Pixels {
  const to = size / 2;
  const small = new Uint8Array(to * to * 4);
  for (let y = 0; y < to; y++) {
    for (let x = 0; x < to; x++) {
      for (let c = 0; c < 4; c++) {
        const i = (y * 2 * size + x * 2) * 4 + c;
        const below = i + size * 4;
        const sum = (data[i] ?? 0) + (data[i + 4] ?? 0) + (data[below] ?? 0) + (data[below + 4] ?? 0);
        small[(y * to + x) * 4 + c] = (sum + 2) >> 2;
      }
    }
  }
  return { size: to, data: small };
}

/** BC4: one channel of 4 x 4 pixels in 8 bytes, as two ends and 3 bits for each pixel. */
export function encodeChannel(pixels: Uint8Array, channel: number, out: Uint8Array, at: number): void {
  let [low, high] = [255, 0];
  for (let i = channel; i < 64; i += 4) {
    low = Math.min(low, pixels[i] ?? 0);
    high = Math.max(high, pixels[i] ?? 0);
  }
  out[at] = high;
  out[at + 1] = low;
  let bits = 0;
  let filled = 0;
  let next = at + 2;
  for (let i = channel; i < 64; i += 4) {
    // Steps down from the high end. Index 0 is the high end, 1 the low one, 2 to 7 lie between.
    const step = high === low ? 0 : Math.round((7 * (high - (pixels[i] ?? 0))) / (high - low));
    const index = step === 0 ? 0 : step === 7 ? 1 : step + 1;
    bits |= index << filled;
    filled += 3;
    while (filled >= 8) {
      out[next++] = bits & 255;
      bits >>>= 8;
      filled -= 8;
    }
  }
}

const to565 = (r: number, g: number, b: number): number =>
  (Math.round((r * 31) / 255) << 11) | (Math.round((g * 63) / 255) << 5) | Math.round((b * 31) / 255);

/** The colour half of BC3: 4 x 4 pixels in 8 bytes, as two colours and 2 bits for each pixel. */
export function encodeColour(pixels: Uint8Array, out: Uint8Array, at: number): void {
  const low = [255, 255, 255];
  const high = [0, 0, 0];
  for (let i = 0; i < 64; i += 4) {
    for (let c = 0; c < 3; c++) {
      low[c] = Math.min(low[c] ?? 0, pixels[i + c] ?? 0);
      high[c] = Math.max(high[c] ?? 0, pixels[i + c] ?? 0);
    }
  }
  const [r0 = 0, g0 = 0, b0 = 0] = high;
  const [r1 = 0, g1 = 0, b1 = 0] = low;
  const ends = [to565(r0, g0, b0), to565(r1, g1, b1)] as const;
  out[at] = ends[0] & 255;
  out[at + 1] = ends[0] >> 8;
  out[at + 2] = ends[1] & 255;
  out[at + 3] = ends[1] >> 8;
  const [dr, dg, db] = [r0 - r1, g0 - g1, b0 - b1];
  const length = dr * dr + dg * dg + db * db;
  for (let y = 0; y < 4; y++) {
    let bits = 0;
    for (let x = 0; x < 4; x++) {
      const i = (y * 4 + x) * 4;
      const [r = 0, g = 0, b = 0] = pixels.subarray(i, i + 3);
      const t = length === 0 ? 0 : ((r0 - r) * dr + (g0 - g) * dg + (b0 - b) * db) / length;
      const step = Math.round(t * 3);
      bits |= (step === 0 ? 0 : step === 3 ? 1 : step + 1) << (x * 2);
    }
    out[at + 4 + y] = bits;
  }
}

type Encoding = 'colour' | 'normal';

/** One mip level of the whole texture. Below 4 pixels the tile is a single colour by then. */
function encodeLevel(tile: Pixels, encoding: Encoding): { data: Uint8Array; width: number; height: number } {
  const { size, data } = tile;
  const width = Math.max(size * REPEATS, 1);
  const across = Math.ceil(width / 4);
  const inTile = Math.max(size / 4, 1);
  const out = new Uint8Array(across * across * 16);
  const block = new Uint8Array(64);
  for (let by = 0; by < inTile; by++) {
    for (let bx = 0; bx < inTile; bx++) {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          const from = (((by * 4 + y) % size) * size + ((bx * 4 + x) % size)) * 4;
          for (let c = 0; c < 4; c++) block[(y * 4 + x) * 4 + c] = data[from + c] ?? 0;
        }
      }
      const at = (by * across + bx) * 16;
      if (encoding === 'colour') {
        encodeChannel(block, 3, out, at);
        encodeColour(block, out, at + 8);
      } else {
        encodeChannel(block, 0, out, at);
        encodeChannel(block, 1, out, at + 8);
      }
    }
  }
  // Repeat the first tile along its rows, and then the rows.
  const row = across * 16;
  for (let by = 0; by < inTile; by++) {
    for (let bx = inTile; bx < across; bx += inTile) {
      out.copyWithin(by * row + bx * 16, by * row, by * row + inTile * 16);
    }
  }
  for (let by = inTile; by < across; by += inTile) out.copyWithin(by * row, 0, inTile * row);
  return { data: out, width, height: width };
}

function compress(tile: Pixels, encoding: Encoding, format: CompressedPixelFormat): CompressedTexture {
  const levels = [];
  let level = tile;
  for (;;) {
    levels.push(encodeLevel(level, encoding));
    if (level.size === 1) break;
    level = half(level);
  }
  // The last levels, 2 and 1 pixels, have the colour of the whole tile.
  for (const width of [2, 1]) levels.push({ ...encodeLevel(level, encoding), width, height: width });
  const texture = new CompressedTexture(levels, TILE * REPEATS, TILE * REPEATS, format);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createTextures(pattern: Pattern): TextureSet {
  const { colour, normal, orm } = draw(pattern);
  const set = {
    colour: compress(colour, 'colour', RGBA_S3TC_DXT5_Format),
    normal: compress(normal, 'normal', RED_GREEN_RGTC2_Format),
    orm: compress(orm, 'colour', RGBA_S3TC_DXT5_Format),
  };
  set.colour.colorSpace = SRGBColorSpace;
  return set;
}

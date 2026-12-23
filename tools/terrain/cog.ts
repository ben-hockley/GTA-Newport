/** Reads part of a cloud-optimised GeoTIFF over HTTP, without downloading the rest. */
import { promisify } from 'node:util';
import { inflate } from 'node:zlib';

const unzip = promisify(inflate);

const HEADER_BYTES = 16 * 1024;
const PARALLEL = 12;
/** Bytes in one value, by TIFF field type. */
const TYPE_BYTES: Readonly<Record<number, number>> = { 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8 };
const Tag = {
  width: 256,
  height: 257,
  compression: 259,
  predictor: 317,
  tileWidth: 322,
  tileHeight: 323,
  tileOffsets: 324,
  tileBytes: 325,
  pixelScale: 33550,
  tiePoint: 33922,
} as const;

interface Field {
  type: number;
  count: number;
  /** Where the values are in the file. */
  at: number;
}

/** A rectangle of heights. Row 0 is the north edge; `NaN` where there is no data. */
export interface Raster {
  /** Easting and northing of the north-west corner, in metres. */
  west: number;
  north: number;
  /** Metres per pixel. */
  step: number;
  columns: number;
  rows: number;
  values: Float32Array;
}

export interface Area {
  west: number;
  south: number;
  east: number;
  north: number;
}

export class Cog {
  readonly #url: string;
  readonly #etag: string;
  #header: Buffer = Buffer.alloc(0);

  /** Fails if the file no longer has this `etag`, so that everyone builds from the same data. */
  constructor(url: string, etag: string) {
    this.#url = url;
    this.#etag = etag;
  }

  /**
   * Reads the area at the coarsest stored scale that has at least one pixel per `step` metres. The
   * result is cut along tile edges, so it is a little larger than the area.
   */
  async read(area: Area, step: number): Promise<Raster> {
    this.#header = await this.#fetch(0, HEADER_BYTES);
    const images = await this.#images();
    const full = images[0];
    if (!full) throw new Error('The GeoTIFF has no images');
    const scale = await this.#doubles(full, Tag.pixelScale);
    const tie = await this.#doubles(full, Tag.tiePoint);
    const [metres = NaN] = scale;
    const left = tie[3] ?? NaN;
    const top = tie[4] ?? NaN;
    const fullWidth = await this.#number(full, Tag.width);

    let image = full;
    let size = metres;
    for (const candidate of images) {
      const candidateSize = (metres * fullWidth) / (await this.#number(candidate, Tag.width));
      // Overview widths are rounded up, so their pixels are a hair smaller than they should be.
      if (candidateSize <= step * 1.01 && candidateSize > size) {
        image = candidate;
        size = Math.round(candidateSize);
      }
    }
    if ((await this.#number(image, Tag.compression)) !== 8 || image.has(Tag.predictor) && (await this.#number(image, Tag.predictor)) !== 1) {
      throw new Error('Only plain deflate tiles are supported');
    }

    const tile = await this.#number(image, Tag.tileWidth);
    const across = Math.ceil((await this.#number(image, Tag.width)) / tile);
    const span = tile * size;
    const firstColumn = Math.floor((area.west - left) / span);
    const lastColumn = Math.floor((area.east - left) / span);
    const firstRow = Math.floor((top - area.north) / span);
    const lastRow = Math.floor((top - area.south) / span);
    const columns = (lastColumn - firstColumn + 1) * tile;
    const rows = (lastRow - firstRow + 1) * tile;
    const values = new Float32Array(columns * rows).fill(NaN);

    const jobs: (() => Promise<void>)[] = [];
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        jobs.push(async () => {
          const index = row * across + column;
          const offset = await this.#element(image, Tag.tileOffsets, index);
          const bytes = await this.#element(image, Tag.tileBytes, index);
          if (bytes === 0) return;
          const data = await unzip(await this.#fetch(offset, bytes));
          for (let y = 0; y < tile; y++) {
            const start = ((row - firstRow) * tile + y) * columns + (column - firstColumn) * tile;
            for (let x = 0; x < tile; x++) {
              const value = data.readFloatLE((y * tile + x) * 4);
              if (value > -1000) values[start + x] = value;
            }
          }
        });
      }
    }
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        for (let job = jobs.pop(); job; job = jobs.pop()) await job();
      }),
    );
    return { west: left + firstColumn * span, north: top - firstRow * span, step: size, columns, rows, values };
  }

  async #fetch(from: number, length: number): Promise<Buffer> {
    if (from + length <= this.#header.length) return this.#header.subarray(from, from + length);
    const response = await fetch(this.#url, {
      headers: { range: `bytes=${String(from)}-${String(from + length - 1)}` },
    });
    if (response.status !== 206) {
      throw new Error(`${this.#url} answered ${String(response.status)} to a range request`);
    }
    const etag = response.headers.get('etag');
    if (etag !== this.#etag) throw new Error(`${this.#url} has changed: its ETag is ${String(etag)}`);
    return Buffer.from(await response.arrayBuffer());
  }

  /** The full image, then its overviews, each as a table of fields. */
  async #images(): Promise<Map<number, Field>[]> {
    if (this.#header.toString('latin1', 0, 2) !== 'II' || this.#header.readUInt16LE(2) !== 43) {
      throw new Error('Not a little-endian BigTIFF');
    }
    const images: Map<number, Field>[] = [];
    let at = Number(this.#header.readBigUInt64LE(8));
    while (at !== 0) {
      const count = Number((await this.#fetch(at, 8)).readBigUInt64LE());
      const entries = await this.#fetch(at + 8, count * 20 + 8);
      const fields = new Map<number, Field>();
      for (let i = 0; i < count; i++) {
        const entry = i * 20;
        const type = entries.readUInt16LE(entry + 2);
        const values = Number(entries.readBigUInt64LE(entry + 4));
        // Up to eight bytes are stored in the entry itself.
        const inline = values * (TYPE_BYTES[type] ?? 8) <= 8;
        fields.set(entries.readUInt16LE(entry), {
          type,
          count: values,
          at: inline ? at + 8 + entry + 12 : Number(entries.readBigUInt64LE(entry + 12)),
        });
      }
      images.push(fields);
      at = Number(entries.readBigUInt64LE(count * 20));
    }
    return images;
  }

  async #element(image: Map<number, Field>, tag: number, index: number): Promise<number> {
    const field = image.get(tag);
    if (!field || index >= field.count) throw new Error(`The GeoTIFF has no value ${String(index)} for tag ${String(tag)}`);
    const bytes = TYPE_BYTES[field.type] ?? 0;
    const data = await this.#fetch(field.at + index * bytes, bytes);
    if (field.type === 3) return data.readUInt16LE();
    if (field.type === 4) return data.readUInt32LE();
    if (field.type === 16) return Number(data.readBigUInt64LE());
    if (field.type === 12) return data.readDoubleLE();
    throw new Error(`Unexpected TIFF type ${String(field.type)}`);
  }

  #number(image: Map<number, Field>, tag: number): Promise<number> {
    return this.#element(image, tag, 0);
  }

  #doubles(image: Map<number, Field>, tag: number): Promise<number[]> {
    return Promise.all(
      Array.from({ length: image.get(tag)?.count ?? 0 }, (_, i) => this.#element(image, tag, i)),
    );
  }
}

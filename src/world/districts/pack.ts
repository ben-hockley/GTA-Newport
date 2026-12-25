/**
 * The generated `.bin` files of a district: some JSON and lists of whole numbers. Neighbours in a list are close
 * to each other, so only the differences are stored, which then compress well.
 */
export interface Packed {
  meta: unknown;
  lists: Readonly<Record<string, Int32Array>>;
}

interface Entry {
  name: string;
  count: number;
  /** Numbers that belong together, such as 3 for x, y and z. */
  size: number;
}

/** Before compression. */
export function pack(meta: unknown, lists: Readonly<Record<string, { values: ArrayLike<number>; size: number }>>): Uint8Array {
  const body: number[] = [];
  const entries = Object.entries(lists).map(([name, { values, size }]): Entry => {
    for (let i = 0; i < values.length; i++) {
      const step = (values[i] ?? 0) - (i < size ? 0 : (values[i - size] ?? 0));
      let rest = (step < 0 ? -step * 2 - 1 : step * 2) >>> 0;
      while (rest > 127) {
        body.push((rest & 127) | 128);
        rest >>>= 7;
      }
      body.push(rest);
    }
    return { name, count: values.length, size };
  });
  const head = new TextEncoder().encode(JSON.stringify({ meta, entries }));
  const bytes = new Uint8Array(4 + head.length + body.length);
  new DataView(bytes.buffer).setUint32(0, head.length, true);
  bytes.set(head, 4);
  bytes.set(body, 4 + head.length);
  return bytes;
}

export function unpack(bytes: Uint8Array): Packed {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const { meta, entries } = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as { meta: unknown; entries: Entry[] };
  const lists: Record<string, Int32Array> = {};
  let at = 4 + length;
  for (const { name, count, size } of entries) {
    const values = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      let byte = bytes[at++] ?? 0;
      let step = byte & 127;
      for (let shift = 7; byte > 127; shift += 7) {
        byte = bytes[at++] ?? 0;
        step |= (byte & 127) << shift;
      }
      values[i] = (i < size ? 0 : (values[i - size] ?? 0)) + ((step >>> 1) ^ -(step & 1));
    }
    lists[name] = values;
  }
  return { meta, lists };
}

/** Fetches a file and unpacks it. */
export async function fetchPacked(url: string): Promise<Packed> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Could not load ${url}: ${String(response.status)}`);
  return unpack(new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
}

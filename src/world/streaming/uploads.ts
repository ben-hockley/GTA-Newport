import type { StreamMesh } from './mesh.ts';

/** Meshes that belong together and can be shown only when all of them are ready. */
export interface Batch {
  readonly meshes: readonly StreamMesh[];
  /** All of it is on the graphics card. */
  ready(): void;
}

/** At most this much is sent in a frame, unless a single mesh is larger. */
export const FRAME_BYTES = 3_000_000;
export const FRAME_MESHES = 6;

interface Entry {
  readonly batch: Batch;
  left: number;
}

/**
 * Sends meshes to the graphics card a few at a time. three.js uploads a mesh when it first draws it,
 * so each one is drawn once with no triangles before it is needed.
 */
export class Uploads {
  readonly #waiting: { mesh: StreamMesh; entry: Entry }[] = [];
  /** Part of the frame that is being drawn now. */
  readonly #sent: { mesh: StreamMesh; entry: Entry }[] = [];
  /** Sent by `rush` since the last frame, and before it. */
  readonly #rushed: StreamMesh[] = [];
  readonly #drawn: StreamMesh[] = [];
  #next = 0;

  /** Meshes that still have to be sent. */
  get size(): number {
    return this.#waiting.length - this.#next + this.#sent.length;
  }

  add(batch: Batch): void {
    const entry: Entry = { batch, left: batch.meshes.length };
    if (entry.left === 0) batch.ready();
    for (const mesh of batch.meshes) this.#waiting.push({ mesh, entry });
  }

  /** Sends everything that waits with the next frame, however long that takes, and counts it as ready now. */
  rush(): void {
    const all = [...this.#sent, ...this.#waiting.slice(this.#next)];
    this.#sent.length = this.#waiting.length = this.#next = 0;
    for (const { mesh, entry } of all) {
      if (mesh.parent) {
        mesh.send(true);
        this.#rushed.push(mesh);
      }
      if (--entry.left === 0) entry.batch.ready();
    }
  }

  /** Once per frame, before it is drawn. */
  update(): void {
    // The last frame has drawn these.
    for (const { mesh, entry } of this.#sent) {
      settled(mesh);
      if (--entry.left === 0) entry.batch.ready();
    }
    this.#sent.length = 0;
    for (const mesh of this.#drawn) settled(mesh);
    this.#drawn.length = 0;
    for (const mesh of this.#rushed) this.#drawn.push(mesh);
    this.#rushed.length = 0;
    let bytes = 0;
    while (this.#next < this.#waiting.length && this.#sent.length < FRAME_MESHES) {
      const item = this.#waiting[this.#next];
      if (!item || (bytes > 0 && bytes + item.mesh.bytes > FRAME_BYTES)) break;
      this.#next++;
      bytes += item.mesh.bytes;
      // Thrown away in the meantime.
      if (item.mesh.parent) item.mesh.send(true);
      this.#sent.push(item);
    }
    if (this.#next === this.#waiting.length) this.#waiting.length = this.#next = 0;
  }
}

function settled(mesh: StreamMesh): void {
  if (!mesh.parent) return;
  mesh.send(false);
  mesh.release();
}

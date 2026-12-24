import { FAR_CHUNKS } from './grid.ts';
import { PatchMesh } from './mesh.ts';
import type { Piece, Pieces } from './pieces.ts';
import type { ChunkView } from './view.ts';
import { request } from './view.ts';
import type { Plot } from '../buildings/plot.ts';

/**
 * The skyline: 4 by 4 chunks in one mesh of plain boxes and roofs, whose windows, doors and colours the
 * shader draws. Always in memory, so there is something to see wherever the player looks.
 */
export class FarBlock {
  readonly piece: Piece;
  readonly #chunks: readonly ChunkView[];

  constructor(pieces: Pieces, chunks: readonly { view: ChunkView; plots: readonly Plot[] }[]) {
    if (chunks.length > FAR_CHUNKS * FAR_CHUNKS) throw new Error('Too many chunks for a far block');
    this.#chunks = chunks.map(({ view }) => view);
    const patches = chunks.map(({ plots }) => plots);
    this.piece = pieces.make(request(patches.length > 1 ? patches : [...patches, []], 3));
  }

  /** After its chunks. */
  update(frame: number): void {
    this.piece.want(0, frame);
    const { state, meshes } = this.piece;
    const [mesh] = meshes;
    if (state !== 'ready' || !(mesh instanceof PatchMesh)) return;
    if (!mesh.shown) this.piece.show(true);
    for (let i = 0; i < this.#chunks.length; i++) mesh.setPatch(i, this.#chunks[i]?.far ?? 0);
  }
}

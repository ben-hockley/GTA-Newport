import { type BufferGeometry, Group } from 'three/webgpu';
import type { BuildRequest, BuildResult } from './build.ts';
import type { Looks } from './looks.ts';
import { casterGeometry, type Look, PatchMesh, StreamMesh, surfaceGeometry } from './mesh.ts';
import type { Batch, Uploads } from './uploads.ts';
import type { BuildQueue, Job } from './workers.ts';

/** Frames until dropped geometry is disposed of again: far longer than it takes to compile shaders in the background. */
const SETTLED = 1200;

export type PieceState = 'absent' | 'building' | 'sending' | 'ready';

/** Some buildings at one level of detail: built when wanted, and kept until the memory is needed. */
export class Piece implements Batch {
  meshes: readonly StreamMesh[] = [];
  /** Throws the shadow in the sharp shadow map, if the meshes do not. */
  caster: StreamMesh | undefined;
  state: PieceState = 'absent';
  bytes = 0;
  /** The last frame in which it was wanted. */
  used = -1;
  readonly request: BuildRequest;
  readonly #pieces: Pieces;
  #job: Job | undefined;
  /** Changes when the piece is thrown away, so that a late result is noticed. */
  #life = 0;

  constructor(pieces: Pieces, request: BuildRequest) {
    this.#pieces = pieces;
    this.request = request;
  }

  /** Asks for it, or changes how urgent it is. The lowest priority goes first. */
  want(priority: number, frame: number): void {
    this.used = frame;
    if (this.#job) this.#job.priority = priority;
    if (this.state !== 'absent') return;
    this.state = 'building';
    const life = this.#life;
    const job: Job = {
      priority,
      run: async (builder) => {
        const result = await builder.build(this.request);
        if (this.#job === job) this.#job = undefined;
        await this.#receive(result, life);
      },
    };
    this.#job = job;
    this.#pieces.queue.add(job);
  }

  /** Takes it out of the queue, if it still waits there. */
  giveUp(): void {
    if (this.#job && this.#pieces.queue.cancel(this.#job)) {
      this.#job = undefined;
      this.state = 'absent';
    }
  }

  async #receive(result: BuildResult, life: number): Promise<void> {
    const { looks, uploads, group } = this.#pieces;
    const patched = this.request.patches.length > 1;
    const found = await Promise.all(result.surfaces.map(({ name }) => looks.get(patched ? 'patches' : name)));
    if (life !== this.#life) return;
    const meshes = result.surfaces.flatMap((surface, i) => {
      const look = found[i];
      if (!look) return [];
      const mesh = this.#pieces.mesh(surfaceGeometry(surface), look, patched);
      mesh.name = surface.name;
      // Level 0 has a caster, and the shadow of level 1 comes from the chunk's plain mesh.
      mesh.castShadow = this.request.level === 2;
      mesh.receiveShadow = true;
      return [mesh];
    });
    if (result.caster) {
      this.caster = this.#pieces.mesh(casterGeometry(result.caster), looks.unseen);
      this.caster.name = 'shadow';
      this.caster.castShadow = true;
      this.caster.views.scene = this.caster.views.wide = false;
      meshes.push(this.caster);
    }
    for (const mesh of meshes) {
      mesh.position.set(...this.request.centre);
      mesh.updateMatrix();
      mesh.updateMatrixWorld(true);
    }
    group.add(...meshes);
    this.meshes = meshes;
    this.bytes = meshes.reduce((sum, { bytes }) => sum + bytes, 0);
    this.#pieces.bytes += this.bytes;
    this.state = 'sending';
    uploads.add(this);
  }

  ready(): void {
    if (this.state === 'sending') this.state = 'ready';
  }

  show(shown: boolean): void {
    for (const mesh of this.meshes) mesh.show(shown);
  }

  setFade(fade: number): void {
    for (const mesh of this.meshes) if (mesh !== this.caster) mesh.setFade(fade);
  }

  /** Frees everything. It can be wanted again. */
  drop(): void {
    this.giveUp();
    this.#life++;
    this.#job = undefined;
    this.#pieces.forget(this.meshes);
    this.#pieces.bytes -= this.bytes;
    this.meshes = [];
    this.caster = undefined;
    this.bytes = 0;
    this.state = 'absent';
  }
}

/** All pieces, and the memory they take. */
export class Pieces {
  readonly group = new Group();
  readonly queue: BuildQueue;
  readonly looks: Looks;
  readonly uploads: Uploads;
  /** Of meshes, on the graphics card. */
  bytes = 0;
  readonly #all: Piece[] = [];
  /** Meshes without buildings, by material. */
  readonly #spare = new Map<Look, StreamMesh[]>();
  /** Dropped geometry, the oldest first, and the frame of its second disposal. */
  readonly #dropped: { geometry: BufferGeometry; due: number }[] = [];
  #frame = 0;

  constructor(queue: BuildQueue, looks: Looks, uploads: Uploads) {
    this.queue = queue;
    this.looks = looks;
    this.uploads = uploads;
    this.group.name = 'streaming';
    this.group.matrixAutoUpdate = false;
  }

  make(request: BuildRequest): Piece {
    const piece = new Piece(this, request);
    this.#all.push(piece);
    return piece;
  }

  /** Stops waiting for what this frame does not want, and frees the oldest of the rest while there is too much. */
  trim(limit: number, frame: number): void {
    this.#frame = frame;
    while (this.#dropped[0] && this.#dropped[0].due <= frame) this.#dropped.shift()?.geometry.dispose();
    for (const piece of this.#all) if (piece.used < frame && piece.state === 'building') piece.giveUp();
    while (this.bytes > limit) {
      let oldest: Piece | undefined;
      for (const piece of this.#all) {
        if (piece.state !== 'ready' || piece.used >= frame) continue;
        if (!oldest || piece.used < oldest.used) oldest = piece;
      }
      if (!oldest) return;
      oldest.drop();
    }
  }

  /**
   * Frees the buildings and keeps the meshes. Geometry is disposed of once more later: its mesh may still be on
   * three.js's list of shaders to compile in the background, and when its turn comes, three.js sends it again.
   */
  forget(meshes: readonly StreamMesh[]): void {
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.release();
      this.#dropped.push({ geometry: mesh.geometry, due: this.#frame + SETTLED });
      const spare = this.#spare.get(mesh.look);
      if (spare) spare.push(mesh);
      else this.#spare.set(mesh.look, [mesh]);
    }
  }

  /** A mesh that is not in the scene yet, used before if possible. A look belongs to one kind of mesh and geometry. */
  mesh(geometry: BufferGeometry, look: Look, patched = false): StreamMesh {
    const spare = this.#spare.get(look)?.pop();
    if (!spare) return new (patched ? PatchMesh : StreamMesh)(geometry, look);
    spare.reuse(geometry);
    return spare;
  }

  dispose(): void {
    for (const piece of this.#all) piece.drop();
    this.#dropped.length = 0;
    for (const spares of this.#spare.values()) for (const mesh of spares) mesh.dispose();
    this.#spare.clear();
    this.group.removeFromParent();
  }
}

import type { Plot } from '../buildings/plot.ts';
import { build, type BuildRequest, type BuildResult, prepare, type Tools } from './build.ts';
import { type SolidGroup, solidGroups } from './shapes.ts';

export type Order = { tools: Tools } | { request: BuildRequest } | { plots: readonly Plot[] };
export type Answer = { result: BuildResult } | { solids: SolidGroup[] } | { error: string };

/** Something that can carry out builds, one at a time. */
export interface Builder {
  build(request: BuildRequest): Promise<BuildResult>;
  /** What these buildings are solid like. */
  solids(plots: readonly Plot[]): Promise<SolidGroup[]>;
  dispose(): void;
}

/** Work that waits for a builder. */
export interface Job {
  /** The lowest goes first. May change while the job waits. */
  priority: number;
  /** The builder takes no other job until this has finished. */
  run(builder: Builder): Promise<void>;
}

/** One thread. */
class WorkerBuilder implements Builder {
  readonly #worker = new Worker(new URL('./build.worker.ts', import.meta.url), { type: 'module', name: 'streaming' });

  constructor(tools: Tools) {
    this.#worker.postMessage({ tools } satisfies Order);
  }

  async build(request: BuildRequest): Promise<BuildResult> {
    const answer = await this.#ask({ request });
    if ('result' in answer) return answer.result;
    throw new Error('A streaming worker gave the wrong answer');
  }

  async solids(plots: readonly Plot[]): Promise<SolidGroup[]> {
    const answer = await this.#ask({ plots });
    if ('solids' in answer) return answer.solids;
    throw new Error('A streaming worker gave the wrong answer');
  }

  #ask(order: Order): Promise<Exclude<Answer, { error: string }>> {
    return new Promise((resolve, reject) => {
      this.#worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if ('error' in data) reject(new Error(data.error));
        else resolve(data);
      };
      this.#worker.onerror = (event) => {
        reject(new Error(event.message || 'A streaming worker failed to start'));
      };
      this.#worker.postMessage(order);
    });
  }

  dispose(): void {
    this.#worker.terminate();
  }
}

/** Builds on the main thread, for tests. */
export class LocalBuilder implements Builder {
  readonly #tools: Tools;

  constructor(tools: Tools) {
    this.#tools = tools;
    prepare(tools);
  }

  build(request: BuildRequest): Promise<BuildResult> {
    return Promise.resolve().then(() => build(request, this.#tools.kit));
  }

  solids(plots: readonly Plot[]): Promise<SolidGroup[]> {
    return Promise.resolve().then(() => solidGroups(plots));
  }

  dispose(): void {
    // Nothing to free.
  }
}

/** Leaves cores for the game, the browser and the graphics driver. */
export function startWorkers(tools: Tools): Builder[] {
  const count = Math.min(Math.max(Math.floor(navigator.hardwareConcurrency / 2) - 1, 1), 3);
  return Array.from({ length: count }, () => new WorkerBuilder(tools));
}

/** Hands jobs to builders as they become free, the most urgent first. */
export class BuildQueue {
  readonly #free: Builder[];
  readonly #builders: readonly Builder[];
  readonly #waiting = new Set<Job>();
  readonly #running = new Set<Promise<void>>();
  readonly #onError: (error: unknown) => void;

  constructor(builders: readonly Builder[], onError: (error: unknown) => void) {
    this.#builders = builders;
    this.#free = [...builders];
    this.#onError = onError;
  }

  /** Waiting and running. */
  get size(): number {
    return this.#waiting.size + this.#running.size;
  }

  add(job: Job): void {
    this.#waiting.add(job);
  }

  /** Returns false if it is too late: the job is running or done. */
  cancel(job: Job): boolean {
    return this.#waiting.delete(job);
  }

  /** Gives free builders something to do. Call after adding jobs and changing priorities. */
  pump(): void {
    while (this.#waiting.size > 0) {
      const builder = this.#free.pop();
      if (!builder) return;
      let next: Job | undefined;
      for (const job of this.#waiting) if (!next || job.priority < next.priority) next = job;
      if (!next) return;
      const job = next;
      this.#waiting.delete(job);
      const run: Promise<void> = job
        .run(builder)
        .catch(this.#onError)
        .then(() => {
          this.#running.delete(run);
          this.#free.push(builder);
          this.pump();
        });
      this.#running.add(run);
    }
  }

  /** Resolves when nothing waits or runs. */
  async idle(): Promise<void> {
    this.pump();
    while (this.#running.size > 0) await Promise.race(this.#running);
  }

  dispose(): void {
    this.#waiting.clear();
    for (const builder of this.#builders) builder.dispose();
  }
}

export interface Line {
  /** Empty for sounds and unknown voices. */
  readonly speaker: string;
  readonly text: string;
  readonly seconds: number;
}

type Handler = (line: Line) => void;

/** Where spoken lines come in, until the shared contracts have an event for them. See issue #28. */
class Subtitles {
  readonly #handlers = new Set<Handler>();

  onLine(handler: Handler): () => void {
    this.#handlers.add(handler);
    return () => {
      this.#handlers.delete(handler);
    };
  }

  say(line: Line): void {
    for (const handler of this.#handlers) handler(line);
  }
}

export const subtitles = new Subtitles();

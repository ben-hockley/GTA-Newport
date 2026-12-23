/**
 * Props for other code in `src/world/`, such as districts, buildings and streaming. Read
 * `docs/props.md` first. `await props.ready` before using the rest.
 */
import type { Breakables } from './breakables.ts';
import type { Placement, PropField, PropGroup } from './field.ts';

export { PROP_NAMES, type PropName } from './catalogue.ts';
export type { Placement, PropGroup } from './field.ts';
export { dress, type Look, type Strip } from './scatter.ts';
export { type SignalPlace, signalState } from './streets.ts';

class Props {
  #field: PropField | undefined;
  #breakables: Breakables | undefined;
  #open: () => void = () => undefined;
  /** Resolves when props can be added. */
  readonly ready = new Promise<void>((resolve) => {
    this.#open = resolve;
  });

  /** For the props system only. */
  start(field: PropField, breakables: Breakables): void {
    this.#field = field;
    this.#breakables = breakables;
    this.#open();
  }

  /** Adds props, for example those of a chunk. Keep the result to take them away again. */
  add(placements: readonly Placement[]): PropGroup {
    if (!this.#field) throw new Error('Wait for props.ready before adding props');
    return this.#field.add(placements);
  }

  remove(group: PropGroup): void {
    this.#breakables?.forget(group);
    this.#field?.remove(group);
  }
}

export const props = new Props();

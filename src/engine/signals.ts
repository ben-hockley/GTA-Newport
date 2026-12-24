/**
 * Traffic lights and crossings. Lamps, cars and people all ask here, so they always agree:
 *
 *     signalState(stop, signals.seconds);         // 0 red, 1 red and amber, 2 green, 3 amber
 *     crossings.busy('upper-dock-street/crossing')  // Someone is on it, or steps out now.
 */

/** What decides a light: a stop line of `lanes.json`, a crossing of `walk.json` or a lamp. */
export interface SignalPhase {
  /** Id of the junction in `roads.json`, or of the crossing in `walk.json` where there is no junction. */
  readonly node: string;
  /** Those with the same phase have green together. */
  readonly phase: number;
  readonly phases: number;
}

export type SignalState = 0 | 1 | 2 | 3;

/** Seconds of each part of a phase. */
const GREEN = 14;
const AMBER = 3;
const ALL_RED = 2;
const RED_AMBER = 2;
const ONE = RED_AMBER + GREEN + AMBER + ALL_RED;

/** Junctions do not all change at once. Worked out once for each. */
const offsets = new Map<string, number>();
function offsetOf(node: string): number {
  let offset = offsets.get(node);
  if (offset === undefined) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < node.length; i++) hash = Math.imul(hash ^ node.charCodeAt(i), 0x01000193) >>> 0;
    offset = ((hash % 9973) / 9973) * ONE;
    offsets.set(node, offset);
  }
  return offset;
}

/** Seconds since this phase last began, from 0 up to the length of the whole cycle. */
function into({ node, phase, phases }: SignalPhase, seconds: number): number {
  const cycle = ONE * phases;
  return (((seconds + offsetOf(node) - phase * ONE) % cycle) + cycle) % cycle;
}

/** 0 red, 1 red and amber, 2 green, 3 amber, for traffic. */
export function signalState(signal: SignalPhase, seconds: number): SignalState {
  const mine = into(signal, seconds);
  if (mine >= ONE - ALL_RED) return 0;
  return mine < RED_AMBER ? 1 : mine < RED_AMBER + GREEN ? 2 : 3;
}

/** Seconds until traffic stops being held at red: 0 while it is not red. People need this long to cross. */
export function redLeft(signal: SignalPhase, seconds: number): number {
  const mine = into(signal, seconds);
  return mine < ONE - ALL_RED ? 0 : ONE * signal.phases - mine;
}

/** The clock of every light. `src/world/props/` moves it on once in each fixed step, before anyone in `ai` looks. */
export const signals = { seconds: 0 };

/** Who is on the crossings, by the ids of `walk.json`: `<road>/crossing`, or `<road>/from` and `<road>/to` at junctions. */
class Crossings {
  readonly #people = new Map<string, number>();

  /** Someone steps on to it, or is about to and will not be stopped. Call `leave` for each `enter`. */
  enter(id: string): void {
    this.#people.set(id, (this.#people.get(id) ?? 0) + 1);
  }

  leave(id: string): void {
    this.#people.set(id, Math.max(0, (this.#people.get(id) ?? 0) - 1));
  }

  /** Whether drivers have to wait for someone. */
  busy(id: string): boolean {
    return (this.#people.get(id) ?? 0) > 0;
  }

  clear(): void {
    this.#people.clear();
  }
}

export const crossings = new Crossings();

import type { Vec3 } from './contracts.ts';

/**
 * How any folder makes fire, smoke, sparks and flying bits:
 *
 *     const plume = effects.plume(engine.position);
 *     plume.smoke = 0.6;                       // change any of its numbers at any time
 *     plume.position.copy(engine.position);    // as it drives
 *     plume.stop();
 *     effects.sparks(contact, { x: 0, y: 3, z: 0 }, 12);
 *
 * `src/render/effects/` supplies them. The names live here because feature folders may import only from `src/engine/`.
 * Explosions are seen by themselves: emit `explosion`. docs/effects.md explains the rest.
 */

/** Something that burns or smokes until it is stopped. All of it may be changed at any time. */
export interface Plume {
  /** Where it comes from, in the world. */
  readonly position: Vec3;
  /** How fast that moves, in m/s. What rises from it starts out with a part of this. */
  readonly velocity: Vec3;
  /** 0 is no fire, and 1 as much as fits on `size`. */
  flames: number;
  /** 0 is none, and 1 thick. */
  smoke: number;
  /** 0 is white, as steam is, and 1 black, as from burning tyres. */
  shade: number;
  /** Metres from its middle to its edge. */
  size: number;
  /** Height of the ground, which smoke does not go through. */
  ground: number;
  /** Lets go of it. What is in the air stays there until it fades. */
  stop(): void;
}

export type Debris = 'glass' | 'metal' | 'stone';

export interface EffectSource {
  plume(at: Readonly<Vec3>, spots?: readonly Readonly<Vec3>[]): Plume;
  /** `way` is their mean speed in m/s. They spread by about half of that. */
  sparks(at: Readonly<Vec3>, way: Readonly<Vec3>, count: number): void;
  /** Bits that fly, bounce once or twice and lie there for a while. `spread` is how far apart they start, in metres. */
  debris(kind: Debris, at: Readonly<Vec3>, way: Readonly<Vec3>, count: number, spread: number): void;
  /** One cloud of dust or smoke. `shade` is as for a plume, and `size` how wide it gets, in metres. */
  puff(at: Readonly<Vec3>, way: Readonly<Vec3>, size: number, shade: number, seconds: number): void;
}

const NOTHING: Omit<Plume, 'position' | 'velocity'> = { flames: 0, smoke: 0, shade: 0.5, size: 0.5, ground: -Infinity, stop: () => undefined };

class Effects implements EffectSource {
  #source: EffectSource | undefined;

  /** Called by `src/render/effects/`. */
  provide(source: EffectSource | undefined): void {
    this.#source = source;
  }

  /** With `spots`, which are copied, it burns on those places instead of evenly around the middle. */
  plume(at: Readonly<Vec3>, spots?: readonly Readonly<Vec3>[]): Plume {
    return this.#source?.plume(at, spots) ?? { ...NOTHING, position: { ...at }, velocity: { x: 0, y: 0, z: 0 } };
  }

  sparks(at: Readonly<Vec3>, way: Readonly<Vec3>, count: number): void {
    this.#source?.sparks(at, way, count);
  }

  debris(kind: Debris, at: Readonly<Vec3>, way: Readonly<Vec3>, count: number, spread: number): void {
    this.#source?.debris(kind, at, way, count, spread);
  }

  puff(at: Readonly<Vec3>, way: Readonly<Vec3>, size: number, shade: number, seconds: number): void {
    this.#source?.puff(at, way, size, shade, seconds);
  }
}

export const effects = new Effects();

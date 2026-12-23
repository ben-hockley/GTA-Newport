/**
 * How any folder adds a light that shines at night, such as a street lamp or a headlight:
 *
 *     const lamp = lamps.add({ position: [4, 6, -2], colour: '#ffd9a0', candela: 16, range: 24 });
 *     lamp.position.set(5, 6, -2);
 *     lamp.on = false;
 *     lamps.remove(lamp);
 *
 * Thousands are fine: `src/render/lighting/` lights the ones near the camera and lets the closest few cast
 * shadows. The glowing glass is not part of it; give that an emissive material.
 */
import { Color, Vector3 } from 'three/webgpu';

export interface LampOptions {
  readonly position: readonly [x: number, y: number, z: number];
  /** Straight down if left out. */
  readonly direction?: readonly [x: number, y: number, z: number];
  readonly colour: string;
  /** Brightness. A 6 m street lamp has about 16. */
  readonly candela: number;
  /** Metres at which its light ends. Keep it short: every pixel in range costs time. */
  readonly range: number;
  /** From the middle of the beam to its edge, in radians, below a quarter turn. 1.25 if left out. */
  readonly angle?: number;
  /** Softness of the edge, 0 to 1. */
  readonly penumbra?: number;
  /** Whether it may cast shadows when it is among the closest. True if left out. */
  readonly shadows?: boolean;
  /** Lit by day too. Otherwise it follows the sky's darkness. */
  readonly always?: boolean;
}

export interface Lamp {
  /** Change it to move the lamp. */
  readonly position: Vector3;
  /** Unit length. */
  readonly direction: Vector3;
  readonly colour: Color;
  candela: number;
  on: boolean;
  readonly range: number;
  readonly angle: number;
  readonly penumbra: number;
  readonly shadows: boolean;
  readonly always: boolean;
}

export class Lamps {
  readonly #all: Lamp[] = [];

  /** Every lamp, in no order that means anything. */
  get all(): readonly Lamp[] {
    return this.#all;
  }

  add(options: LampOptions): Lamp {
    const { angle = 1.25 } = options;
    if (!(angle > 0 && angle < Math.PI / 2)) throw new Error('A lamp needs an angle between 0 and a quarter turn');
    const lamp: Lamp = {
      position: new Vector3(...options.position),
      direction: new Vector3(...(options.direction ?? [0, -1, 0])).normalize(),
      colour: new Color(options.colour),
      candela: options.candela,
      on: true,
      range: options.range,
      angle,
      penumbra: options.penumbra ?? 0.6,
      shadows: options.shadows ?? true,
      always: options.always ?? false,
    };
    this.#all.push(lamp);
    return lamp;
  }

  remove(lamp: Lamp): void {
    const at = this.#all.indexOf(lamp);
    if (at < 0) return;
    const last = this.#all.pop();
    if (last && last !== lamp) this.#all[at] = last;
  }
}

/** The game's lamps. */
export const lamps = new Lamps();

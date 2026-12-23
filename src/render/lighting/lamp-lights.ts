/**
 * Lights the lamps in `engine/lamps.ts` that are near the camera.
 *
 * The lights are a fixed set that moves from lamp to lamp, because three rebuilds every material when a light
 * with shadows comes or goes. The ones without shadows are sorted into clusters by `ClusteredLighting`, so a
 * pixel only counts the few that reach it.
 */
import { Group, type PerspectiveCamera, SpotLight, Vector3 } from 'three/webgpu';
import type { Lamp } from '../../engine/lamps.ts';
import type { Quality } from '../pipeline/quality.ts';
import { LampChoice } from './lamp-choice.ts';
import { ShadowLayers } from './shadow-layers.ts';

/** Frames between two choices. Lamps fade in and out far away, so nobody sees the wait. */
const CHOOSE_EVERY = 8;
/** Only lamps this close cast shadows. */
const SHADOW_REACH = 45;
const FADE_SECONDS = 0.45;
const SHADOW_SIZE = 1024;
/** Further than this between two frames is a cut and not a movement, in metres. */
const CUT = 12;

interface ShadowLamp {
  readonly light: SpotLight;
  lamp: Lamp | undefined;
  /** 0 to 1: how much of its lamp's light comes from here instead of from the light without shadows. */
  share: number;
}

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export class LampLights {
  readonly object = new Group();
  readonly #choice: LampChoice;
  readonly #layers: ShadowLayers;
  readonly #plain: SpotLight[] = [];
  readonly #shadowed: ShadowLamp[] = [];
  readonly #wanted: (Lamp | undefined)[] = [];
  #frame = 0;
  #reach = 0;
  #dark = false;
  readonly #eye = new Vector3(Infinity);

  constructor({ lamps, shadowLamps }: Quality) {
    this.#choice = new LampChoice(lamps);
    this.#layers = new ShadowLayers(SHADOW_SIZE, shadowLamps);
    this.object.name = 'Lamps';
    for (let i = 0; i < lamps; i++) this.#plain.push(this.#light());
    for (let i = 0; i < shadowLamps; i++) {
      const light = this.#light();
      light.visible = true;
      light.castShadow = true;
      light.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
      light.shadow.shadowNode = this.#layers.node(light, light.shadow, i);
      light.shadow.camera.near = 0.3;
      light.shadow.bias = -0.002;
      light.shadow.normalBias = 0.03;
      light.shadow.autoUpdate = false;
      this.#shadowed.push({ light, lamp: undefined, share: 0 });
    }
  }

  #light(): SpotLight {
    const light = new SpotLight(0xffffff, 0);
    light.decay = 2;
    light.visible = false;
    this.object.add(light, light.target);
    return light;
  }

  /** `darkness` is the sky's: 0 by day to 1 when lamps are lit. */
  update(all: readonly Lamp[], camera: PerspectiveCamera, darkness: number, dt: number): void {
    const eye = camera.position;
    const choice = this.#choice;
    const cut = this.#eye.distanceTo(eye) > CUT;
    this.#eye.copy(eye);
    const dark = darkness > 0.01;
    if (this.#frame++ % CHOOSE_EVERY === 0 || cut || dark !== this.#dark) {
      this.#dark = dark;
      choice.choose(all, eye, dark);
      this.#wantShadows(eye);
    }
    // Falls at once and rises slowly, so that a crowded place never drops a lamp that still shines. A cut to another
    // place starts afresh.
    this.#reach = cut ? choice.reach : Math.min(choice.reach, this.#reach + dt * 60);

    for (const slot of this.#shadowed) this.#updateShadowed(slot, eye, darkness, dt);
    for (let i = 0; i < this.#plain.length; i++) {
      const light = this.#plain[i];
      if (!light) continue;
      const lamp = i < choice.count ? choice.lamps[i] : undefined;
      let strength = lamp ? this.#strength(lamp, eye, darkness) : 0;
      if (lamp) for (const slot of this.#shadowed) if (slot.lamp === lamp) strength *= 1 - slot.share;
      light.visible = strength > 0.0001;
      if (lamp && light.visible) this.#place(light, lamp, strength);
    }
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const light of this.#plain) light.dispose();
    for (const { light } of this.#shadowed) light.dispose();
    this.#layers.dispose();
  }

  #strength(lamp: Lamp, eye: PerspectiveCamera['position'], darkness: number): number {
    if (!lamp.on) return 0;
    const seen = 1 - smooth(this.#reach * 0.72, this.#reach * 0.96, lamp.position.distanceTo(eye));
    return lamp.candela * seen * (lamp.always ? 1 : smooth(0.35, 0.8, darkness));
  }

  #place(light: SpotLight, lamp: Lamp, strength: number): void {
    light.position.copy(lamp.position);
    light.target.position.copy(lamp.position).add(lamp.direction);
    light.color.copy(lamp.colour);
    light.intensity = strength;
    light.distance = lamp.range;
    light.angle = lamp.angle;
    light.penumbra = lamp.penumbra;
  }

  /** The closest lamps, keeping those that already have shadows unless another is clearly closer. */
  #wantShadows(eye: PerspectiveCamera['position']): void {
    const wanted = this.#wanted;
    wanted.length = 0;
    const { lamps, count } = this.#choice;
    for (let i = 0; i < count && wanted.length < this.#shadowed.length; i++) {
      const lamp = lamps[i];
      if (lamp?.shadows && lamp.position.distanceTo(eye) < SHADOW_REACH) wanted.push(lamp);
    }
    const furthest = wanted.at(-1)?.position.distanceTo(eye) ?? 0;
    for (const { lamp } of this.#shadowed) {
      if (!lamp?.on || wanted.includes(lamp) || wanted.length === 0) continue;
      if (lamp.position.distanceTo(eye) < furthest * 1.2) wanted[wanted.length - 1] = lamp;
    }
  }

  #updateShadowed(slot: ShadowLamp, eye: PerspectiveCamera['position'], darkness: number, dt: number): void {
    const keep = slot.lamp !== undefined && slot.lamp.on && this.#wanted.includes(slot.lamp);
    slot.share = Math.min(1, Math.max(0, slot.share + (keep ? dt : -dt) / FADE_SECONDS));
    if (!keep && slot.share === 0) {
      slot.lamp = this.#wanted.find((lamp) => lamp && !this.#shadowed.some((other) => other.lamp === lamp));
    }
    const { light, lamp } = slot;
    const strength = lamp ? this.#strength(lamp, eye, darkness) * slot.share : 0;
    light.intensity = strength;
    if (!lamp || strength <= 0) return;
    this.#place(light, lamp, strength);
    // They take turns, so that lamps never add more than one shadow map to a frame.
    const turn = this.#shadowed.indexOf(slot);
    if (this.#frame % Math.max(2, this.#shadowed.length) === turn) light.shadow.needsUpdate = true;
  }
}

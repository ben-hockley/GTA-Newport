/** The last step: sharpens what upscaling has softened, and lays film grain over it. */
import { exp2, float, floor, Fn, fract, ivec2, luminance, max, min, screenCoordinate, sin, dot, textureLoad, textureSize, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import type { Node, TextureNode } from 'three/webgpu';

export const finish = {
  /** 0 is sharpest. Each step of 1 halves the effect. */
  softness: uniform(0.9),
  /** Share of full brightness. */
  grain: uniform(0.022),
  /** Changes every frame. */
  seed: uniform(0),
};

/** `picture` holds the finished colours as the screen wants them, from 0 to 1. */
export function sharpenAndGrain(picture: TextureNode): Node<'vec4'> {
  return Fn(() => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    const size = vec2(textureSize(textureLoad(picture))).toVar();
    const at = floor(uv().mul(size)).toVar();
    const read = (x: number, y: number): Node<'vec3'> => textureLoad(picture, ivec2(at.add(vec2(x, y)).clamp(vec2(0), size.sub(1)))).rgb;
    // The idea of AMD's RCAS: as much sharpening as fits before any neighbour would be overshot.
    const middle = read(0, 0).toVar();
    const [up, left, right, down] = [read(0, -1).toVar(), read(-1, 0).toVar(), read(1, 0).toVar(), read(0, 1).toVar()];
    const low = min(min(up, left), min(right, down)).toVar();
    const high = max(max(up, left), max(right, down)).toVar();
    const roomBelow = min(low, middle).div(high.mul(4).max(0.0001));
    const roomAbove = vec3(1).sub(max(high, middle)).div(vec3(4).sub(low.mul(4)).max(0.0001));
    const room = min(roomBelow, roomAbove).toVar();
    const amount = min(min(room.r, room.g), room.b).clamp(0, 0.1875).mul(exp2(finish.softness.negate())).toVar();
    const sharp = middle.sub(up.add(left).add(right).add(down).mul(amount)).div(float(1).sub(amount.mul(4)));

    // Grain is strongest in the middle tones. It also hides the steps in dark skies.
    const random = (salt: number): Node<'float'> => fract(sin(dot(screenCoordinate.xy.add(finish.seed.mul(17.31).add(salt)), vec2(12.9898, 78.233))).mul(43758.5453));
    const noise = random(0).add(random(3.7)).sub(1);
    const tone = luminance(sharp).clamp(0, 1).toVar();
    const strength = finish.grain.mul(tone.mul(tone.oneMinus()).mul(2.6).add(0.35));
    return vec4(sharp.add(noise.mul(strength)).clamp(0, 1), 1);
  })();
}

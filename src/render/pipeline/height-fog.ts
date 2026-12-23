/** Mist that lies on low ground, on top of the sky's haze, which does not know about height. */
import { clamp, dot, exp, float, max, mix, pow, uniform } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { skyUniforms } from '../sky/shader.ts';

export const mist = {
  /** Share of light lost per metre at river level. */
  density: uniform(0),
  /** Metres of height in which it thins to about a third. */
  depth: uniform(16),
};

/** Same colour as the sky's haze, so that both end in the horizon behind them. See `hazeColour` in `shader.ts`. */
export function colourTowards(direction: Node<'vec3'>): Node<'vec3'> {
  const u = skyUniforms;
  const across = dot(direction.xz, u.sunAcross).toVar();
  return mix(mix(u.hazeAway, u.hazeSide, clamp(across.add(1), 0, 1)), u.hazeSun, pow(clamp(across, 0, 1), float(7)));
}

/** Colour and share of the mist between the eye and a place `distance` metres away. */
export function mistTowards(eye: Node<'vec3'>, direction: Node<'vec3'>, distance: Node<'float'>): { colour: Node<'vec3'>; share: Node<'float'> } {
  // The exact amount along a straight line through air that thins with height.
  const rise = direction.y.mul(distance).div(mist.depth).toVar();
  const safe = rise.abs().lessThan(0.001).select(float(0.001), rise).clamp(-60, 60);
  const along = exp(safe.negate()).oneMinus().div(safe);
  const here = exp(max(eye.y, -10).div(mist.depth).negate());
  const amount = mist.density.mul(here).mul(along).mul(distance);
  return { colour: colourTowards(direction), share: exp(amount.negate()).oneMinus().mul(0.94) };
}

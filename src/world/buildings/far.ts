import {
  abs,
  attribute,
  float,
  floor,
  fract,
  fwidth,
  max,
  mix,
  normalWorldGeometry,
  positionWorld,
  select,
  sin,
  smoothstep,
  step,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import { FarKind, SEEDS } from './builder.ts';
import { litShare, storedTint } from './glass.ts';
import { windowLight } from './night.ts';

/** Share of a wall that its windows take up in the far pattern. */
const GLAZED = 0.24;

/**
 * Whole buildings from about 75 m on, in one draw call: plain colours, with windows that light up at
 * the same time as they do close by. The `grime` attribute holds what a face is; see `FarKind`.
 */
export function createFar(): MeshStandardNodeMaterial {
  const code = attribute<'float'>('grime', 'float');
  const isPane = step(FarKind.pane, code).mul(step(code, FarKind.pattern - 0.001));
  const isPattern = step(FarKind.pattern - 0.001, code);
  const tint = storedTint();

  // Level 2: each window is a rectangle of its own.
  const paneGroup = floor(code.sub(FarKind.pane));
  const paneLit = step(floor(fract(code).mul(SEEDS)).add(0.5).div(SEEDS), litShare(paneGroup));

  // Level 3: windows are drawn on the wall, and melt into its average colour where they get too small.
  const at = uv();
  const cell = floor(at);
  const spot = abs(fract(at).sub(0.5));
  const drawn = step(spot.x, 0.23).mul(step(spot.y, GLAZED / 0.92));
  const small = smoothstep(0.25, 0.6, max(fwidth(at.x), fwidth(at.y)));
  const covered = mix(drawn, float(GLAZED), small);
  const patternGroup = floor(code.sub(FarKind.pattern).add(0.5));
  const share = litShare(patternGroup);
  const place = vec2(cell.x.add(floor(positionWorld.x.div(9))), cell.y.add(floor(positionWorld.z.div(9))));
  const chance = fract(sin(place.x.mul(12.99).add(place.y.mul(78.23))).mul(4375.85));
  const patternLit = mix(step(chance, share), share, small).mul(covered);

  const glazed: Node<'float'> = isPane.add(isPattern.mul(covered));
  const lit = isPane.mul(paneLit).add(isPattern.mul(patternLit));
  const pane = mix(vec3(0.045, 0.05, 0.055), tint.mul(0.3), isPane.mul(0.6));
  // Slow changes in tone, as close by.
  const cloud = sin(positionWorld.x.mul(0.21).add(sin(positionWorld.z.mul(0.17)))).mul(sin(positionWorld.y.mul(0.43).add(positionWorld.z.mul(0.13)))).mul(0.06).add(1);
  const soaked = mix(1, 0.72, windowLight.wetness);

  const material = new MeshStandardNodeMaterial({ name: 'building-far' });
  material.colorNode = vec4(mix(tint.mul(cloud).mul(soaked).mul(0.92), pane, glazed), 1);
  const roof = smoothstep(0.3, 0.6, normalWorldGeometry.y);
  const dull = mix(float(0.88), mix(float(0.7), float(0.4), windowLight.wetness), roof);
  material.roughnessNode = mix(dull, float(0.18), glazed);
  material.metalnessNode = float(0);
  const warm = select(paneGroup.add(isPattern.mul(patternGroup.sub(paneGroup))).lessThan(0.5), vec3(1, 0.62, 0.32), vec3(0.9, 0.92, 0.85));
  material.emissiveNode = warm.mul(lit).mul(mix(float(0.05), float(0.42), windowLight.dark));
  return material;
}

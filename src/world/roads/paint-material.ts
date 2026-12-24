import { abs, attribute, cameraPosition, cameraViewMatrix, clamp, distance, float, max, mix, mx_noise_float, normalize, positionLocal, positionWorld, select, smoothstep, uniform, varying, vec3, vec4 } from 'three/tsl';
import { MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import { rings } from '../../engine/rain.ts';
import { PUDDLE, TRACK, TRACKS } from './paint.ts';

export const paintState = {
  /** 0 is dry, 1 soaked with standing water. */
  wetness: uniform(0),
};

/** Half the distance between a car's wheels. */
const WHEEL = 0.78;

/** Draws everything in a `Paint`. */
export function createPaintMaterial(): MeshStandardNodeMaterial {
  const tint = attribute<'vec4'>('tint', 'vec4');
  const look = attribute<'vec4'>('look', 'vec4');
  const kind = varying(look.y.mul(255));
  const isTrack = kind.greaterThan(TRACK - 0.5).and(kind.lessThan(TRACK + 0.5));
  const isPuddle = kind.greaterThan(PUDDLE - 0.5);
  const { wetness } = paintState;

  // --- Wear: chips and thin places in the paint, uneven edges in everything else --------------------
  const flat = vec3(positionWorld.x, 0, positionWorld.z);
  const coarse = mx_noise_float(flat.mul(0.9)).mul(0.5).add(0.5);
  const fine = mx_noise_float(flat.mul(13)).mul(0.5).add(0.5);
  const grain = mx_noise_float(flat.mul(71)).mul(0.5).add(0.5);
  // The grain is finer than a pixel from here on, where it would only shimmer.
  const away = distance(cameraPosition, positionWorld);
  const speckle = mix(grain, float(0.5), smoothstep(8, 22, away));
  const worn = look.x;
  const left = fine.mul(0.5).add(speckle.mul(0.3)).add(coarse.mul(0.45));
  const painted = smoothstep(worn.mul(0.62).sub(0.08), worn.mul(0.62).add(0.22), left).mul(mix(1, 0.72, worn));
  /** Metres from the nearer wheel's path. */
  const off = abs(abs(varying(look.z).sub(0.5).mul(TRACKS)).sub(WHEEL));
  const track = coarse.mul(0.7).add(0.55).mul(mix(1, 0.55, wetness)).mul(smoothstep(0.36, 0.05, off));
  const pool = smoothstep(0.45, 0.85, wetness).mul(0.86);
  const alpha = select(isPuddle, pool, select(isTrack, track, painted));

  const dry: Node<'vec3'> = tint.rgb.mul(speckle.mul(0.25).add(coarse.mul(0.2)).add(0.78));
  const material = new MeshStandardNodeMaterial({
    name: 'road-paint',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  // Far away, depth is too coarse to tell paint from the road under it, so lift it a little.
  const lift = max(distance(cameraPosition, positionLocal).mul(0.0007), 0.004);
  material.positionNode = select(look.y.mul(255).greaterThan(PUDDLE - 0.5), positionLocal, positionLocal.add(vec3(0, lift, 0)));
  const slope = rings(positionWorld).mul(select(isPuddle, float(1), float(0.12)));
  material.normalNode = normalize(cameraViewMatrix.mul(vec4(slope.x.negate(), 1, slope.y.negate(), 0)).xyz);
  material.colorNode = vec4(mix(dry, dry.mul(0.72), wetness), clamp(tint.a.mul(alpha), 0, 1));
  material.roughnessNode = select(isPuddle, float(0.04), mix(select(isTrack, float(0.86), float(0.62)), float(0.22), wetness));
  material.metalnessNode = float(0);
  return material;
}

/** Draws thin round things, such as ropes, so that they neither flicker nor vanish far away. */
import { attribute, cameraPosition, cameraProjectionMatrix, cross, max, mix, modelWorldMatrix, normalize, positionGeometry, screenSize, varying, vec3, vec4 } from 'three/tsl';
import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, Sphere, Vector3 } from 'three/webgpu';
import { hex } from '../../buildings/colour.ts';
import type { Line } from './cables.ts';

const COLOURS = { steel: hex('#5b666c'), rope: hex('#4c5356') };
/** After the river, which would hide lines drawn before it. */
export const AFTER_WATER = 6;

/**
 * Each line is a strip that turns towards the camera. It is never thinner than a pixel: a line that ought to be gets
 * see-through instead, by as much as it is too wide.
 */
export function createLineMaterial(): MeshStandardNodeMaterial {
  const from = attribute<'vec4'>('start', 'vec4');
  const to = attribute<'vec4'>('end', 'vec4');
  const place = mix(from.xyz, to.xyz, positionGeometry.y);
  // Lines hang from things that move but do not turn, so directions are the same in the world and here.
  const eye = modelWorldMatrix.mul(vec4(place, 1)).xyz.sub(cameraPosition);
  const pixel = eye.length().mul(2).div(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y));
  const width = from.w;
  const half = width.mul(0.5).add(pixel);
  const aside = normalize(cross(to.xyz.sub(from.xyz), eye).add(vec3(0, 1e-6, 0)));
  const across = varying(positionGeometry.x.mul(half));
  const [flatPixel, flatWidth] = [varying(pixel), varying(width)];

  const material = new MeshStandardNodeMaterial({ name: 'transporter-lines', transparent: true, depthWrite: false, roughness: 0.7, metalness: 0.2 });
  material.positionNode = place.add(aside.mul(positionGeometry.x).mul(half));
  // Its edges fade over a whole pixel, or it would break into dashes between them.
  const edge = flatWidth.mul(0.5).add(flatPixel).sub(across.abs()).div(flatPixel).clamp(0, 1);
  const share = flatWidth.div(max(flatWidth, flatPixel));
  material.colorNode = vec4(attribute<'vec3'>('shade', 'vec3'), edge.mul(share));
  // As if round and lit from the camera's side and above.
  material.normalNode = normalize(vec3(across.div(flatWidth.mul(0.5).add(flatPixel)).mul(0.8), 0.25, 0.75));
  return material;
}

export function createLines(lines: readonly Line[], material: MeshStandardNodeMaterial): Mesh<InstancedBufferGeometry, MeshStandardNodeMaterial> {
  const strip = new BufferGeometry();
  strip.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', strip.getAttribute('position'));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]);
  const [from, to, shade] = [new Float32Array(lines.length * 4), new Float32Array(lines.length * 4), new Float32Array(lines.length * 3)];
  const [low, high] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
  lines.forEach((line, i) => {
    from.set([...line.from, line.width], i * 4);
    to.set([...line.to, line.width], i * 4);
    shade.set(COLOURS[line.colour], i * 3);
    for (const end of [line.from, line.to]) {
      low.min(new Vector3(...end));
      high.max(new Vector3(...end));
    }
  });
  geometry.setAttribute('start', new InstancedBufferAttribute(from, 4));
  geometry.setAttribute('end', new InstancedBufferAttribute(to, 4));
  geometry.setAttribute('shade', new InstancedBufferAttribute(shade, 3));
  geometry.instanceCount = lines.length;
  const middle = low.clone().add(high).multiplyScalar(0.5);
  geometry.boundingSphere = new Sphere(middle, middle.distanceTo(high) + 1);
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = AFTER_WATER;
  return mesh;
}

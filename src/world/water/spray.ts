/** Drops thrown up by a splash. Each flies its own arc, which the graphics card works out from when it left the water. */
import { attribute, cameraProjectionMatrix, cameraViewMatrix, float, length, max, mix, positionGeometry, smoothstep, varying, vec3, vec4 } from 'three/tsl';
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial } from 'three/webgpu';
import { levelAt } from './basins.ts';
import { FOAM_COLOUR } from './marks.ts';
import { createRandom } from './maps.ts';
import { waterState } from './state.ts';

const COUNT = 420;
const LIFE = 1.7;

export class Spray {
  readonly mesh: Mesh;
  readonly #from = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  readonly #speed = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  readonly #random = createRandom(1118);
  #next = 0;
  #until = 0;
  #changed = false;

  constructor() {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.of(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0), 3));
    geometry.setAttribute('normal', new BufferAttribute(Float32Array.of(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = COUNT;
    for (const [name, data] of [['origin', this.#from], ['launch', this.#speed]] as const) {
      data.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, data);
    }
    for (let i = 0; i < COUNT; i++) this.#from.setW(i, -1000);
    this.mesh = new Mesh(geometry, sprayMaterial());
    this.mesh.name = 'water-spray';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  /**
   * Throws up water around a place. `radius` is the size of what fell in, `strength` its speed in m/s, and
   * `aheadX`, `aheadZ` a velocity that all of the drops share.
   */
  burst(x: number, z: number, radius: number, strength: number, count: number, aheadX: number, aheadZ: number, now: number): void {
    const random = this.#random;
    for (let n = 0; n < count; n++) {
      const i = this.#next;
      this.#next = (i + 1) % COUNT;
      const angle = random() * 2 * Math.PI;
      const out = strength * (0.12 + 0.3 * random());
      this.#from.setXYZW(i, x + Math.cos(angle) * radius, z + Math.sin(angle) * radius, 0.03 + 0.05 * random() + 0.012 * strength, now + random() * 0.12);
      this.#speed.setXYZW(i, Math.cos(angle) * out + aheadX, strength * (0.3 + 0.55 * random() * random()), Math.sin(angle) * out + aheadZ, random());
    }
    this.#until = Math.max(this.#until, now + LIFE);
    this.#changed = true;
  }

  update(now: number): void {
    this.mesh.visible = now < this.#until;
    if (!this.#changed) return;
    this.#changed = false;
    this.#from.needsUpdate = this.#speed.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardNodeMaterial).dispose();
  }
}

function sprayMaterial(): MeshStandardNodeMaterial {
  const from = attribute<'vec4'>('origin', 'vec4');
  const speed = attribute<'vec4'>('launch', 'vec4');
  const age = waterState.time.sub(from.w);
  const height = speed.y.mul(age).sub(age.mul(age).mul(4.9));
  const flying = age.greaterThan(0).and(age.lessThan(LIFE)).and(height.greaterThan(-0.15));
  const centre = vec3(from.x.add(speed.x.mul(age)), levelAt(from.x, from.y).add(height), from.y.add(speed.z.mul(age)));
  // Drawn out along its path, as seen by the camera, and spreading into mist.
  const seen = cameraViewMatrix.mul(vec4(speed.x, speed.y.sub(age.mul(9.8)), speed.z, 0)).xy.toVar();
  const fast = length(seen);
  const ahead = seen.div(max(fast, 0.001));
  const size = flying.select(from.z.mul(age.mul(1.6).add(1)), float(0));
  const long = size.mul(fast.mul(0.12).add(1).min(2.2));
  const corner = ahead.mul(positionGeometry.y.mul(long)).add(vec3(ahead.y, ahead.x.negate(), 0).xy.mul(positionGeometry.x.mul(size)));
  const material = new MeshStandardNodeMaterial({ name: 'water-spray', transparent: true, depthWrite: false });
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(centre, 1)).add(vec4(corner, 0, 0)));
  // For the light, which asks where in the world this is.
  material.positionNode = centre;
  const at = varying(positionGeometry.xy);
  const look = varying(age.div(LIFE).clamp(0, 1));
  material.colorNode = mix(vec3(0.24, 0.2, 0.15), vec3(...FOAM_COLOUR), 0.6);
  material.roughness = 0.6;
  material.opacityNode = smoothstep(1, 0.2, length(at)).mul(look.oneMinus()).mul(0.6);
  return material;
}

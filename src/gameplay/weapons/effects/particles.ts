/**
 * Sparks, flashes, dust, smoke and flames. Each flies its own arc, which the graphics card works out from where and
 * when it began, so the processor only writes when something new appears. Two draw calls: what glows, and what does not.
 */
import { attribute, cameraProjectionMatrix, cameraViewMatrix, exp, float, length, max, mx_noise_float, positionGeometry, select, smoothstep, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { AdditiveBlending, BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, type Node, type NodeMaterial, type Object3D } from 'three/webgpu';
import type { Vec3 } from '../../../engine/contracts.ts';

/** How a glowing particle is drawn. */
export const Shape = { spot: 0, flash: 1, flame: 2 } as const;

export interface Grain {
  readonly at: Readonly<Vec3>;
  /** Metres a second. */
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly seconds: number;
  /** Half its width in metres, at first and at the end. */
  readonly size: number;
  readonly grown: number;
  readonly red: number;
  readonly green: number;
  readonly blue: number;
  readonly alpha: number;
  /** Metres a second squared, downwards. */
  readonly gravity: number;
  /** How much the air slows it. */
  readonly drag: number;
  /** Drawn out along its path by as far as it goes in this many seconds. */
  readonly stretch: number;
  readonly shape: number;
}

/** Fill it in and give it to `add`. It is copied. */
export const grain: { -readonly [K in keyof Grain]: Grain[K] } = {
  at: { x: 0, y: 0, z: 0 }, vx: 0, vy: 0, vz: 0, seconds: 1, size: 0.1, grown: 0.1, red: 1, green: 1, blue: 1, alpha: 1, gravity: 0, drag: 0, stretch: 0, shape: 0,
};

export class Particles {
  readonly mesh: Mesh;
  readonly #count: number;
  readonly #time = uniform(0);
  readonly #data: Readonly<Record<'origin' | 'launch' | 'tint' | 'form' | 'air', InstancedBufferAttribute>>;
  #next = 0;
  #now = 0;
  #until = 0;
  /** Which of them have changed since the last upload. */
  #first = Infinity;
  #last = -1;

  constructor(name: string, count: number, glows: boolean) {
    this.#count = count;
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.of(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0), 3));
    geometry.setAttribute('normal', new BufferAttribute(Float32Array.of(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = count;
    const make = (key: string, size: number): InstancedBufferAttribute => {
      const data = new InstancedBufferAttribute(new Float32Array(count * size), size);
      data.setUsage(DynamicDrawUsage);
      geometry.setAttribute(key, data);
      return data;
    };
    this.#data = { origin: make('origin', 4), launch: make('launch', 4), tint: make('tint', 4), form: make('form', 4), air: make('air', 2) };
    for (let i = 0; i < count; i++) this.#data.origin.setW(i, -1000);
    this.mesh = new Mesh(geometry, look(name, this.#time, glows));
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = glows ? 7 : 6;
    // Rain falls through it.
    this.mesh.userData.leaky = true;
  }

  add({ at, vx, vy, vz, seconds, size, grown, red, green, blue, alpha, gravity, drag, stretch, shape }: Readonly<Grain>): void {
    const i = this.#next;
    this.#next = (i + 1) % this.#count;
    const { origin, launch, tint, form, air } = this.#data;
    origin.setXYZW(i, at.x, at.y, at.z, this.#now);
    launch.setXYZW(i, vx, vy, vz, seconds);
    tint.setXYZW(i, red, green, blue, alpha);
    form.setXYZW(i, size, grown, stretch, shape + ((i * 0.618) % 1) * 0.99);
    air.setXY(i, gravity, drag);
    this.#first = Math.min(this.#first, i);
    this.#last = Math.max(this.#last, i);
    this.#until = Math.max(this.#until, this.#now + seconds);
  }

  /** Once a frame. */
  update(dt: number): void {
    // What was added since the last frame begins in this one.
    this.mesh.visible = this.#now < this.#until;
    this.#time.value = this.#now;
    this.#now += dt;
    if (this.#last < 0) return;
    for (const data of Object.values(this.#data)) {
      data.clearUpdateRanges();
      data.addUpdateRange(this.#first * data.itemSize, (this.#last - this.#first + 1) * data.itemSize);
      data.needsUpdate = true;
    }
    this.#first = Infinity;
    this.#last = -1;
  }

  addTo(parent: Object3D): void {
    parent.add(this.mesh);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as NodeMaterial).dispose();
  }
}

function look(name: string, time: Node<'float'>, glows: boolean): NodeMaterial {
  const origin = attribute<'vec4'>('origin', 'vec4');
  const launch = attribute<'vec4'>('launch', 'vec4');
  const tint = attribute<'vec4'>('tint', 'vec4');
  const form = attribute<'vec4'>('form', 'vec4');
  const air = attribute<'vec2'>('air', 'vec2');
  const age = max(time.sub(origin.w), 0);
  const share = age.div(launch.w);
  const alive = share.lessThan(1);
  // Slowed by the air, the way that is left gets shorter and shorter.
  const slow = max(air.y, 0.001);
  const gone = float(1).sub(exp(age.mul(slow).negate())).div(slow);
  const fall = air.x.mul(age).mul(age).mul(0.5);
  const centre = origin.xyz.add(launch.xyz.mul(gone)).sub(vec3(0, fall, 0));
  const speed = launch.xyz.mul(exp(age.mul(slow).negate())).sub(vec3(0, air.x.mul(age), 0));
  const seen = cameraViewMatrix.mul(vec4(speed, 0)).xyz;
  const across = length(seen.xy);
  const drawn = form.z.greaterThan(0);
  const twist = form.w.fract().mul(6.283);
  const ahead = select(drawn, seen.xy.div(max(across, 0.001)), vec2(twist.sin(), twist.cos()));
  const size = select(alive, form.x.add(form.y.sub(form.x).mul(share.sqrt())), float(0));
  const long = size.add(across.mul(form.z).mul(0.5).mul(select(alive, float(1), float(0))));
  const corner = ahead.mul(positionGeometry.y.mul(long)).add(vec2(ahead.y, ahead.x.negate()).mul(positionGeometry.x.mul(size)));

  const material = glows
    ? new MeshBasicNodeMaterial({ name, transparent: true, depthWrite: false, blending: AdditiveBlending })
    : new MeshStandardNodeMaterial({ name, transparent: true, depthWrite: false, roughness: 1 });
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(centre, 1)).add(vec4(corner, 0, 0)));
  material.positionNode = centre;

  const at = varying(positionGeometry.xy);
  const life = varying(share);
  const paint = varying(tint);
  const kind = varying(form.w);
  const away = length(at);
  const soft = smoothstep(1, 0.1, away);
  // Ragged edges, which change as it grows.
  const ragged = mx_noise_float(vec3(at.mul(1.7).add(kind.mul(37)), life.mul(2.2))).mul(0.5).add(0.5);
  if (glows) {
    const angle = at.y.atan(at.x);
    const star = smoothstep(1, 0, away.div(angle.mul(1.5).add(kind.fract().mul(9)).cos().mul(angle.mul(3).add(kind.fract().mul(23)).cos()).abs().mul(0.75).add(0.24)));
    const licking = smoothstep(0.25, 0.75, soft.mul(ragged.mul(1.3).add(0.25)));
    const shape = select(kind.lessThan(1), soft, select(kind.lessThan(2), star.add(soft.pow(3)), licking));
    const hot = soft.mul(0.8).add(0.35);
    material.colorNode = paint.rgb.mul(vec3(1, hot, hot.mul(hot))).mul(shape).mul(life.oneMinus().sqrt()).mul(paint.a);
    material.opacityNode = float(1);
  } else {
    material.colorNode = paint.rgb;
    material.opacityNode = soft.mul(smoothstep(0.1, 0.9, soft.mul(ragged.add(0.35)))).mul(life.oneMinus().pow(1.5)).mul(smoothstep(0, 0.04, life)).mul(paint.a);
  }
  return material;
}

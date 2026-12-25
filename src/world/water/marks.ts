/**
 * Rings, froth and wakes on the surface: flat patches of foam that spread, fade and drift with the stream. The
 * graphics card moves them, so an old one costs nothing but its place in the list.
 */
import {
  attribute, cameraPosition, float, Fn, length, max, mix, positionGeometry, smoothstep, texture, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import { levelAt } from './basins.ts';
import { discardInsideHulls } from './hulls.ts';
import type { WaterMaps } from './material.ts';
import { waterState } from './state.ts';

/** Drawn after the water, which it lies on. */
const RENDER_ORDER = -4;
export const FOAM_COLOUR = [0.7, 0.65, 0.55] as const;

/** Square of 2 by 2 around the origin, facing up. */
function square(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.of(-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.of(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/** Just above the water. Further away the depth buffer is coarser, so it needs more. */
const lifted = (x: Node<'float'>, z: Node<'float'>): Node<'vec3'> => {
  const away = vec2(x, z).sub(cameraPosition.xz).length();
  return vec3(x, levelAt(x, z).add(0.012).add(away.mul(0.0012)), z);
};

function foamMaterial(name: string): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({ name, transparent: true, depthWrite: false });
  material.roughness = 0.9;
  material.metalness = 0;
  return material;
}

export const MarkKind = { froth: 0, ring: 1 } as const;

export interface Mark {
  x: number;
  z: number;
  /** Radius at first, and how much it grows, in m and m/s. */
  size: number;
  growth: number;
  /** Seconds until it has gone. */
  life: number;
  /** 0 to 1. */
  strength: number;
  kind: number;
  /** Metres per second. */
  driftX: number;
  driftZ: number;
}

const COUNT = 160;

export class Marks {
  readonly mesh: Mesh;
  readonly #place = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  readonly #shape = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  readonly #drift = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  #next = 0;
  #until = 0;
  #changed = false;

  constructor(maps: WaterMaps) {
    const geometry = square();
    geometry.instanceCount = COUNT;
    for (const [name, data] of [['place', this.#place], ['shape', this.#shape], ['drift', this.#drift]] as const) {
      data.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, data);
    }
    // Before the first one is made.
    for (let i = 0; i < COUNT; i++) this.#place.setXYZW(i, 0, 0, -1000, 1);
    this.mesh = new Mesh(geometry, markMaterial(maps));
    this.mesh.name = 'water-marks';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = RENDER_ORDER;
  }

  /** Copies the mark. The oldest makes way when the list is full. */
  add(mark: Readonly<Mark>, now: number): void {
    const i = this.#next;
    this.#next = (i + 1) % COUNT;
    this.#place.setXYZW(i, mark.x, mark.z, now, mark.life);
    this.#shape.setXYZW(i, mark.size, mark.growth, mark.strength, mark.kind);
    // The last number turns and shifts the pattern, so that no two look alike.
    this.#drift.setXYZW(i, mark.driftX, mark.driftZ, (i * 0.618034) % 1, 0);
    this.#until = Math.max(this.#until, now + mark.life);
    this.#changed = true;
  }

  update(now: number): void {
    this.mesh.visible = now < this.#until;
    if (!this.#changed) return;
    this.#changed = false;
    this.#place.needsUpdate = this.#shape.needsUpdate = this.#drift.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardNodeMaterial).dispose();
  }
}

function markMaterial(maps: WaterMaps): MeshStandardNodeMaterial {
  const place = attribute<'vec4'>('place', 'vec4');
  const shape = attribute<'vec4'>('shape', 'vec4');
  const drift = attribute<'vec4'>('drift', 'vec4');
  const age = waterState.time.sub(place.z);
  const alive = age.greaterThanEqual(0).and(age.lessThan(place.w));
  const radius = alive.select(shape.x.add(shape.y.mul(age)), float(0));
  const material = foamMaterial('water-marks');
  material.positionNode = lifted(
    place.x.add(drift.x.mul(age)).add(positionGeometry.x.mul(radius)),
    place.y.add(drift.y.mul(age)).add(positionGeometry.z.mul(radius)),
  );
  const at = varying(positionGeometry.xz);
  const size = varying(radius);
  const look = varying(vec4(age.div(place.w).clamp(0, 1), shape.z, shape.w, drift.z));
  material.colorNode = vec3(...FOAM_COLOUR);
  material.opacityNode = Fn(() => {
    discardInsideHulls();
    const old = look.x;
    const away = length(at).toVar();
    const metres = at.mul(size).add(vec2(look.w.mul(37), look.w.mul(91)));
    const froth = texture(maps.ripples, metres.div(2.3)).b.mul(0.6).add(texture(maps.ripples, metres.yx.div(0.9)).b.mul(0.4));
    // Bubbles burst: the holes between them grow until only scraps are left.
    const patch = smoothstep(1, 0.35, away).mul(smoothstep(old.mul(0.5).add(0.25), old.mul(0.5).add(0.75), froth.add(away.oneMinus().mul(0.2))));
    const width = float(0.3).div(size.max(0.4)).add(0.03);
    const ring = smoothstep(width, 0, away.sub(0.85).abs()).mul(smoothstep(0.3, 0.9, froth)).mul(0.55);
    return mix(patch.mul(0.75), ring, look.z).mul(look.y).mul(old.oneMinus().mul(1.6).min(1)).mul(smoothstep(0, 0.04, old));
  })();
  return material;
}

/** Something that stands in the river, such as a bridge pier. */
export interface Pier {
  x: number;
  z: number;
  /** Metres across the stream and along it, at the waterline. */
  width: number;
  length: number;
}

const PIERS = 48;

/** Foam around piers: heaped up on the side the water comes from, and two threads trailing off behind. */
export class PierFoam {
  readonly mesh: Mesh;
  readonly #piers = new Set<Readonly<Pier>>();
  readonly #place = new InstancedBufferAttribute(new Float32Array(PIERS * 4), 4);
  readonly #course = new InstancedBufferAttribute(new Float32Array(PIERS * 4), 4);
  readonly #geometry = square();
  readonly #directionAt: (x: number, z: number, out: { x: number; z: number }) => void;

  /** `directionAt` gives the unit vector towards the sea. */
  constructor(maps: WaterMaps, directionAt: (x: number, z: number, out: { x: number; z: number }) => void) {
    this.#directionAt = directionAt;
    this.#geometry.setAttribute('place', this.#place);
    this.#geometry.setAttribute('course', this.#course);
    this.#geometry.instanceCount = 0;
    this.mesh = new Mesh(this.#geometry, pierMaterial(maps));
    this.mesh.name = 'pier-foam';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = RENDER_ORDER;
    this.mesh.visible = false;
  }

  /** Returns a function that takes it away. */
  add(pier: Readonly<Pier>): () => void {
    if (this.#piers.size >= PIERS) throw new Error(`The river has room for ${String(PIERS)} piers`);
    this.#piers.add(pier);
    this.#write();
    return () => {
      if (this.#piers.delete(pier)) this.#write();
    };
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.#geometry.dispose();
    (this.mesh.material as MeshStandardNodeMaterial).dispose();
  }

  #write(): void {
    const out = { x: 0, z: 1 };
    let i = 0;
    for (const { x, z, width, length } of this.#piers) {
      this.#directionAt(x, z, out);
      this.#place.setXYZW(i, x, z, width / 2, length / 2);
      this.#course.setXYZW(i, out.x, out.z, (i * 0.618034) % 1, 0);
      i++;
    }
    this.#place.needsUpdate = this.#course.needsUpdate = true;
    this.#geometry.instanceCount = i;
    this.mesh.visible = i > 0;
  }
}

/** Metres of foam in front of a pier and behind it. */
const AHEAD = 3;
const BEHIND = 26;

function pierMaterial(maps: WaterMaps): MeshStandardNodeMaterial {
  const place = attribute<'vec4'>('place', 'vec4');
  const course = attribute<'vec4'>('course', 'vec4');
  const { stream, time } = waterState;
  // The tide turns, and the trail with it.
  const heading = stream.lessThan(0).select(float(-1), float(1));
  const [halfWidth, halfLength] = [place.z, place.w];
  const wide = halfWidth.add(5);
  const back = halfLength.add(BEHIND);
  const front = halfLength.add(AHEAD);
  const down = positionGeometry.z.mul(0.5).add(0.5).mul(back.add(front)).sub(front);
  const side = positionGeometry.x.mul(wide);
  const forward = course.xy.mul(heading);
  const material = foamMaterial('pier-foam');
  // Turned the same way round for both directions, or its back would face up.
  material.positionNode = lifted(
    place.x.add(forward.x.mul(down)).add(forward.y.mul(side)),
    place.y.add(forward.y.mul(down)).sub(forward.x.mul(side)),
  );
  const at = varying(vec4(side, down, halfWidth, halfLength));
  const shift = varying(course.z.mul(57));
  const speed = stream.abs();
  material.colorNode = vec3(...FOAM_COLOUR);
  material.opacityNode = Fn(() => {
    discardInsideHulls();
    const across = at.x.abs().toVar();
    const along = at.y.toVar();
    // Distance to a block with rounded ends.
    const straight = max(at.w.sub(at.z), 0);
    const gap = length(vec2(across, max(along.abs().sub(straight), 0))).sub(at.z).toVar();
    const moving = vec2(at.x.add(shift), along.sub(time.mul(speed).mul(0.8)));
    const froth = texture(maps.ripples, moving.div(3.1)).b.mul(0.55).add(texture(maps.ripples, moving.yx.div(1.3)).b.mul(0.45)).toVar();
    const wobble = texture(maps.ripples, vec2(along.div(19).sub(time.mul(0.03)), shift)).a.sub(0.5);
    const heap = smoothstep(2.4, 0.2, gap).mul(smoothstep(at.w.mul(0.3), at.w.negate(), along).mul(0.6).add(0.4));
    const past = along.sub(at.w.mul(0.2)).max(0);
    const trail = past.div(BEHIND).toVar();
    const line = at.z.add(0.25).add(past.mul(0.11)).add(wobble.mul(trail).mul(3));
    const threads = smoothstep(trail.mul(2.6).add(1.1), 0, across.sub(line).abs()).mul(smoothstep(0, 0.02, trail)).mul(trail.oneMinus().max(0));
    // Slack, churned water between the threads.
    const churn = smoothstep(line, line.mul(0.4), across).mul(smoothstep(0, 0.04, along.sub(at.w).div(BEHIND))).mul(trail.mul(1.9).oneMinus().max(0)).mul(0.55);
    const amount = max(max(heap, threads), churn).mul(smoothstep(0.03, 0.35, speed)).toVar();
    return amount.mul(smoothstep(amount.mul(-0.6).add(0.55), amount.mul(-0.6).add(1.25), froth)).mul(0.85).mul(smoothstep(-0.3, 0, gap));
  })();
  return material;
}

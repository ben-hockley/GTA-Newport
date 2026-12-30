/** The railway's own material for everything painted, from rails to seats. One mesh can hold any mix of it. */
import { attribute, cameraPosition, exp, float, fract, fwidth, mix, mx_noise_float, normalWorld, positionGeometry, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, type Material, MeshStandardNodeMaterial, type Node, SRGBColorSpace } from 'three/webgpu';
import { type MaterialName, materials } from '../../engine/materials.ts';
import type { Builder, Layer } from './builder.ts';
import { NORTH, SOUTH } from './portals.ts';
import { drawSigns } from './signs.ts';
import { SLEEPERS } from './sizes.ts';




export function geometryOf({ position, normal, uv: metres, index, tint, look }: Layer): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(metres), 2));
  if (tint.length > 0) {
    geometry.setAttribute('tint', new BufferAttribute(Uint8Array.from(tint), 4, true));
    geometry.setAttribute('look', new BufferAttribute(Uint8Array.from(look), 4, true));
  }
  const few = position.length / 3 < 65536;
  geometry.setIndex(new BufferAttribute(few ? Uint16Array.from(index) : Uint32Array.from(index), 1));
  return geometry;
}

/** Corners and triangles for physics. */
export function solidOf(builder: Builder): { points: Float32Array; index: Uint32Array } {
  const [points, index]: [number[], number[]] = [[], []];
  for (const layer of builder.layers.values()) {
    const first = points.length / 3;
    for (const value of layer.position) points.push(value);
    for (const corner of layer.index) index.push(corner + first);
  }
  return { points: Float32Array.from(points), index: Uint32Array.from(index) };
}

/** How much of the sky's light reaches a place: little of it gets far into the tunnel, and three.js knows nothing of roofs. */
function daylight(): Node<'float'> {
  const length = Math.hypot(NORTH.x - SOUTH.x, NORTH.z - SOUTH.z);
  const [tx, tz] = [(NORTH.x - SOUTH.x) / length, (NORTH.z - SOUTH.z) / length];
  const from = positionWorld.xz.sub(vec2(SOUTH.x, SOUTH.z));
  const along = from.dot(vec2(tx, tz));
  // The walls stand 17 m from both ends of the hole in the ground.
  const deep = along.min(float(length).sub(along)).sub(17);
  const inside = deep.greaterThan(-1).and(from.dot(vec2(-tz, tx)).abs().lessThan(8.4)).and(positionWorld.y.lessThan(33));
  return inside.select(exp(deep.max(0).div(-11)).mul(0.88).add(0.12), float(1));
}

/** The materials of the railway. */
export class RailLooks {
  /** 0 by day, 1 at night. */
  readonly dark = uniform(0);
  readonly #signs = signs();
  /** Things that never move. */
  readonly kit = this.#painted(false);
  /** Trains. Each copy has its own lamps in `state`: white, red, and those of its doors. */
  readonly train = this.#painted(true);
  readonly glass = this.#pane();
  #bed: Promise<Material> | undefined;

  /** The ballast. Its `uv` is metres along a track and to the right of it, or 9 to the right where there is none. */
  bed(): Promise<Material> {
    this.#bed ??= materials.get('gravel', { mapping: 'world' }).then((stones) => {
      const bed = new MeshStandardNodeMaterial().copy(stones);
      bed.name = 'rail-bed';
      const stone = (bed.colorNode ?? vec3(0.2)) as Node<'vec3'>;
      const [along, aside] = [uv().x, uv().y.abs()];
      // Seen from far away the sleepers melt into one tone.
      const blur = fwidth(along).max(0.01);
      const place = fract(along.div(SLEEPERS)).sub(0.5).abs().mul(SLEEPERS);
      const sharp = smoothstep(blur.add(0.13), float(0.13).sub(blur.mul(0.5)), place);
      const share = mix(sharp, 0.4, smoothstep(0.2, 0.55, blur)).mul(smoothstep(1.3, 1.2, aside));
      const spots = mx_noise_float(positionWorld.xz.mul(0.7)).mul(0.5).add(0.5);
      // Brown dust from the brakes and wheels, most of all beside the rails.
      const rust = smoothstep(0.75, 0.05, aside.sub(0.7175).abs()).mul(0.5).add(smoothstep(1.6, 0.4, aside).mul(0.35));
      const brown = mix(stone.mul(vec3(0.92, 0.86, 0.8)), vec3(0.115, 0.082, 0.058), rust.mul(spots.mul(0.6).add(0.45)));
      bed.colorNode = mix(brown, mix(vec3(0.24, 0.225, 0.2), vec3(0.15, 0.125, 0.1), spots), share);
      bed.aoNode = daylight();
      this.#own.push(bed);
      return bed;
    });
    return this.#bed;
  }

  /** A copy of a material of the library that gets dark in the tunnel. */
  async lining(name: MaterialName): Promise<Material> {
    const copy = new MeshStandardNodeMaterial().copy(await materials.get(name));
    copy.name = `rail-${name}`;
    copy.aoNode = daylight();
    this.#own.push(copy);
    return copy;
  }

  readonly #own: Material[] = [];

  #painted(moves: boolean): MeshStandardNodeMaterial {
    const material = new MeshStandardNodeMaterial({ name: moves ? 'train' : 'rail-kit' });
    const tint = attribute<'vec4'>('tint', 'vec4');
    const look = attribute<'vec4'>('look', 'vec4');
    const paint = tint.rgb.mul(tint.rgb).mul(texture(this.#signs, uv()).rgb);
    const place = moves ? positionGeometry : positionWorld;
    const noise = mx_noise_float(place.mul(vec3(1.7, 0.9, 0.45))).mul(0.5).add(0.5);
    // Dirt gathers low down on trains, and on whatever faces up.
    const low = moves ? smoothstep(2.4, 0.4, place.y).mul(0.6).add(0.25) : smoothstep(-0.2, 0.9, normalWorld.y).mul(0.3).add(0.45);
    const dirt = look.w.mul(noise.mul(0.9).add(0.2)).mul(low).clamp(0, 0.85);
    material.colorNode = mix(paint, vec3(0.075, 0.062, 0.048), dirt);
    material.roughnessNode = mix(tint.w, 0.9, dirt);
    material.metalnessNode = look.x.mul(dirt.oneMinus());
    const which = look.z.mul(8).round();
    const state = moves ? attribute<'vec3'>('state', 'vec3') : vec3(0);
    const is = (kind: number): Node<'float'> => which.equal(kind).select(float(1), float(0));
    const lit = is(0).add(is(1).mul(this.dark)).add(is(2).mul(state.x)).add(is(3).mul(state.y)).add(is(4).mul(state.z));
    material.aoNode = daylight();
    material.emissiveNode = paint.mul(look.y.mul(4)).mul(lit);
    return material;
  }

  #pane(): MeshStandardNodeMaterial {
    const material = new MeshStandardNodeMaterial({ name: 'train-glass', transparent: true, depthWrite: false, side: DoubleSide, roughness: 0.08, metalness: 0 });
    // It mirrors more the flatter one looks at it.
    const facing = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs();
    material.colorNode = vec3(0.02, 0.027, 0.03);
    material.opacityNode = mix(0.75, 0.42, facing);
    return material;
  }

  dispose(): void {
    for (const material of [this.kit, this.train, this.glass, ...this.#own]) material.dispose();
    this.#signs.dispose();
  }
}

/** Letters and signs. Its first corner is white, for everything that has none. */
function signs(): CanvasTexture {
  const canvas = document.createElement('canvas');
  drawSigns(canvas);
  const picture = new CanvasTexture(canvas);
  picture.colorSpace = SRGBColorSpace;
  picture.anisotropy = 8;
  return picture;
}


let shared: RailLooks | undefined;

/** The railway's materials, made once for its track and its trains. */
export function looks(): RailLooks {
  shared ??= new RailLooks();
  return shared;
}

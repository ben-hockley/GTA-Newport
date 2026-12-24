/**
 * Falling rain and its splashes: two draw calls whose vertices are all worked out on the graphics card. Nothing is
 * kept from frame to frame. A drop is a number, and its place follows from that and the time.
 */
import { cameraProjectionMatrix, cameraViewMatrix, cos, exp, float, floor, fract, If, instanceIndex, Loop, max, min, mix, mod, normalize, positionGeometry, pow, select, sin, smoothstep, uniform, uniformArray, varying, vec2, vec3, vec4, Fn } from 'three/tsl';
import { BufferAttribute, CustomBlending, InstancedBufferGeometry, Mesh, type Node, NodeMaterial, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, Vector2, Vector3, Vector4 } from 'three/webgpu';
import type { Lamp } from '../../engine/lamps.ts';
import { rainState, roofAt } from '../../engine/rain.ts';
import { LampChoice } from '../lighting/lamp-choice.ts';
import type { AirInput } from '../pipeline/air.ts';
import { colourTowards } from '../pipeline/height-fog.ts';
import { skyUniforms } from '../sky/shader.ts';

/* eslint-disable @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code */

type Float = Node<'float'>;
type V2 = Node<'vec2'>;
type V3 = Node<'vec3'>;

/** Lamps that light up the rain. */
const LAMPS = 10;
const STREAKS = 20_000;
const SPLASHES = 5_000;
/** Boxes of rain around the camera, small ones for the drops close by. Width and height in metres. */
const BOXES = [[12, 9], [36, 18], [84, 27]] as const;
/** Every box fits into this a whole number of times, so the drops' path can start again without a jump. */
const REPEAT = new Vector3(252, 54, 252);
/** Metres per second. */
const SPEEDS = [7.6, 8.6, 9.4, 10.4] as const;
/** Seconds that a drop is seen for, as by a film camera. */
const SHUTTER = 1 / 42;
/** Side of the square around the camera in which splashes are drawn, in metres. */
const SPLASHED = 30;
/** Seconds that a splash lasts. */
const SPLASH = 0.32;
/** Faster than this between two frames is a cut and not a movement, in metres per second. */
const CUT = 90;

const hash = (n: Float): V3 => {
  const p = fract(vec3(n).mul(vec3(0.1031, 0.103, 0.0973)));
  const q = p.add(p.dot(p.yzx.add(33.33)));
  return fract(q.xxy.add(q.yzz).mul(q.zyx));
};

/** A rectangle from -1 to 1 for each instance. */
function quads(count: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = count;
  return geometry;
}

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export class Drops {
  readonly #choice = new LampChoice(LAMPS);
  /** Position and range. */
  readonly #lampPlaces = Array.from({ length: LAMPS }, () => new Vector4());
  /** Colour times brightness, and the cosine of half the beam. */
  readonly #lampLights = Array.from({ length: LAMPS }, () => new Vector4());
  /** Direction and how soft the edge of the beam is. */
  readonly #lampBeams = Array.from({ length: LAMPS }, () => new Vector4(0, -1, 0, 1));
  readonly #lampCount = uniform(0, 'int');
  /** How far each group of drops has fallen and drifted. */
  readonly #fallen = SPEEDS.map(() => new Vector3());
  readonly #wind = uniform(new Vector2());
  /** 0 by day to 1 at night, when windows and signs light the rain as well. */
  readonly #dark = uniform(0);
  readonly #eye = uniform(new Vector3());
  /** Middle of the boxes: ahead of the eye, because nobody sees what falls behind it. */
  readonly #ahead = uniform(new Vector3());
  /** How fast the camera moves, in metres per second. */
  readonly #travel = uniform(new Vector3());
  /** Half the picture's height divided by the height that is seen one metre away. */
  readonly #lens = uniform(1);
  readonly #lastEye = new Vector3(Infinity);
  readonly #forward = new Vector3();
  readonly #focus = new Vector3();
  /** Counts the choices of lamps, which need not be made in every frame. */
  #frame = 0;
  readonly #meshes: { streaks: Mesh<InstancedBufferGeometry>; splashes: Mesh<InstancedBufferGeometry> }[] = [];

  /** Middle of the place where rain is drawn. */
  get focus(): Readonly<Vector3> {
    return this.#focus;
  }

  create(input: AirInput): Mesh[] {
    const size = uniform(input.size);
    const lampPlaces = uniformArray<'vec4'>(this.#lampPlaces, 'vec4');
    const lampLights = uniformArray<'vec4'>(this.#lampLights, 'vec4');
    const lampBeams = uniformArray<'vec4'>(this.#lampBeams, 'vec4');

    /** Light that a drop sends to the eye. Water in the air throws most of it onwards, away from the lamp. */
    const lit = (place: V3, view: V3): V3 =>
      Fn(() => {
        const sum = vec3(0).toVar();
        Loop({ start: 0, end: this.#lampCount, type: 'int' }, ({ i }) => {
          const lamp = lampPlaces.element(i).toVar();
          const to = lamp.xyz.sub(place).toVar();
          const away = to.length().max(0.35).toVar();
          If(away.lessThan(lamp.w), () => {
            const light = lampLights.element(i).toVar();
            const beam = lampBeams.element(i).toVar();
            const toLamp = to.div(away).toVar();
            const cone = smoothstep(light.w, mix(light.w, float(1), beam.w), toLamp.dot(beam.xyz).negate());
            const onwards = view.dot(toLamp).mul(0.5).add(0.5);
            const fade = float(1).sub(pow(away.div(lamp.w), 4)).clamp(0, 1);
            sum.addAssign(light.xyz.mul(cone).mul(fade.mul(fade)).div(away.mul(away)).mul(pow(onwards, 5).mul(0.85).add(0.09)));
          });
        });
        return sum;
      })();

    const streaks = new Mesh(quads(STREAKS), this.#streakMaterial(input, size, lit));
    const splashes = new Mesh(quads(SPLASHES), this.#splashMaterial(input, size, lit));
    for (const mesh of [streaks, splashes]) mesh.frustumCulled = false;
    this.#meshes.push({ streaks, splashes });
    return [streaks, splashes];
  }

  #material(name: string): NodeMaterial {
    const material = new NodeMaterial();
    material.name = name;
    material.transparent = true;
    material.depthTest = material.depthWrite = false;
    material.fog = false;
    material.blending = CustomBlending;
    material.blendSrc = material.blendSrcAlpha = OneFactor;
    material.blendDst = material.blendDstAlpha = OneMinusSrcAlphaFactor;
    return material;
  }

  #streakMaterial(input: AirInput, size: V2, lit: (place: V3, view: V3) => V3): NodeMaterial {
    const boxes = uniformArray<'vec3'>(BOXES.map(([width, height]) => new Vector3(width, height, width)), 'vec3');
    const fallen = uniformArray<'vec3'>(this.#fallen, 'vec3');
    const speeds = uniformArray<'float'>([...SPEEDS], 'float');
    const light = varying(vec3(0), 'vLight');
    const strength = varying(float(0), 'vStrength');
    const away = varying(float(0), 'vAway');

    const material = this.#material('Rain');
    material.vertexNode = Fn(() => {
      const id = float(instanceIndex).toVar();
      const random = hash(id.mul(0.717).add(1.3)).toVar();
      const more = hash(id.mul(1.173).add(77.7)).toVar();
      const share = fract(id.mul(0.61803));
      const kind = share.lessThan(0.2).select(float(0), share.lessThan(0.55).select(float(1), float(2))).toVar();
      const box = boxes.element(kind.toInt()).toVar();
      const group = mod(id, SPEEDS.length).toInt().toVar();

      const middle = this.#eye.add(this.#ahead.mul(vec3(box.x.mul(0.36), 0, box.z.mul(0.36)))).add(vec3(0, box.y.mul(0.12), 0)).toVar();
      const lowest = middle.sub(box.mul(0.5)).toVar();
      const bottom = lowest.add(mod(random.mul(box).add(fallen.element(group)).sub(lowest), box)).toVar();

      // What the camera sees is the drop's movement past it.
      const speed = speeds.element(group);
      const past = vec3(this.#wind.x, speed.negate(), this.#wind.y).sub(this.#travel).toVar();
      // Far off, several drops in a line look like one.
      const long = kind.mul(kind).mul(0.5).add(1.25).mul(more.x.mul(0.7).add(0.65));
      const top = bottom.sub(past.mul(SHUTTER).mul(long)).toVar();

      const a = cameraViewMatrix.mul(vec4(bottom, 1)).toVar();
      const b = cameraViewMatrix.mul(vec4(top, 1)).toVar();
      const near = min(a.z.negate(), b.z.negate()).toVar();
      const clipA = cameraProjectionMatrix.mul(a).toVar();
      const clipB = cameraProjectionMatrix.mul(b).toVar();
      const half = size.mul(0.5);
      const step = clipB.xy.div(clipB.w.max(0.05)).sub(clipA.xy.div(clipA.w.max(0.05))).mul(half);
      const along = normalize(step.add(vec2(0, 1e-3))).toVar();
      const across = vec2(along.y, along.x.negate());
      // Metres to pixels at this distance. A thin drop is drawn a pixel wide and fainter instead.
      const scale = this.#lens.mul(half.y).div(near.max(0.05));
      const wide = more.y.mul(0.0006).add(0.0007).mul(kind.mul(0.8).add(1)).mul(scale).toVar();
      const drawn = wide.clamp(0.55, 5).toVar();
      const atTop = positionGeometry.y.mul(0.5).add(0.5);
      const clip = mix(clipA, clipB, atTop).toVar();
      clip.xy.addAssign(across.mul(positionGeometry.x).mul(drawn).div(half).mul(clip.w));

      const middleOf = bottom.add(top).mul(0.5).toVar();
      const view = normalize(middleOf.sub(this.#eye)).toVar();
      // Under a roof there is none, nor within arm's length of the lens. The edges of each box fade.
      const open = smoothstep(0, 0.25, bottom.y.sub(roofAt(bottom.xz)));
      const gap = middleOf.sub(middle).abs().div(box).mul(2);
      const edge = smoothstep(1, 0.75, max(gap.x, max(gap.y, gap.z)));
      const close = smoothstep(0.5, 1.4, near);
      strength.assign(open.mul(edge).mul(close).mul(pow(wide.div(drawn).min(1), 0.7)).mul(more.z.mul(more.z).mul(0.75).add(0.25)));
      // Each drop is a tiny lens that shows mostly the sky above.
      light.assign(vec3(0));
      If(strength.greaterThan(0.002), () => {
        light.assign(colourTowards(view).mul(1.15).add(skyUniforms.layerColour.mul(0.12)).mul(mix(float(0.4), float(2), this.#dark)).add(lit(middleOf, view).mul(0.95)));
      });
      away.assign(mix(a.z, b.z, atTop).negate());
      return strength.greaterThan(0.002).and(near.greaterThan(0.12)).select(clip, vec4(2, 2, 2, 1));
    })();
    const along = varying(positionGeometry.xy, 'vAcross');
    const shape = float(1).sub(along.x.mul(along.x)).mul(smoothstep(1, 0.3, along.y)).mul(smoothstep(-1, -0.8, along.y));
    const seen = shape.mul(strength).mul(input.clear(away, 0.25)).toVar();
    material.fragmentNode = vec4(light.mul(seen), seen.mul(0.3));
    return material;
  }

  #splashMaterial(input: AirInput, size: V2, lit: (place: V3, view: V3) => V3): NodeMaterial {
    const light = varying(vec3(0), 'vLight');
    const strength = varying(float(0), 'vStrength');
    const away = varying(float(0), 'vAway');
    const life = varying(float(0), 'vLife');
    const upright = varying(float(0), 'vUpright');
    const luck = varying(float(0), 'vLuck');

    const material = this.#material('Splashes');
    material.vertexNode = Fn(() => {
      const id = float(instanceIndex).toVar();
      const own = hash(id.mul(0.917).add(9.1)).toVar();
      const beat = rainState.time.div(SPLASH).add(own.x.mul(7)).toVar();
      const age = fract(beat).toVar();
      const random = hash(id.mul(0.371).add(mod(floor(beat), 997).mul(3.17))).toVar();
      const middle = this.#eye.xz.add(this.#ahead.xz.mul(SPLASHED * 0.4)).toVar();
      const lowest = middle.sub(SPLASHED / 2).toVar();
      // More of them close by, where they can be told apart.
      const place = lowest.add(mod(random.xy.mul(SPLASHED).sub(lowest), SPLASHED)).toVar();
      const height = roofAt(place).toVar();
      const reach = 0.14;
      const lean = vec2(roofAt(place.add(vec2(reach, 0))).sub(height), roofAt(place.add(vec2(0, reach))).sub(height)).div(reach).toVar();
      const ground = vec3(place.x, height, place.y).toVar();
      const view = ground.sub(this.#eye).toVar();
      const distance = view.length().toVar();
      const right = normalize(vec3(view.z.negate(), 0, view.x).add(vec3(1e-4, 0, 0))).toVar();

      const stands = mod(id, 2).greaterThan(0.5).toVar();
      // Mostly small ones, and a few big ones.
      const big = random.z.mul(random.z).mul(0.75).add(0.3).toVar();
      const corner = positionGeometry.xy;
      const ring = mix(float(0.015), float(0.1), pow(age, 0.6)).mul(big);
      const flat = vec3(corner.x, corner.x.mul(lean.x).add(corner.y.mul(lean.y)), corner.y).mul(ring).add(vec3(0, 0.008, 0));
      const crown = right.mul(corner.x.mul(0.06).mul(big).mul(age.mul(0.8).add(0.4))).add(vec3(0, corner.y.add(1).mul(0.036).mul(big), 0));
      const at = ground.add(select(stands, crown, flat)).toVar();
      const seen = cameraViewMatrix.mul(vec4(at, 1)).toVar();
      const clip = cameraProjectionMatrix.mul(seen).toVar();
      // Ones that would be smaller than a pixel only make noise.
      const pixels = this.#lens.mul(size.y).mul(0.04).div(distance);
      const level = smoothstep(0.7, 0.3, max(lean.x.abs(), lean.y.abs()));
      strength.assign(level.mul(big.mul(0.5).add(0.45)).mul(smoothstep(0.8, 3.5, pixels.mul(big))).mul(smoothstep(SPLASHED * 0.62, SPLASHED * 0.35, distance)));
      const direction = view.div(distance.max(0.01)).toVar();
      light.assign(vec3(0));
      If(strength.greaterThan(0.01), () => {
        light.assign(colourTowards(direction).mul(mix(float(0.6), float(2.4), this.#dark)).add(lit(ground.add(vec3(0, 0.05, 0)), direction).mul(1.6)));
      });
      away.assign(seen.z.negate());
      life.assign(age);
      upright.assign(stands.select(float(1), float(0)));
      luck.assign(random.z);
      return strength.greaterThan(0.01).and(seen.z.lessThan(-0.15)).select(clip, vec4(2, 2, 2, 1));
    })();

    const p = varying(positionGeometry.xy, 'vPlace');
    const radius = p.length();
    const hoop = smoothstep(0.55, 0.85, radius).mul(smoothstep(1, 0.88, radius)).mul(float(1).sub(life).pow(1.5)).mul(0.6);
    // Droplets thrown up in a crown: each follows its own arc, and smears along it as on film.
    let drops: Float = float(0);
    for (let i = 0; i < 5; i++) {
      const side = float((i - 2) / 2.6).add(sin(luck.mul(40).add(i * 2.4)).mul(0.3)).toVar();
      const throwUp = cos(luck.mul(23).add(i * 1.7)).mul(0.45).add(0.95).toVar();
      const x = side.mul(life.mul(0.75).add(0.25));
      const y = throwUp.mul(life).mul(float(1.05).sub(life)).mul(3.6).sub(1);
      const way = normalize(vec2(side.mul(0.75), throwUp.mul(float(1.05).sub(life.mul(2))).mul(3.6)).add(vec2(0, 1e-3))).toVar();
      const off = p.sub(vec2(x, y)).toVar();
      const beside = off.dot(vec2(way.y, way.x.negate()));
      const behind = off.dot(way);
      drops = drops.add(exp(beside.mul(beside).mul(-260 - i * 80).sub(behind.mul(behind).mul(26))).mul(0.42));
    }
    const stem = exp(p.x.mul(p.x).mul(-7)).mul(smoothstep(0.2, -1, p.y)).mul(smoothstep(0.75, 0.05, life)).mul(0.45);
    const shape = mix(hoop, drops.add(stem).min(1).mul(smoothstep(1, 0.7, life)), upright);
    // Flat rings lie on what they are compared with, so they may be a little behind it.
    const seen = shape.mul(strength).mul(input.clear(away.sub(0.12), 0.06)).toVar();
    material.fragmentNode = vec4(light.mul(seen), seen.mul(0.25));
    return material;
  }

  /** Moves everything on. `wind` is in metres per second, east and south. */
  update(camera: PerspectiveCamera, lamps: readonly Lamp[], darkness: number, wind: Readonly<Vector2>, dt: number): void {
    const eye = this.#eye.value.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(this.#forward);
    this.#ahead.value.set(this.#forward.x, 0, this.#forward.z);
    this.#focus.copy(eye).addScaledVector(this.#ahead.value, SPLASHED * 0.8);
    this.#wind.value.copy(wind);
    this.#dark.value = darkness;
    this.#lens.value = camera.projectionMatrix.elements[5];

    const travel = this.#travel.value;
    if (dt > 0) {
      const speed = eye.distanceTo(this.#lastEye) / dt;
      // A single slow frame must not make all the rain jump sideways.
      const share = 1 - Math.exp(-dt * 12);
      if (speed < CUT) travel.multiplyScalar(1 - share).addScaledVector(eye, share / dt).addScaledVector(this.#lastEye, -share / dt);
      else travel.set(0, 0, 0);
    }
    this.#lastEye.copy(eye);
    SPEEDS.forEach((speed, i) => {
      const fallen = this.#fallen[i];
      if (!fallen) return;
      fallen.x = (fallen.x + wind.x * dt) % REPEAT.x;
      fallen.y = (fallen.y - speed * dt) % REPEAT.y;
      fallen.z = (fallen.z + wind.y * dt) % REPEAT.z;
    });

    const rain = rainState.rain.value;
    for (const { streaks, splashes } of this.#meshes) {
      streaks.geometry.instanceCount = Math.max(1, Math.ceil(STREAKS * rain));
      splashes.geometry.instanceCount = Math.max(1, Math.ceil(SPLASHES * rain));
    }
    this.#light(lamps, darkness);
  }

  /** The pipeline that had these is gone. */
  forget(): void {
    this.#meshes.length = 0;
  }

  #light(all: readonly Lamp[], darkness: number): void {
    const choice = this.#choice;
    if (this.#frame++ % 8 === 0) choice.choose(all, this.#focus, darkness > 0.01);
    this.#lampCount.value = choice.count;
    for (let i = 0; i < choice.count; i++) {
      const lamp = choice.lamps[i];
      const place = this.#lampPlaces[i];
      const light = this.#lampLights[i];
      const beam = this.#lampBeams[i];
      if (!lamp || !place || !light || !beam) continue;
      const { position, colour, direction } = lamp;
      const away = position.distanceTo(this.#focus);
      const fade = 1 - smooth(choice.reach * 0.72, choice.reach * 0.96, away);
      const strength = lamp.on ? lamp.candela * fade * (lamp.always ? 1 : smooth(0.35, 0.8, darkness)) : 0;
      place.set(position.x, position.y, position.z, lamp.range);
      light.set(colour.r * strength, colour.g * strength, colour.b * strength, Math.cos(lamp.angle));
      beam.set(direction.x, direction.y, direction.z, Math.max(0.02, lamp.penumbra));
    }
  }
}

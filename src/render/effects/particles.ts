/**
 * Everything in the air, in one draw call. Each particle flies an arc that the graphics card works out from where and
 * when it began, so the processor only writes when something new appears. They cover what is behind them and glow at
 * the same time, so fire and its smoke need not be drawn apart.
 */
import { attribute, cameraProjectionMatrix, cameraViewMatrix, exp, float, Fn, If, length, max, mix, mrt, normalize, positionGeometry, select, smoothstep, sqrt, texture3D, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { AddEquation, BufferAttribute, Color, CustomBlending, type Data3DTexture, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Node, type Object3D, OneFactor, OneMinusSrcAlphaFactor, Vector3 } from 'three/webgpu';
import { sceneVelocity } from '../pipeline/velocity.ts';
import { sceneHaze } from '../sky/shader.ts';

type Float = Node<'float'>;
type V3 = Node<'vec3'>;
type V4 = Node<'vec4'>;

/**
 * `puff` is smoke, dust or, with `heat`, a ball of fire that cools to smoke. `flame` stands upright and joins up with
 * the flames next to it. `spark` is a bright line, `chip` a bit that bounces, and `flash` a burst of light.
 */
export const Kind = { puff: 0, flame: 1, spark: 2, chip: 3, flash: 4 } as const;

export interface Speck {
  /** Metres. */
  x: number; y: number; z: number;
  /** Metres a second. */
  vx: number; vy: number; vz: number;
  /** How long it lasts, and how long it waits first. */
  seconds: number; wait: number;
  /** Half its width in metres, at first and at the end. */
  size: number; grown: number;
  /** Metres a second squared, downwards. */
  gravity: number;
  /** How much the air slows it. */
  drag: number;
  kind: number;
  /** 0 to 1. */
  opacity: number;
  /** Of a puff: 0 is smoke and 1 white-hot. Of the rest, how bright it is. */
  heat: number;
  /** Of a flame, how much taller than wide. Of a spark, for how many seconds of its path it is drawn out. */
  stretch: number;
  /** Linear colour. */
  red: number; green: number; blue: number;
  /** Height of the ground. */
  ground: number;
}

const blank = (): Speck => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seconds: 1, wait: 0, size: 0.1, grown: 0.1, gravity: 0, drag: 0, kind: 0, opacity: 1, heat: 0, stretch: 1, red: 1, green: 1, blue: 1, ground: -1000 });

/** What lights the smoke. Set every frame. */
export const air = {
  /** Towards the sun or moon. */
  sun: uniform(new Vector3(0, 1, 0)),
  sunlight: uniform(new Color()),
  /** From above and from below. */
  sky: uniform(new Color()),
  ground: uniform(new Color()),
  /** How bright fire is, so that it neither fades by day nor blinds by night. */
  fire: uniform(1),
  /** Seconds. */
  time: uniform(0),
};

export class Particles {
  readonly mesh: Mesh;
  readonly count: number;
  readonly #data: Readonly<Record<'origin' | 'launch' | 'form' | 'look' | 'tail', InstancedBufferAttribute>>;
  readonly #speck = blank();
  readonly #blank = blank();
  #next = 0;
  #now = 0;
  #until = 0;
  /** Which of them have changed since the last upload. */
  #first = Infinity;
  #last = -1;

  constructor(count: number, noise: Data3DTexture) {
    this.count = count;
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.of(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = count;
    const make = (key: string): InstancedBufferAttribute => {
      const data = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
      data.setUsage(DynamicDrawUsage);
      geometry.setAttribute(key, data);
      return data;
    };
    this.#data = { origin: make('origin'), launch: make('launch'), form: make('form'), look: make('look'), tail: make('tail') };
    for (let i = 0; i < count; i++) this.#data.origin.setW(i, -1000);
    this.mesh = new Mesh(geometry, createMaterial(noise));
    this.mesh.name = 'effects';
    this.mesh.frustumCulled = false;
    // Hidden until there is something to see, but the shader has to be ready by then.
    this.mesh.renderOrder = 8;
    // Rain falls through it.
    this.mesh.userData.leaky = true;
  }

  /** How many are in the air, at most. */
  get alive(): boolean {
    return this.#now < this.#until;
  }

  /** Fill it in and give it to `add`. All its numbers are back at their usual values. */
  take(): Speck {
    return Object.assign(this.#speck, this.#blank);
  }

  add(speck: Readonly<Speck>): void {
    const i = this.#next;
    this.#next = (i + 1) % this.count;
    const { origin, launch, form, look, tail } = this.#data;
    origin.setXYZW(i, speck.x, speck.y, speck.z, this.#now + speck.wait);
    launch.setXYZW(i, speck.vx, speck.vy, speck.vz, speck.seconds);
    form.setXYZW(i, speck.size, speck.grown, speck.gravity, speck.drag);
    look.setXYZW(i, speck.kind + ((i * 0.618034) % 1) * 0.98 + 0.01, speck.opacity, speck.heat, speck.stretch);
    tail.setXYZW(i, speck.red, speck.green, speck.blue, speck.ground);
    this.#first = Math.min(this.#first, i);
    this.#last = Math.max(this.#last, i);
    this.#until = Math.max(this.#until, this.#now + speck.wait + speck.seconds);
  }

  /** Once a frame. What was added since the last frame begins in this one. */
  update(dt: number): void {
    this.mesh.visible = this.alive;
    air.time.value = this.#now;
    this.#now += dt;
    if (this.#last < 0) return;
    for (const data of Object.values(this.#data)) {
      // three.js empties the list once it is uploaded, which waits for as long as nothing is drawn.
      const waiting = data.updateRanges[0];
      if (waiting) {
        const start = Math.min(waiting.start, this.#first * 4);
        waiting.count = Math.max(waiting.start + waiting.count, (this.#last + 1) * 4) - start;
        waiting.start = start;
      } else data.addUpdateRange(this.#first * 4, (this.#last - this.#first + 1) * 4);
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
    (this.mesh.material as MeshBasicNodeMaterial).dispose();
  }
}

/** From soot at 0 through red and orange to nearly white at 1. */
function glow(heat: Float): V3 {
  const t = heat.clamp(0, 1.2).toVar();
  const red = smoothstep(0.1, 0.62, t);
  const green = smoothstep(0.14, 0.98, t);
  const blue = smoothstep(0.5, 1.25, t);
  // Even the coolest flames are orange. Pure red looks like paint.
  return vec3(red.mul(red).mul(3.3), green.mul(green).mul(2.1).add(red.mul(red).mul(0.3)), blue.mul(blue).mul(1.6).add(red.mul(red).mul(0.025))).mul(t.mul(0.95).add(0.2));
}

function createMaterial(noise: Data3DTexture): MeshBasicNodeMaterial {
  const origin = attribute<'vec4'>('origin', 'vec4');
  const launch = attribute<'vec4'>('launch', 'vec4');
  const form = attribute<'vec4'>('form', 'vec4');
  const look = attribute<'vec4'>('look', 'vec4');
  const tail = attribute<'vec4'>('tail', 'vec4');

  const kindOf = look.x.floor();
  const random = look.x.fract();
  const is = (kind: Float, which: keyof typeof Kind): Node<'bool'> => kind.sub(Kind[which]).abs().lessThan(0.5);
  const age = max(air.time.sub(origin.w), 0);
  const share = age.div(launch.w);
  const alive = share.lessThan(1).and(air.time.greaterThanEqual(origin.w));

  // --- Where it is ------------------------------------------------------------------------------------------------
  // Slowed by the air, the way that is left gets shorter and shorter.
  const slow = max(form.w, 0.001);
  const kept = exp(age.mul(slow).negate());
  const gone = kept.oneMinus().div(slow);
  const flown = origin.xyz.add(launch.xyz.mul(gone)).sub(vec3(0, form.z.mul(age).mul(age).mul(0.5), 0));
  // What falls bounces, lower each time, and then lies still.
  const under = tail.w.add(form.x.mul(0.4)).sub(flown.y).toVar();
  const hop = under.mul(2.2).sin().abs().mul(exp(under.mul(-0.55))).mul(0.22).mul(select(under.lessThan(4.3), float(1), float(0)));
  const lies = is(kindOf, 'chip').and(under.greaterThan(0));
  const centre = select(lies, vec3(flown.x, tail.w.add(form.x.mul(0.4)).add(hop), flown.z), flown).toVar() as V3;
  const speed = launch.xyz.mul(kept).sub(vec3(0, form.z.mul(age), 0));

  // --- How it stands on the screen --------------------------------------------------------------------------------
  const inView = (way: V3): V3 => cameraViewMatrix.mul(vec4(way, 0)).xyz;
  const flying = inView(speed);
  const across = max(length(flying.xy), 0.001);
  const upright = inView(vec3(0, 1, 0));
  const spin = random.mul(6.283).add(age.mul(random.sub(0.5)).mul(select(is(kindOf, 'chip'), select(lies, float(0), float(26)), float(0.7))));
  const turned = vec2(spin.sin(), spin.cos());
  // Flames lean the way they move.
  const leaning = upright.xy.mul(3).add(flying.xy).add(vec2(0, 0.001));
  const ahead = select<'vec2'>(is(kindOf, 'flame'), leaning.div(length(leaning)), select<'vec2'>(is(kindOf, 'spark'), flying.xy.div(across), turned));
  const size = select(alive, mix(form.x, form.y, select(is(kindOf, 'puff'), share.pow(0.42), share)), float(0)).toVar();
  // From above a flame looks as wide as it is tall.
  const tall = select(is(kindOf, 'flame'), max(length(upright.xy), 0.5).mul(look.w), float(1));
  const long = size.mul(tall).add(select(is(kindOf, 'spark').and(alive), across.mul(look.w).mul(0.5), float(0)));
  const flat = select(is(kindOf, 'chip'), random.mul(41).fract().mul(0.75).add(0.25), float(1));
  const corner = ahead.mul(positionGeometry.y.mul(long)).add(vec2(ahead.y, ahead.x.negate()).mul(positionGeometry.x.mul(size).mul(flat)));
  // A flame grows up from its foot. Large ones come a little towards the camera, out of what they burn on.
  const lift = select<'vec2'>(is(kindOf, 'flame'), upright.xy.mul(size.mul(look.w).mul(0.72)), vec2(0, 0));
  const eye = cameraViewMatrix.mul(vec4(centre, 1)).xyz.toVar();
  const nearer = select(is(kindOf, 'puff').or(is(kindOf, 'flame')), size.mul(0.45), float(0));
  const out = corner.add(lift);
  const placed = vec3(eye.xy.add(out), eye.z);
  const close = length(placed);
  const pulled = placed.mul(max(close.sub(nearer), close.mul(0.4)).div(close));

  const material = new MeshBasicNodeMaterial({ name: 'effects', transparent: true, depthWrite: false, fog: false });
  material.vertexNode = cameraProjectionMatrix.mul(vec4(pulled, 1));
  material.positionNode = centre;

  // --- What it looks like -----------------------------------------------------------------------------------------
  const plane = varying(positionGeometry.xy);
  const [kind, seed] = [varying(kindOf), varying(random)];
  const life = varying(vec3(share, look.y, look.z));
  const tint = varying(tail.rgb);
  const facing = varying(vec4(ahead, eye.z.negate().sub(size.mul(0.4)), size));
  // Back into the world, for the ground and for flames that belong together.
  const place = varying(centre.add(vec3(cameraViewMatrix.mul(vec4(1, 0, 0, 0)).x, cameraViewMatrix.mul(vec4(0, 1, 0, 0)).x, cameraViewMatrix.mul(vec4(0, 0, 1, 0)).x).mul(out.x))
    .add(vec3(cameraViewMatrix.mul(vec4(1, 0, 0, 0)).y, cameraViewMatrix.mul(vec4(0, 1, 0, 0)).y, cameraViewMatrix.mul(vec4(0, 0, 1, 0)).y).mul(out.y)));
  const floor = varying(tail.w);
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
  const read = (at: V3): V4 => texture3D(noise, at).level(float(0));
  const light = varying(inView(air.sun));
  const above = varying(upright);

  const picture = Fn(() => {
    const result = vec4(0).toVar();
    const away = length(plane).toVar();
    const old = life.x;
    If(is(kind, 'puff'), () => {
      const bulge = sqrt(max(away.mul(away).oneMinus(), 0)).toVar();
      const at = vec3(plane.mul(0.34), bulge.mul(0.3)).add(vec3(seed.mul(7.3), seed.mul(3.1).sub(old.mul(0.25)), seed.mul(5.7).add(old.mul(0.2)))).toVar();
      const lumps = read(at).r.mul(0.68).add(read(at.mul(2.7)).r.mul(0.32)).toVar();
      const body = away.mul(away).oneMinus().mul(1.25).add(lumps.sub(0.55).mul(1.5)).sub(old.mul(0.35)).toVar();
      const thick = smoothstep(0, 0.55, body).mul(smoothstep(1, 0.82, away)).toVar();
      // Thin at the ground and in front of the eyes, so that no edge shows.
      const soft = smoothstep(0, facing.w.mul(0.35).add(0.03), place.y.sub(floor)).mul(smoothstep(0.1, 0.9, facing.z));
      const alpha = thick.mul(life.y).mul(old.oneMinus().pow(1.3)).mul(smoothstep(0, 0.05, old)).mul(soft).toVar();
      // Round as a ball and lumpy as a cauliflower: the second reading is a little closer to the light.
      const shaped = normalize(vec3(facing.xy.yx.mul(vec2(1, -1)).mul(plane.x).add(facing.xy.mul(plane.y)), bulge.add(0.15))).toVar();
      const inPlane = vec3(light.xy.dot(vec2(facing.y, facing.x.negate())), light.xy.dot(facing.xy), light.z);
      const lit = lumps.sub(read(at.add(inPlane.mul(0.075))).r).mul(1.5).add(0.5).clamp(0, 1.2);
      const sun = shaped.dot(light).mul(0.5).add(0.5).mul(lit).mul(1.15);
      const sky = mix(air.ground, air.sky, shaped.dot(above).mul(0.5).add(0.5)).mul(lumps.mul(0.6).add(0.55));
      const smoke = tint.mul(air.sunlight.mul(sun).add(sky));
      const heat = life.z.mul(float(1.12).sub(old.mul(2.1))).add(lumps.sub(0.5).mul(1.1).mul(life.z.min(1))).sub(away.mul(0.18)).toVar();
      const burning = life.z.greaterThan(0.01);
      const shine = select(burning, glow(heat).mul(air.fire), vec3(0)) as V3;
      result.assign(vec4(smoke.mul(alpha).add(shine.mul(alpha)), alpha));
    }).ElseIf(is(kind, 'flame'), () => {
      const height = plane.y.mul(0.5).add(0.5).toVar();
      // One field for all flames of a fire, that rises through them.
      const at = vec3(place.x.mul(0.72), place.y.sub(air.time.mul(2.7)).mul(0.36), place.z.mul(0.72)).toVar();
      const bend = read(at.mul(0.6)).g.sub(0.5).mul(height).mul(0.9);
      const tongues = read(at.add(vec3(bend, 0, bend))).g.mul(0.62).add(read(at.mul(vec3(2.3, 1.7, 2.3))).g.mul(0.38)).toVar();
      const width = height.oneMinus().mul(0.55).add(0.45);
      const side = plane.x.add(bend.mul(0.5)).abs().div(width);
      const inside = side.mul(side).oneMinus().mul(smoothstep(0, 0.42, height.add(tongues.sub(0.45).mul(0.45)))).toVar();
      const hot = inside.mul(0.95).add(tongues.sub(0.5).mul(2.5)).sub(height.mul(height.mul(0.85).add(0.15))).toVar();
      const strength = smoothstep(0.02, 0.5, hot).mul(smoothstep(0, 0.15, inside)).mul(smoothstep(0, 0.18, old)).mul(smoothstep(1, 0.5, old)).mul(smoothstep(0.1, 0.9, facing.z)).toVar();
      const heat = hot.mul(0.62).add(height.oneMinus().mul(0.2)).add(0.14);
      result.assign(vec4(glow(heat).mul(strength).mul(life.z).mul(air.fire).mul(tint), strength.mul(life.y)));
    }).ElseIf(is(kind, 'spark'), () => {
      const core = smoothstep(1, 0, plane.x.abs()).mul(smoothstep(1, 0.4, plane.y.abs()));
      result.assign(vec4(tint.mul(core.mul(life.z).mul(old.oneMinus()).mul(air.fire)), 0));
    }).ElseIf(is(kind, 'chip'), () => {
      const shape = max(plane.x.abs(), plane.y.abs().mul(0.8).add(plane.x.mul(seed.sub(0.5))));
      const alpha = smoothstep(0.95, 0.8, shape).mul(smoothstep(1, 0.8, old)).mul(life.y).toVar();
      const turning = seed.mul(40).add(old.mul(60).mul(smoothstep(0.35, 0, old))).sin().mul(0.5).add(0.5);
      const day = air.sunlight.mul(turning.mul(0.35)).add(air.sky.mul(0.6));
      const hot = glow(life.z.sub(old.mul(3))).mul(air.fire).mul(select(life.z.greaterThan(0.01), float(1), float(0)));
      result.assign(vec4(tint.mul(day).add(hot).mul(alpha), alpha));
    }).Else(() => {
      const angle = plane.y.atan(plane.x);
      const rays = angle.mul(3).add(seed.mul(9)).cos().mul(angle.mul(5).add(seed.mul(23)).cos()).abs().mul(0.6).add(0.4);
      const light = smoothstep(1, 0, away.div(rays)).add(smoothstep(1, 0, away).pow(3).mul(2));
      result.assign(vec4(tint.mul(light.mul(life.z).mul(old.oneMinus().pow(2)).mul(air.fire)), 0));
    });
    const haze = sceneHaze();
    return vec4(mix(result.rgb, haze.colour.mul(result.a), haze.share), result.a);
  })().toVar() as V4;

  material.colorNode = vec4(picture.rgb, 1);
  material.opacityNode = picture.a;
  material.blending = CustomBlending;
  material.blendEquation = AddEquation;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  // Nothing is drawn where nobody would see it, because what else is known about the street there would be lost.
  const strength = max(picture.r, max(picture.g, picture.b));
  material.maskNode = max(picture.a, strength).greaterThan(0.006);
  // The street behind keeps its normals. Light of its own is not darkened by the corners behind it.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- as above
  material.mrtNode = mrt({ normal: vec4(0), velocity: vec4(sceneVelocity, 1, strength) });
  return material;
}

/**
 * The materials that draw every vehicle: one for what is solid, one for glass and one for the shade on the road below.
 * What a surface is made of, and which lamp it belongs to, is stored in each vertex. What differs from car to car is in
 * a small texture with a column per car.
 *
 * `positionGeometry` is the place on the car, in metres, because the batch moves the vertices afterwards.
 */
import {
  abs, atan, attribute, batchIndirectIndex, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cross, dFdx, dFdy, dot, float, floor, Fn, fract, fwidth, If, int, ivec2, max, min, mix, mod, mrt, normalGeometry, normalize, normalView,
  positionGeometry, positionLocal, positionView, positionViewDirection, positionWorld, pow, select, sin, smoothstep, step, texture, textureLoad, uint, uniformArray, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { AddEquation, type BatchedMesh, CustomBlending, type DataTexture, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, type Node, OneFactor, OneMinusSrcAlphaFactor, type Texture, Vector3, Vector4 } from 'three/webgpu';
import { rainState, roofAt, trickles } from '../../engine/rain.ts';
import { type Bent, bend, type CrushTexture } from './bent.ts';
import { LOOSE } from './catalogue.ts';
import { SLOTS, type Slot } from './model.ts';
import { COLUMNS, FIRST_SIGN, ROWS, SIGNS } from './plates.ts';

type Float = Node<'float'>;
type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;

export const [STEER, FIRST_WHEEL] = [1 + LOOSE.length, 2 + LOOSE.length];
/** Instances that each car has in a batch. The wheels are the last four. */
export const BLOCK = FIRST_WHEEL + 4;
/** Rows of the texture with what each car looks like. */
export const ROW = { paint: 0, lamps: 1, signals: 2, rest: 3, wear: 4, box: 5 } as const;
export const CAR_ROWS = 6;

export interface VehicleTextures {
  readonly cars: DataTexture;
  readonly plates: Texture;
  readonly flakes: Texture;
  readonly dirt: Texture;
  readonly cracks: Texture;
}

interface SlotLook {
  /** Linear red, green and blue. */
  readonly colour: readonly [number, number, number];
  readonly roughness: number;
  readonly metalness?: number;
  /** How much dust stays on it, 0 to 1. */
  readonly dust?: number;
  /** How smooth it is under a coat of clear lacquer or plastic, 0 to 1. */
  readonly coat?: number;
}

const LOOK: Readonly<Record<Slot, SlotLook>> = {
  'paint': { colour: [1, 1, 1], roughness: 0.5, dust: 1, coat: 1 },
  'trim': { colour: [0.018, 0.0185, 0.019], roughness: 0.62, dust: 1 },
  'rubber': { colour: [0.011, 0.011, 0.012], roughness: 0.7, dust: 0.6 },
  'chrome': { colour: [0.72, 0.73, 0.74], roughness: 0.09, metalness: 1, dust: 0.4 },
  'alloy': { colour: [0.5, 0.51, 0.52], roughness: 0.32, metalness: 0.9, dust: 1 },
  'steel': { colour: [0.2, 0.195, 0.19], roughness: 0.5, metalness: 0.8, dust: 0.8 },
  'tyre': { colour: [0.017, 0.017, 0.0175], roughness: 0.86, dust: 1 },
  'under': { colour: [0.009, 0.009, 0.009], roughness: 0.95, dust: 0.5 },
  'cloth': { colour: [0.075, 0.078, 0.086], roughness: 0.95 },
  'vinyl': { colour: [0.42, 0.37, 0.29], roughness: 0.6, dust: 0.3 },
  'dash': { colour: [0.035, 0.035, 0.038], roughness: 0.7 },
  'lining': { colour: [0.12, 0.118, 0.11], roughness: 0.9 },
  'reflector': { colour: [0.75, 0.76, 0.78], roughness: 0.16, metalness: 1 },
  'red': { colour: [0.26, 0.005, 0.006], roughness: 0.3, dust: 0.6, coat: 1 },
  'amber': { colour: [0.5, 0.13, 0.008], roughness: 0.3, dust: 0.6, coat: 1 },
  'clear': { colour: [0.5, 0.5, 0.5], roughness: 0.25, dust: 0.6, coat: 1 },
  'plate-front': { colour: [0.72, 0.72, 0.69], roughness: 0.4, dust: 0.7 },
  'plate-rear': { colour: [0.76, 0.5, 0.02], roughness: 0.4, dust: 0.7 },
  'badge': { colour: [0.7, 0.71, 0.72], roughness: 0.14, metalness: 1 },
  'disc': { colour: [0.32, 0.31, 0.3], roughness: 0.35, metalness: 1, dust: 0.5 },
  'window': { colour: [0.008, 0.01, 0.011], roughness: 0.05, coat: 1 },
  'gauge': { colour: [0.01, 0.01, 0.011], roughness: 0.3 },
  'cap': { colour: [0.36, 0.365, 0.37], roughness: 0.42, metalness: 0.35, dust: 1 },
  'white': { colour: [0.72, 0.72, 0.7], roughness: 0.45, dust: 1, coat: 1 },
  'cream': { colour: [0.66, 0.56, 0.36], roughness: 0.45, dust: 1, coat: 1 },
  'black': { colour: [0.008, 0.008, 0.009], roughness: 0.4, dust: 1, coat: 1 },
  'gold': { colour: [0.68, 0.4, 0.035], roughness: 0.4, dust: 1, coat: 1 },
  'wood': { colour: [0.36, 0.22, 0.1], roughness: 0.85, dust: 0.8 },
  'strip-blue': { colour: [0.006, 0.045, 0.36], roughness: 0.4, dust: 0.8, coat: 1 },
  'strip-yellow': { colour: [0.86, 0.76, 0.01], roughness: 0.55, dust: 0.6, coat: 1 },
  'strip-green': { colour: [0.004, 0.19, 0.06], roughness: 0.4, dust: 0.8, coat: 1 },
  'strip-red': { colour: [0.52, 0.012, 0.01], roughness: 0.4, dust: 0.8, coat: 1 },
  'beacon': { colour: [0.012, 0.07, 0.5], roughness: 0.2, dust: 0.4, coat: 1 },
  'sign-white': { colour: [1, 1, 1], roughness: 0.5, dust: 1, coat: 1 },
  'sign-blue': { colour: [0.006, 0.045, 0.36], roughness: 0.4, dust: 0.8, coat: 1 },
  'sign-yellow': { colour: [0.86, 0.76, 0.01], roughness: 0.55, dust: 0.6, coat: 0.35 },
  'sign-paint': { colour: [0.72, 0.72, 0.7], roughness: 0.45, dust: 1, coat: 1 },
  'sign-band': { colour: [1, 1, 1], roughness: 0.5, dust: 1, coat: 1 },
  'sign-lit': { colour: [0.74, 0.6, 0.26], roughness: 0.35, dust: 0.4, coat: 1 },
  'led': { colour: [0.006, 0.006, 0.006], roughness: 0.15, coat: 1 },
  'glass': { colour: [0, 0, 0], roughness: 0.04 },
  'lens': { colour: [0, 0, 0], roughness: 0.08 },
};
const surfaces = uniformArray<'vec4'>(SLOTS.map((name) => new Vector4(...LOOK[name].colour, LOOK[name].dust ?? 0)));
const finishes = uniformArray<'vec4'>(SLOTS.map((name) => new Vector4(LOOK[name].roughness, LOOK[name].metalness ?? 0, LOOK[name].coat ?? 0, 0)));

/** The colour of the letters on each kind of sign, from the first to the last. The car's paint takes the place of `sign-paint`. */
const FIRST_KIND = SLOTS.indexOf('sign-white');
const inks = uniformArray<'vec3'>([[0.006, 0.035, 0.3], [0.75, 0.75, 0.75], [0.004, 0.004, 0.005], [0, 0, 0], [0.75, 0.75, 0.73], [0.01, 0.01, 0.01], [0.6, 0.2, 0.01]].map((ink) => new Vector3().fromArray(ink)));
/** Of these signs there are four, one after the other, and each vehicle has one of them. */
const VARIED = ['route-0', 'number-3'].map((name) => SIGNS.findIndex((sign) => sign.name === name)) as [number, number];

const slotIs = (slot: Float, ...names: Slot[]): Float =>
  names.map((name) => step(abs(slot.sub(SLOTS.indexOf(name))), 0.5) as Float).reduce((sum, one) => sum.add(one));

/** What the vertex shader knows about the car that this instance belongs to. */
function readCar({ cars }: VehicleTextures): Readonly<Record<keyof typeof ROW, Vec4>> & { readonly slot: Float; readonly part: Float } {
  const instance = batchIndirectIndex as unknown as Node<'uint'>;
  const row = (y: number): Vec4 => textureLoad(cars, ivec2(int(instance.div(uint(BLOCK))), y));
  return { paint: row(ROW.paint), lamps: row(ROW.lamps), signals: row(ROW.signals), rest: row(ROW.rest), wear: row(ROW.wear), box: row(ROW.box), slot: float(instance.div(uint(BLOCK))), part: float(instance.mod(uint(BLOCK))) };
}

type Car = ReturnType<typeof readCar>;

/** Whether a whole number has the bit that stands for `place`, counted from 0. */
const hasBit = (bits: Float, place: Float): Float => step(1, mod(floor(bits.div(pow(float(2), place)).add(0.001)), 2));

function bendCar(mesh: BatchedMesh, crush: CrushTexture, car: Car): Bent {
  const wheel = car.part.sub(FIRST_WHEEL);
  const flat = step(0, wheel).mul(step(wheel, 3.5)).mul(hasBit(car.wear.z, max(wheel, 0)));
  return bend(mesh, crush, { ...car, flat, radius: car.rest.w }, STEER);
}

/** 1 where the lamps at this place on the car still work. */
function working(car: Car): Float {
  const p = positionGeometry;
  return hasBit(car.rest.z, step(0, p.x).add(step(0, p.z).mul(2))).oneMinus();
}

/** Leans a normal by a slope along two directions that `place` measures, without needing tangents in the mesh. */
function bent(normal: Vec3, place: Vec2, slope: Vec2): Vec3 {
  const [px, py] = [dFdx(positionView), dFdy(positionView)];
  const [ux, uy] = [dFdx(place), dFdy(place)];
  const [cx, cy] = [cross(py, normal), cross(normal, px)];
  const t = cx.mul(ux.x).add(cy.mul(uy.x));
  const b = cx.mul(ux.y).add(cy.mul(uy.y));
  const scale = max(max(dot(t, t), dot(b, b)), 1e-20).inverseSqrt();
  return normalize(t.mul(slope.x).add(b.mul(slope.y)).mul(scale).add(normal));
}

/** Which way the surface faces on the car as it was built. */
const modelled = varying(normalGeometry);

/** Unrolls the car onto a plane: the way its surface faces most decides which two of its axes count. */
function unroll(): { place: Vec2; seed: Float } {
  const facing = abs(modelled);
  const [onTop, onSide] = [step(max(facing.x, facing.z), facing.y), step(max(facing.y, facing.z), facing.x)];
  const p = positionGeometry;
  return { place: mix(mix(p.xy, p.zy, onSide), p.xz, onTop), seed: onTop.mul(0.31).add(onSide.mul(0.57)).add(0.1) };
}

/** 1 where rain falls on it and 0 in shelter. */
const inRain = (): Float => smoothstep(0.5, 0.15, roofAt(positionWorld.xz).sub(positionWorld.y));

/**
 * How much of the sky a mirror sees, 0 to 1. The sky's picture knows nothing of streets, so without this the sides of
 * a car would shine as if it stood in an open field: here houses and trees hide the lowest part of the sky.
 */
function openness(normal: Vec3): Float {
  const ray = normal.mul(dot(normal, positionViewDirection).mul(2)).sub(positionViewDirection);
  const way = vec4(ray, 0).mul(cameraViewMatrix).xyz;
  const round = atan(way.z, way.x);
  const roofs = sin(round.mul(3).add(1)).mul(0.05).add(sin(round.mul(11)).mul(0.03)).add(0.3);
  // The road below is about as dark as the houses.
  return mix(float(0.24), float(1), smoothstep(roofs.sub(0.07), roofs.add(0.07), way.y));
}

/** Fades a pattern out where it is finer than the pixels. `size` is that of its smallest part. */
const visible = (place: Float, size: number): Float => smoothstep(size * 0.7, size * 0.25, fwidth(place));

/** Brightness of lit lamps by lamp number: see `LAMPS` in `tools/blender/vehicles/parts.py`. */
function shining({ lamps, signals }: { lamps: Vec4; signals: Vec4 }, lamp: Float): Float {
  const is = (n: number): Float => step(abs(lamp.sub(n)), 0.5);
  return is(1).mul(lamps.x)
    .add(is(2).mul(lamps.y))
    .add(is(3).mul(max(lamps.z, lamps.y)))
    .add(is(4).mul(lamps.w))
    .add(is(5).mul(signals.x))
    .add(is(6).mul(signals.y))
    .add(is(7).mul(fract(signals.z)))
    .add(is(8).mul(hasBit(signals.z, float(1))).mul(26))
    .add(is(9).mul(hasBit(signals.z, float(2))).mul(26));
}

class VehicleMaterial extends MeshPhysicalNodeMaterial {
  /** For `src/render/pipeline/velocity.ts`. */
  movedNode: Vec3 | undefined;
}

class VehicleShade extends MeshStandardNodeMaterial {
  /** As above. */
  movedNode: Vec3 | undefined;
}

/** Metres by which the ground may stick out of the shade. */
const ABOVE = 0.16;
/** How much light a usual road gives back. */
const ROAD = 0.08;
/** How rough it is in the rain. Any rougher and wet roads would stop mirroring things there, which shows as an edge. */
const WET_ROAD = 0.25;

export function createBody(textures: VehicleTextures, mesh: BatchedMesh, crush: CrushTexture): MeshPhysicalNodeMaterial {
  const car = readCar(textures);
  const shape = bendCar(mesh, crush, car);
  // As one number for the fragment shader, which may take only 16 of them.
  const data = varying(attribute<'vec4'>('data', 'vec4'));
  const slot = floor(data.x.mul(255).add(0.5)).toVar();
  const lamp = floor(data.y.mul(255).add(0.5));
  const sky = data.z;
  const at = attribute<'vec2'>('uv', 'vec2');
  const look = surfaces.element(int(slot)) as unknown as Vec4;
  const finish = finishes.element(int(slot)) as unknown as Vec4;
  const [isPaint, isTyre, isPlate, isGauge, isCloth] = [slotIs(slot, 'paint', 'sign-white', 'sign-band'), slotIs(slot, 'tyre'), slotIs(slot, 'plate-front', 'plate-rear'), slotIs(slot, 'gauge'), slotIs(slot, 'cloth', 'lining', 'dash')];
  const isLens = slotIs(slot, 'red', 'amber', 'clear');
  const isWheel = step(FIRST_WHEEL - 0.5, car.part);
  const { place, seed } = unroll();
  const metallic = isPaint.mul(car.paint.w);
  /** Panels, in the colour of the car or another. */
  const isPanel = max(isPaint, step(SLOTS.indexOf('white') - 0.5, slot).mul(step(slot, SLOTS.indexOf('strip-red') + 0.5)));
  const wet = rainState.wetness;

  // --- Dirt: thrown up from the road, thickest at the bottom and behind the wheels, with streaks above ------------
  const height = select(isWheel.greaterThan(0.5), float(0.42), positionGeometry.y);
  const shift = car.rest.y.mul(17.3);
  const blotch = texture(textures.dirt, place.mul(0.62).add(shift)).r;
  const grain = texture(textures.dirt, place.mul(3.7).add(shift)).g;
  const streak = texture(textures.dirt, vec2(place.x.mul(1.3), place.y.mul(0.35)).add(shift)).b;
  const upright = abs(modelled.y).oneMinus();
  const spray = smoothstep(0.95, 0.12, height.add(blotch.sub(0.5).mul(0.55))).mul(upright.mul(0.6).add(0.4));
  const film = blotch.mul(0.5).add(streak.mul(upright).mul(0.5)).mul(0.34);
  const dirt = car.signals.w.mul(look.w).mul(spray.mul(grain.mul(0.7).add(0.62)).add(film)).mul(mix(float(1), float(0.45), wet)).clamp(0, 0.92).toVar();

  // --- Colour -----------------------------------------------------------------------------------------------------
  const flake = texture(textures.flakes, place.mul(4.2));
  const facing = max(dot(normalView, positionViewDirection), 0);
  // Metallic paint is brighter where it is seen head-on, and darker towards its edges.
  const flop = mix(float(1), mix(float(0.5), float(1.18), facing.pow(1.4)).mul(flake.b.sub(0.5).mul(0.35).add(1)), metallic);
  let colour: Vec3 = mix(look.rgb, car.paint.rgb.mul(flop), isPaint);

  // Number plates and signs. On signs `at.x` is the number of the sign plus the place along it.
  const cell = vec2(mod(car.rest.x, COLUMNS), floor(car.rest.x.div(COLUMNS)));
  const isSign = step(FIRST_KIND - 0.5, slot).mul(step(slot, SLOTS.indexOf('led') + 0.5));
  const named = floor(at.x);
  const number = named.add(mod(car.rest.x, 4).mul(step(VARIED[0] - 0.5, named)).mul(step(named, VARIED[1] + 0.5))).add(FIRST_SIGN);
  const signCell = vec2(mod(number, COLUMNS), floor(number.div(COLUMNS)));
  const onCell = mix(cell.add(vec2(at.x.oneMinus(), at.y.oneMinus()).clamp(0.005, 0.995)), signCell.add(vec2(fract(at.x), at.y.oneMinus()).clamp(0.005, 0.995)), isSign);
  const letters = texture(textures.plates, onCell.div(vec2(COLUMNS, ROWS))).r.toVar();
  colour = mix(colour, vec3(0.012), letters.mul(isPlate));
  const ink = mix(inks.element(int(slot.sub(FIRST_KIND).clamp(0, 6))) as unknown as Vec3, car.paint.rgb, slotIs(slot, 'sign-paint'));
  colour = mix(colour, ink, letters.mul(isSign));

  // Tyres: `at.x` is metres around, and `at.y` metres across the tread, or 1 + the radius on the side.
  const onTread = step(at.y, 0.5);
  const grooves = smoothstep(0.0035, 0.0045, abs(abs(at.y).sub(0.022))).mul(smoothstep(0.003, 0.004, abs(abs(at.y).sub(0.058))));
  const lean = at.x.add(abs(at.y).mul(0.55));
  const cuts = max(smoothstep(0.1, 0.16, abs(fract(lean.div(0.031)).sub(0.5))), step(abs(at.y), 0.026));
  const tread = mix(float(0.75), min(grooves, cuts), visible(at.x, 0.006).mul(visible(at.y, 0.008)));
  const radius = at.y.sub(1);
  const rings = smoothstep(0.35, 0.5, abs(fract(radius.div(0.011)).sub(0.5))).mul(visible(radius, 0.004));
  colour = mix(colour, colour.mul(mix(rings.mul(0.35).add(1), tread.mul(0.8).add(0.25), onTread)), isTyre);

  // Cloth has a weave, and seats are a little darker than the roof lining.
  const weave = fract(place.x.div(0.006)).sub(0.5).mul(fract(place.y.div(0.006)).sub(0.5)).mul(visible(place.x, 0.003).mul(visible(place.y, 0.003))).mul(2.4).add(1);
  colour = mix(colour, colour.mul(weave), isCloth);

  // Behind a coloured lens: rows of small prisms, darker towards the deep middle of the lamp.
  const coloured = slotIs(slot, 'red', 'amber');
  const prism = abs(fract(place.y.div(0.009)).sub(0.5)).mul(abs(fract(place.x.div(0.009)).sub(0.5))).mul(4);
  const louvre = smoothstep(0.06, 0.16, abs(fract(place.y.div(0.036)).sub(0.5)));
  const lampGlass = mix(float(0.3), prism, visible(place.y, 0.005)).mul(1.3).add(0.25).mul(mix(float(0.88), louvre.mul(0.5).add(0.5), visible(place.y, 0.008)));
  colour = mix(colour, colour.mul(lampGlass), coloured);

  // Rain darkens what soaks it up, and dust most of all.
  const dust = mix(vec3(0.155, 0.128, 0.098), vec3(0.05, 0.041, 0.032), wet);
  colour = mix(colour, dust, dirt);

  // --- Damage -----------------------------------------------------------------------------------------------------
  const scratch = texture(textures.dirt, place.mul(vec2(2.3, 5.1)).add(shift));
  const wide = texture(textures.dirt, place.mul(0.17).add(shift)).r;
  const bruise = shape.crease.mul(isPanel);
  // Long scrapes where it was hit hardest, down to the primer.
  const scrape = texture(textures.dirt, vec2(place.x.mul(0.8), place.y.mul(11)).add(shift)).r.mul(0.7).add(scratch.g.mul(0.3));
  const bare = smoothstep(0.62, 0.74, scrape.add(bruise.mul(0.3)).sub(0.14)).mul(smoothstep(0.35, 0.8, bruise)).mul(0.75).toVar();
  colour = mix(colour, mix(vec3(0.16, 0.16, 0.165), vec3(0.035, 0.034, 0.033), scratch.g), bare);
  // Soot comes from the engine first. What has burnt out is grey ash, bare steel and the first rust.
  const burnt = car.wear.w.mul(isWheel.mul(0.22).oneMinus());
  const reached = burnt.mul(2.3).sub(mix(smoothstep(-2.3, 1.6, positionGeometry.z), float(0.5), isWheel).mul(1.1));
  const soot = smoothstep(0, 0.85, reached.add(blotch.sub(0.5).mul(0.7)).add(scratch.r.sub(0.5).mul(0.25))).toVar();
  const ash = smoothstep(0.35, 0.85, scratch.r.mul(0.3).add(blotch.mul(0.25)).add(wide.mul(0.5)));
  const rusty = smoothstep(0.42, 0.75, wide.mul(0.6).add(blotch.mul(0.25)).add(grain.mul(0.2)));
  const charred = mix(mix(vec3(0.011, 0.0105, 0.01), vec3(0.075, 0.07, 0.066), ash.mul(0.75)), vec3(0.095, 0.038, 0.016), rusty.mul(smoothstep(0.8, 1, burnt)).mul(isTyre.oneMinus()).mul(0.75));
  colour = mix(colour, charred, soot);
  // Far away a car is in one piece, so parts that have come off are painted black.
  const partOf = floor(data.w.mul(255).add(0.5));
  const hole = step(car.part, 0.5).mul(step(0.5, partOf)).mul(hasBit(car.wear.y, partOf)).toVar();
  colour = mix(colour, vec3(0.006), hole);
  const spoilt = max(max(soot, hole), bare);

  // --- Shape ------------------------------------------------------------------------------------------------------
  const smooth = Fn(() => {
    const result = vec3(shape.normal).toVar();
    // Small folds between the large ones, which a grid is too coarse for.
    If(shape.crease.greaterThan(0.02), () => {
      // Some panels fold and others stay flat, or the whole car would look like scales.
      const folded = smoothstep(0.38, 0.66, wide).mul(0.85).add(0.15);
      const folds = texture(textures.dirt, place.mul(0.37).add(shift)).rg.sub(0.5).mul(1.3).add(texture(textures.dirt, place.yx.mul(0.9).add(shift)).rg.sub(0.5).mul(0.35)).mul(folded);
      result.assign(bent(result, place, folds.mul(shape.crease).mul(isPanel.mul(0.8).add(0.2)).mul(1.25)));
    });
    return result;
  })().toVar() as Vec3;
  const speckled = Fn(() => {
    const result = vec3(smooth).toVar();
    If(metallic.greaterThan(0.01), () => {
      result.assign(bent(smooth, place, flake.rg.mul(2).sub(1).mul(metallic).mul(0.34).mul(dirt.oneMinus())));
    });
    // Lamps have ribs that spread their light.
    If(isLens.greaterThan(0.5), () => {
      const ribs = fract(place.x.div(0.012)).sub(0.5).mul(visible(place.x, 0.008)).mul(0.9);
      result.assign(bent(smooth, place, vec2(ribs, 0)));
    });
    return result;
  })() as Vec3;
  const drops = trickles(place, seed.add(car.rest.y).mul(3).fract());
  const outside = inRain().mul(isPanel.add(isLens).clamp(0, 1));
  const water = drops.water.mul(outside);
  // Orange peel: no paint is as flat as a mirror.
  const peel = texture(textures.dirt, place.mul(1.9)).rg.sub(0.5).mul(0.006);
  const glossy = Fn(() => {
    const result = vec3(smooth).toVar();
    If(finish.z.greaterThan(0.5), () => {
      result.assign(bent(smooth, place, drops.slope.mul(outside).mul(1.1).add(peel)));
    });
    return result;
  })() as Vec3;

  const material = new VehicleMaterial({ name: 'vehicle-body' });
  material.positionNode = shape.position;
  material.movedNode = shape.moved;
  material.colorNode = vec4(colour, 1);
  material.normalNode = speckled;
  material.clearcoatNormalNode = glossy;
  // Rain leaves a thin sheet of water on everything outside, which is what makes it shine.
  const damp = wet.mul(inRain()).mul(max(isPanel, slotIs(slot, 'trim', 'rubber', 'tyre', 'alloy', 'cap', 'plate-front', 'plate-rear')));
  const metalRoughness = mix(finish.x, float(0.36), metallic);
  material.roughnessNode = mix(mix(mix(metalRoughness, float(0.95), dirt), metalRoughness.mul(0.45), damp.mul(0.8)), float(0.93), spoilt).clamp(0.04, 1);
  material.metalnessNode = mix(finish.y, float(0.72), metallic).mul(dirt.oneMinus()).mul(spoilt.oneMinus());
  material.clearcoatNode = finish.z.mul(mix(dirt.mul(0.9).oneMinus(), float(1), damp.mul(0.7))).mul(water.mul(0.3).add(1)).min(1).mul(openness(glossy)).mul(spoilt.oneMinus());
  material.clearcoatRoughnessNode = mix(float(0.035).add(dirt.mul(0.5)), float(0.03), damp);
  // Colour under lacquer does not shine by itself: that would lay a grey veil over it. The lacquer does the shining.
  material.specularIntensityNode = mix(float(1), float(0.12), finish.z.mul(dirt.oneMinus())).mul(max(soot, hole).mul(0.6).oneMinus());
  // The open sky also lights what faces it, but nothing deep inside a gap.
  material.aoNode = sky.mul(0.94).add(0.06);

  // --- Lamps ------------------------------------------------------------------------------------------------------
  const power = shining(car, lamp).mul(working(car));
  const tone = select(slot.lessThan(SLOTS.indexOf('red') - 0.5), vec3(1, 0.93, 0.8), select(slot.lessThan(SLOTS.indexOf('red') + 0.5), vec3(1, 0.012, 0.006), select(slot.lessThan(SLOTS.indexOf('amber') + 0.5), vec3(1, 0.32, 0.02), mix(vec3(1, 0.93, 0.8), vec3(0.015, 0.11, 1), slotIs(slot, 'beacon'))))) as Vec3;
  const indicating = step(4.5, lamp).mul(step(lamp, 6.5));
  const ribbed = fract(place.x.div(0.012)).sub(0.5).abs().mul(visible(place.x, 0.008)).mul(0.8).add(0.7);
  const dial = isGauge.mul(fract(car.signals.z));
  const needles = smoothstep(0.42, 0.5, abs(fract(place.x.div(0.018)).sub(0.5))).mul(0.25);
  // Mirrors behind a headlight gather its light where they face you. Bulbs and coloured lenses shine all over.
  const gathered = mix(float(1), facing.pow(3).mul(0.9).add(0.1), slotIs(slot, 'reflector'));
  material.emissiveNode = mix(tone, vec3(1, 0.32, 0.02), indicating).mul(power).mul(gathered).mul(mix(float(1), ribbed, isLens)).mul(letters.mul(isSign).oneMinus())
    .add(vec3(0.5, 0.75, 0.55).mul(dial).mul(needles.add(0.03))).add(vec3(1, 0.3, 0.015).mul(letters).mul(slotIs(slot, 'led')).mul(1.1));
  return material;
}

/** Glass adds what it reflects to what is behind it, and takes a little of that away. */
export function createGlass(textures: VehicleTextures, mesh: BatchedMesh, crush: CrushTexture): MeshPhysicalNodeMaterial {
  const car = readCar(textures);
  const shape = bendCar(mesh, crush, car);
  const data = attribute<'vec4'>('data', 'vec4');
  const slot = varying(data.x).mul(255);
  const isLens = slotIs(slot, 'lens');
  const { place, seed } = unroll();
  const shift = car.rest.y.mul(17.3);
  const drops = trickles(place, seed.add(car.rest.y).mul(3).fract());
  const outside = inRain();
  const wiped = isLens.oneMinus();
  const blotch = texture(textures.dirt, place.mul(0.9).add(shift));
  const film = car.signals.w.mul(blotch.r.mul(0.07).add(blotch.b.mul(0.05)).add(smoothstep(0.35, 0, positionGeometry.y.sub(0.55)).mul(0.12))).mul(rainState.wetness.mul(0.7).oneMinus());
  const water = drops.water.mul(outside);

  const material = new VehicleMaterial({ name: 'vehicle-glass', transparent: true });
  material.positionNode = shape.position;
  material.movedNode = shape.moved;
  // It writes its depth, as few see-through things do. The picture's ambient occlusion compares depth with normals, and
  // would otherwise put this normal on the seats behind it, which covers them in specks.
  material.blending = CustomBlending;
  material.blendEquation = AddEquation;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  const facing = max(dot(normalView, positionViewDirection), 0.02);
  const at = attribute<'vec2'>('uv', 'vec2');
  // Two surfaces reflect, and tinted glass swallows about a third.
  const fresnel = facing.oneMinus().pow(5).mul(0.9).add(0.06);
  const tint = mix(float(0.34), float(0.05), isLens);
  // Added as it is, so it is already multiplied by how much it covers.
  const surface = bent(shape.normal, place, drops.slope.mul(outside).mul(1.2));
  // --- Damage -----------------------------------------------------------------------------------------------------
  // `uv` is the place in the window, from -1 to 1. Each window is whole, cracked or gone: a digit from 0 to 2.
  const pane = floor(data.w.mul(255).add(0.5));
  const state = varying(floor(mod(car.wear.x.div(pow(float(3), pane)).add(0.001), 3))).mul(slotIs(slot, 'glass')).toVar();
  const turned = at.mul(vec2(0.5, 0.42)).add(vec2(car.rest.y.sub(0.5).mul(0.3), 0.08)).add(0.5);
  const crack = texture(textures.cracks, turned);
  const cracked = step(0.5, state).mul(crack.r).mul(0.85);
  // Of a broken window only the splinters in the frame are left.
  const splinters = smoothstep(0.8, 0.83, max(abs(at.x), abs(at.y)).add(crack.g.sub(0.5).mul(0.34)));
  const broken = working(car).oneMinus().mul(isLens);
  const left = mix(float(1), splinters, step(1.5, state)).mul(broken.mul(step(0.35, crack.g)).oneMinus());
  const smoked = car.wear.w;
  material.maskNode = left.greaterThan(0.5);
  const milk = cracked.add(broken.mul(crack.r).mul(0.8));
  material.colorNode = vec4(vec3(0.2, 0.19, 0.17).mul(film).add(vec3(0.0015, 0.003, 0.0025).mul(wiped)).add(vec3(0.3, 0.33, 0.33).mul(milk)).mul(smoked.oneMinus()), 1);
  material.opacityNode = max(max(tint.add(film), fresnel).add(water.mul(0.12)).add(milk.mul(0.7)), smoked.mul(0.9)).clamp(0, 1);
  material.specularIntensityNode = openness(surface).mul(smoked.mul(0.7).oneMinus());
  material.roughnessNode = float(0.035).add(film.mul(1.2));
  material.metalnessNode = float(0);
  material.ior = 1.7;
  material.normalNode = surface;
  return material;
}

/**
 * Darkens the road under a car, which sees little of the sky. `uv` is metres from the edge of the car, inwards.
 *
 * The road has to stay the road for the steps after this one. If the sheet wrote its own depth and moved with the car,
 * the upscaler would drag the road along with it: a rough patch that follows the car, with a dark line around it.
 */
export function createShade(): MeshStandardNodeMaterial {
  const material = new VehicleShade({ name: 'vehicle-shade', transparent: true, depthWrite: false });
  material.movedNode = vec3(0);
  const at = attribute<'vec2'>('uv', 'vec2');
  // Softer at both ends: the road that a fast car leaves behind brightens over a few frames, and not at once.
  const shade = smoothstep(-0.32, 0.3, at.x).mul(smoothstep(-0.32, 0.5, at.y)).mul(0.86);
  // It is flat and the ground is not, so on kerbs and crests some of it is below. It counts as `ABOVE` higher than it is,
  // at the same place on the screen, or it would end there in a hard line.
  const share = float(ABOVE).div(max(cameraPosition.y.sub(positionLocal.y), 0.01)).min(0.1);
  const flat = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(positionLocal, 1)).toVar();
  const raised = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(mix(positionLocal, cameraPosition, share), 1)).toVar();
  material.vertexNode = vec4(flat.xy, raised.z.div(raised.w).mul(flat.w), flat.w);
  material.maskNode = shade.greaterThan(0.004);
  // Lit like a road, because the picture asks how much of the light here comes straight from the sun. Only black is drawn.
  material.colorNode = vec3(ROAD);
  material.roughnessNode = mix(float(0.9), float(WET_ROAD), rainState.wetness);
  material.outputNode = vec4(0, 0, 0, shade);
  material.mrtNode = mrt({ normal: vec4(0) });
  return material;
}

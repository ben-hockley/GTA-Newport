/**
 * Draws all vehicles with two batches: what is solid, and glass. Every car owns the same 17 places in both, one for
 * each part that moves by itself. A closed car is drawn as its whole body, a steering wheel and four wheels.
 * A third batch holds the shade on the road, one for each car.
 */
import { BatchedMesh, Box3, type BufferGeometry, Color, DataTexture, FloatType, Group, type Material, Matrix4, MeshBasicNodeMaterial, NearestFilter, Object3D, type PerspectiveCamera, Quaternion, RGBAFormat, Vector3 } from 'three/webgpu';
import type { Vehicle } from '../../engine/vehicles.ts';
import { CrushTexture } from './bent.ts';
import { chance, choosePaint, isModel, type Look, LOOKS, LOOSE, type LoosePart, type ModelName, OPENING, type OpeningPart, type Pane, PANES } from './catalogue.ts';
import type { Crush } from './crush.ts';
import { BLOCK, CAR_ROWS, createBody, createGlass, createShade, FIRST_WHEEL, ROW, STEER, type VehicleTextures } from './material.ts';
import { jointMatrix } from './joints.ts';
import { type Level, LEVELS, OPENING_LEVELS, type Piece, shadeOf } from './model.ts';
import { createCracks, createDirt, createFlakes } from './patterns.ts';
import { createPlates, plateOf } from './plates.ts';

export const MAX_CARS = 128;
const [BODY, FIRST_PART] = [0, 1];
/** Metres that the shade floats above the road, so that they do not fight over the same pixels. */
const LIFT = 0.022;
/** After the lines on the road, which it darkens too, and before all glass. */
const SHADE_ORDER = -1;
/** Metres at which the next level of detail starts, for a field of view of 60 degrees. */
export const DISTANCES: readonly number[] = [12, 34, 95];
/** Nothing changes level until it is this much past the border, so that it cannot flicker between two. */
const STICKY = 0.06;

/** What `BatchedMesh` keeps for sorting. */
interface DrawItem {
  start: number;
  z: number;
}
/** Equal shapes next to each other become one draw call. */
const byShape = (list: DrawItem[]): void => { list.sort((a, b) => a.start - b.start || a.z - b.z); };
const farFirst = (list: DrawItem[]): void => { list.sort((a, b) => b.z - a.z); };

/** Numbers of the geometries of a part in the two batches, or -1. */
type Ids = readonly [solid: number, glass: number];
type LevelIds = ReadonlyMap<string, Ids>;

/** How a vehicle looks. Anything may be changed at any time. */
export interface VehicleLook {
  readonly paint: Color;
  /** 0 is a plain colour and 1 a metallic one. */
  metallic: number;
  /** 0 is freshly washed, 0.35 is usual and 1 has not been washed for months. */
  dirt: number;
  /** 0 is shut and 1 wide open. Parts that the model does not have are left out of the picture. */
  readonly open: Record<OpeningPart, number>;
  /** Doors whose window is gone. From far away it does not show. */
  readonly smashed: Partial<Record<OpeningPart, boolean>>;
  readonly damage: Damage;
}

/** What has happened to a car. As it is at first, nothing has. */
export interface Damage {
  /** Its dents. */
  crush: Crush | undefined;
  /** 0 is clean, and 1 burnt out. */
  soot: number;
  /** 1 is cracked and 2 gone. */
  panes: Readonly<Partial<Record<Pane, 0 | 1 | 2>>>;
  /** Lamps that are broken: front left, front right, rear left and rear right. */
  lamps: readonly boolean[];
  /** Tyres without air, in the order of the wheels. */
  flat: readonly boolean[];
  /** How far parts that do not shut any more have swung open by themselves, from 0 to 1. */
  swings: Readonly<Partial<Record<LoosePart, number | undefined>>>;
  /** Parts that have come off, and where they are in the world. Null if they have gone for good. */
  off: Readonly<Partial<Record<LoosePart, Matrix4 | null | undefined>>>;
}

const materialOf = ({ material }: BatchedMesh): Material => material;

class Drawn implements VehicleLook {
  readonly paint = new Color();
  metallic = 0;
  dirt = 0.35;
  readonly open: Record<OpeningPart, number>;
  readonly smashed: Partial<Record<OpeningPart, boolean>> = {};
  readonly damage: Damage = { crush: undefined, soot: 0, panes: {}, lamps: [false, false, false, false], flat: [false, false, false, false], swings: {}, off: {} };
  /** The dents that the graphics card knows. */
  crushed: Crush | undefined;
  crushVersion = -1;
  readonly vehicle: Vehicle;
  readonly slot: number;
  readonly model: ModelName;
  readonly look: Look;
  readonly seed: number;
  plate: number;
  /** Of its wheels. */
  readonly radius: number;
  /** Where it was drawn last, without scale. */
  readonly matrix = new Matrix4();
  level = -1;
  apart = false;
  /** A bit for each part that has come off, by 1 + its place in `LOOSE`, and the same again for those that are gone for good. */
  lost = 0;

  constructor(vehicle: Vehicle, model: ModelName, slot: number, number: number, radius: number) {
    this.vehicle = vehicle;
    this.model = model;
    this.radius = radius;
    this.slot = slot;
    this.look = LOOKS[model];
    const paint = choosePaint(this.look, number);
    this.paint.set(paint.colour);
    this.metallic = paint.metallic;
    this.seed = chance(number, 2);
    this.dirt = 0.12 + chance(number, 3) ** 2 * 0.7;
    this.plate = plateOf(number, this.look.plates);
    this.open = Object.fromEntries(OPENING.map((part) => [part, 0])) as Record<OpeningPart, number>;
  }

  /** Whether its parts have to be drawn one by one. */
  get isApart(): boolean {
    const { swings, off } = this.damage;
    for (const part of OPENING) if (this.open[part] > 0) return true;
    for (const part of LOOSE) if (off[part] !== undefined || (swings[part] ?? 0) > 0) return true;
    return false;
  }

  /** How far a part is open, whoever opened it. */
  opening(part: LoosePart): number {
    return Math.max(part in this.open ? this.open[part as OpeningPart] : 0, this.damage.swings[part] ?? 0);
  }
}

const [vector, right, up, back] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const feet = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const local = new Matrix4();
const world = new Matrix4();
const hub = new Vector3();
const shift = new Vector3();
const quaternion = new Quaternion();
const object = new Object3D();
const tilt = new Quaternion();
const BACK = new Vector3(0, 0, 1);
const FLIP = new Matrix4().makeRotationY(Math.PI);

/** The level of detail for this distance. `now` is the current one, or -1. */
export function chooseLevel(distance: number, now: number): number {
  let level = 0;
  while (level < LEVELS - 1) {
    const border = DISTANCES[level] ?? Infinity;
    if (distance < border * (now < 0 ? 1 : now > level ? 1 - STICKY : 1 + STICKY)) break;
    level++;
  }
  return level;
}

function createCarTexture(): DataTexture {
  const map = new DataTexture(new Float32Array(MAX_CARS * CAR_ROWS * 4), MAX_CARS, CAR_ROWS, RGBAFormat, FloatType);
  map.name = 'Cars';
  map.minFilter = map.magFilter = NearestFilter;
  return map;
}

export class VehicleRenderer {
  readonly object = new Group();
  readonly #textures: VehicleTextures;
  readonly #solid: BatchedMesh;
  readonly #glass: BatchedMesh;
  /** One for each car, by its slot. */
  readonly #shades: BatchedMesh;
  readonly #shadeIds = new Map<ModelName, number>();
  readonly #shapes = new Map<ModelName, readonly LevelIds[]>();
  readonly #radii = new Map<ModelName, number>();
  readonly #boxes = new Map<ModelName, Map<string, Box3>>();
  readonly #drawn = new Map<Vehicle, Drawn>();
  readonly #free: number[] = [];
  readonly #values: Float32Array;
  readonly #crush = new CrushTexture(MAX_CARS);
  #made = 0;

  constructor(models: ReadonlyMap<ModelName, readonly Level[]>) {
    this.object.name = 'vehicles';
    this.#textures = { cars: createCarTexture(), plates: createPlates(), flakes: createFlakes(), dirt: createDirt(), cracks: createCracks() };
    this.#values = this.#textures.cars.image.data as Float32Array;
    const pieces = [...models.values()].flatMap((levels) => levels.flatMap((level) => [...level.values()]));
    const batch = (kind: string, all: readonly BufferGeometry[], instances: number): BatchedMesh => {
      const vertices = all.reduce((sum, geometry) => sum + geometry.getAttribute('position').count, 0);
      const corners = all.reduce((sum, geometry) => sum + (geometry.getIndex()?.count ?? 0), 0);
      const mesh = new BatchedMesh(instances, vertices, corners, new MeshBasicNodeMaterial());
      mesh.name = `vehicles-${kind}`;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.object.add(mesh);
      return mesh;
    };
    const all = (kind: keyof Piece): BufferGeometry[] => pieces.flatMap((piece) => piece[kind] ?? []);
    [this.#solid, this.#glass] = [batch('solid', all('solid'), MAX_CARS * BLOCK), batch('glass', all('glass'), MAX_CARS * BLOCK)];
    // One shade does for all levels of detail.
    const outlines = new Map<ModelName, BufferGeometry>();
    for (const [model, [closest]] of models) {
      const whole = closest?.get('whole')?.solid;
      if (whole) outlines.set(model, shadeOf(whole));
    }
    this.#shades = batch('shade', [...outlines.values()], MAX_CARS);
    this.#shades.renderOrder = SHADE_ORDER;
    this.#shades.setCustomSort(byShape);
    for (const [model, outline] of outlines) {
      this.#shadeIds.set(model, this.#shades.addGeometry(outline));
      outline.dispose();
    }
    this.#solid.castShadow = true;
    this.#solid.setCustomSort(byShape);
    this.#glass.setCustomSort(farFirst);

    for (const [model, levels] of models) {
      const wheel = levels[0]?.get('wheel')?.solid;
      wheel?.computeBoundingBox();
      this.#radii.set(model, wheel?.boundingBox?.max.y ?? 0);
      const boxes = new Map<string, Box3>();
      for (const [name, { solid }] of levels[0] ?? []) {
        solid?.computeBoundingBox();
        if (solid?.boundingBox) boxes.set(name, solid.boundingBox.clone());
      }
      // A few long triangles of the bumpers reach far up the wings.
      for (const [name, outline] of Object.entries(LOOKS[model].bumpers)) {
        const box = boxes.get(name);
        const [along, up] = [outline.map(([z]) => z), outline.map(([, y]) => y)];
        box?.intersect(new Box3(new Vector3(-Infinity, Math.min(...up), Math.min(...along)), new Vector3(Infinity, Math.max(...up), Math.max(...along))));
      }
      this.#boxes.set(model, boxes);
      this.#shapes.set(model, levels.map((level) => new Map([...level].map(([name, { solid, glass }]): [string, Ids] =>
        [name, [solid ? this.#solid.addGeometry(solid) : -1, glass ? this.#glass.addGeometry(glass) : -1]]))));
    }
    for (const level of pieces) for (const geometry of [level.solid, level.glass]) geometry?.dispose();
    this.#solid.material = createBody(this.#textures, this.#solid, this.#crush);
    this.#glass.material = createGlass(this.#textures, this.#glass, this.#crush);
    for (const mesh of [this.#solid, this.#glass]) {
      for (let i = 0; i < MAX_CARS * BLOCK; i++) mesh.setVisibleAt(mesh.addInstance(0), false);
    }
    this.#shades.material = createShade();
    for (let i = 0; i < MAX_CARS; i++) this.#shades.setVisibleAt(this.#shades.addInstance(0), false);
    for (let i = MAX_CARS - 1; i >= 0; i--) this.#free.push(i);
  }

  /** Undefined if there is no model for it, or no room. */
  add(vehicle: Vehicle): VehicleLook | undefined {
    if (!isModel(vehicle.model)) return undefined;
    const slot = this.#free.pop();
    if (slot === undefined) return undefined;
    const drawn = new Drawn(vehicle, vehicle.model, slot, this.#made++, this.#radii.get(vehicle.model) ?? 0.3);
    // A trailer has the number and the colour of what pulls it.
    const lorry = vehicle.pulledBy && this.#drawn.get(vehicle.pulledBy);
    if (lorry) {
      drawn.plate = lorry.plate;
      drawn.paint.copy(lorry.paint);
    }
    this.#shades.setGeometryIdAt(slot, this.#shadeIds.get(vehicle.model) ?? 0);
    this.#drawn.set(vehicle, drawn);
    return drawn;
  }

  remove(vehicle: Vehicle): void {
    const drawn = this.#drawn.get(vehicle);
    if (!drawn) return;
    this.#drawn.delete(vehicle);
    this.#free.push(drawn.slot);
    for (let i = 0; i < BLOCK; i++) this.#hide(drawn.slot * BLOCK + i);
    this.#shades.setVisibleAt(drawn.slot, false);
  }

  of(vehicle: Vehicle): VehicleLook | undefined {
    return this.#drawn.get(vehicle);
  }

  /** The size and place of a part on the car. */
  boxOf({ model }: Vehicle, part: LoosePart): Box3 | undefined {
    return isModel(model) ? this.#boxes.get(model)?.get(part) : undefined;
  }

  /** Where a vehicle was drawn last. */
  matrixOf(vehicle: Vehicle): Matrix4 | undefined {
    return this.#drawn.get(vehicle)?.matrix;
  }

  /** `time` is in seconds, for the indicators. */
  update(camera: PerspectiveCamera, alpha: number, time: number): void {
    const zoom = Math.tan((camera.fov * Math.PI) / 360) / Math.tan(Math.PI / 6);
    for (const drawn of this.#drawn.values()) this.#place(drawn, camera, zoom, alpha, time);
    this.#textures.cars.needsUpdate = true;
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const mesh of [this.#solid, this.#glass, this.#shades]) {
      materialOf(mesh).dispose();
      mesh.dispose();
    }
    for (const map of Object.values(this.#textures) as DataTexture[]) map.dispose();
    this.#crush.map.dispose();
  }

  #place(drawn: Drawn, camera: PerspectiveCamera, zoom: number, alpha: number, time: number): void {
    const { vehicle, matrix, look } = drawn;
    vehicle.applyBody(object, alpha);
    matrix.compose(object.position, object.quaternion, object.scale.set(1, 1, 1));
    const level = chooseLevel(object.position.distanceTo(camera.position) * zoom, drawn.level);
    const apart = level < OPENING_LEVELS && drawn.isApart;
    const shapes = this.#shapes.get(drawn.model)?.[level];
    if (!shapes) return;
    const lost = this.#lostParts(drawn);
    const changed = level !== drawn.level || apart !== drawn.apart || lost !== drawn.lost;
    drawn.lost = lost;
    drawn.level = level;
    drawn.apart = apart;

    const first = drawn.slot * BLOCK;
    this.#show(first + BODY, shapes.get(apart ? 'body' : 'whole'), matrix, changed);
    if (apart || changed || drawn.isApart) {
      const { off } = drawn.damage;
      for (let i = 0; i < LOOSE.length; i++) {
        const part = LOOSE[i] ?? 'bonnet';
        const joint = part in look.joints ? look.joints[part as OpeningPart] : undefined;
        const place = off[part];
        // What has come off is drawn by itself, even where the rest of the car is in one piece.
        const from = place ? this.#shapes.get(drawn.model)?.[Math.min(level, OPENING_LEVELS - 1)] : shapes;
        const shape = place !== null && (apart || place) ? from?.get(part) : undefined;
        if (place) world.copy(place);
        else if (shape && joint) world.multiplyMatrices(matrix, jointMatrix(joint, drawn.opening(part), part.endsWith('right'), local));
        else world.copy(matrix);
        this.#show(first + FIRST_PART + i, shape, world, changed);
      }
    }
    const steer = shapes.get('steer');
    if (steer) {
      const { at, tilt, ratio } = look.steering;
      // About the column, which leans back towards the driver.
      const lean = (tilt * Math.PI) / 180;
      vector.set(0, Math.sin(lean), Math.cos(lean));
      local.makeRotationAxis(vector, -(vehicle.wheels[0]?.steer ?? 0) * ratio);
      vector.set(at.x, at.y, at.z).applyMatrix4(local);
      local.setPosition(at.x - vector.x, at.y - vector.y, at.z - vector.z);
      world.multiplyMatrices(matrix, local);
    }
    this.#show(first + STEER, steer, world, changed);
    const wheel = shapes.get('wheel');
    for (let i = 0; i < 4; i++) {
      vehicle.applyWheel(i, object, alpha);
      this.#bendAxle(drawn, i, object);
      local.compose(object.position, quaternion.copy(object.quaternion), object.scale);
      // The model is a right wheel. On the left its outside has to face the other way.
      if (i % 2 === 0) local.multiply(FLIP);
      // The two of an axle of a motorbike are the same one.
      this.#show(first + FIRST_WHEEL + i, look.bars && i % 2 === 0 ? undefined : wheel, world.multiplyMatrices(matrix, local), changed);
      // Where the tyre stands, on the car.
      feet[i]?.copy(object.position).setY(object.position.y - drawn.radius);
    }
    this.#shade(drawn);
    this.#describe(drawn, time);
  }

  /** A wheel goes some of the way that the metal around it has gone, and leans. */
  #bendAxle({ damage: { crush } }: Drawn, i: number, { position, quaternion: turn }: Object3D): void {
    if (!crush || crush.whole) return;
    crush.at(hub.copy(position), shift);
    position.x += shift.x * 0.5;
    position.z += shift.z * 0.4;
    const side = i % 2 === 0 ? -1 : 1;
    const lean = Math.min(0.24, Math.hypot(shift.x, shift.z) * 0.9);
    turn.premultiply(tilt.setFromAxisAngle(BACK, lean * side));
  }

  #lostParts({ damage: { off } }: Drawn): number {
    let bits = 0;
    for (let i = 0; i < LOOSE.length; i++) {
      const place = off[LOOSE[i] ?? 'bonnet'];
      if (place !== undefined) bits |= 2 << i;
      if (place === null) bits |= 2 << (i + LOOSE.length);
    }
    return bits;
  }

  /** Lays the shade on the road, which is wherever the wheels stand. */
  #shade({ vehicle, slot, matrix, look }: Drawn): void {
    const [frontLeft, frontRight, rearLeft, rearRight] = feet;
    if (!frontLeft || !frontRight || !rearLeft || !rearRight) return;
    // A motorbike leans, and the road does not.
    if (look.bars) right.set(Math.cos(vehicle.lean), -Math.sin(vehicle.lean), 0);
    else right.addVectors(frontRight, rearRight).sub(frontLeft).sub(rearLeft).normalize();
    back.addVectors(rearLeft, rearRight).sub(frontLeft).sub(frontRight).normalize();
    up.crossVectors(back, right).normalize();
    vector.addVectors(frontLeft, frontRight).add(rearLeft).add(rearRight).multiplyScalar(0.25).addScaledVector(up, LIFT);
    // There is none in the air.
    let grounded = 0;
    for (const wheel of vehicle.wheels) if (wheel.grounded) grounded++;
    local.makeBasis(right, up, back).setPosition(vector);
    this.#shades.setVisibleAt(slot, grounded >= 2);
    if (grounded >= 2) this.#shades.setMatrixAt(slot, world.multiplyMatrices(matrix, local));
  }

  /** Writes what the shader has to know about the car. */
  #describe(drawn: Drawn, time: number): void {
    const { slot, vehicle, paint, metallic, dirt, plate, seed, damage, smashed } = drawn;
    const { head, brake, reverse, indicators } = vehicle.lights;
    // Bulbs take a moment to warm up and cool down.
    const beat = (time * 1.45 + seed) % 1;
    const flash = Math.min(1, Math.max(0, Math.min(beat * 14, (0.52 - beat) * 10 + 1))) * 1.3;
    const [left, right] = [indicators === 'left' || indicators === 'hazard', indicators === 'right' || indicators === 'hazard'];
    this.#write(slot, ROW.paint, paint.r, paint.g, paint.b, metallic);
    this.#write(slot, ROW.lamps, head ? 14 : 0, head ? 0.16 : 0, brake ? 0.62 : 0, reverse ? 1.6 : 0);
    // Two quick flashes on one side, then two on the other.
    const flicker = (time * 2.1 + seed) % 1;
    const lit = vehicle.lights.beacons && (flicker * 4) % 1 < 0.6;
    this.#write(slot, ROW.signals, left ? flash : 0, right ? flash : 0, (head ? 0.5 : 0) + (lit ? (flicker < 0.5 ? 2 : 4) : 0), dirt);
    let [glass, digit] = [0, 1];
    for (const pane of PANES) {
      // Someone may have broken the window of a front door to shoot out of it, or to get in.
      const gone = pane.startsWith('front-') && smashed[`door-${pane}` as OpeningPart] === true;
      glass += digit * (gone ? 2 : (damage.panes[pane] ?? 0));
      digit *= 3;
    }
    const bits = (list: readonly boolean[]): number => list.reduce((sum, on, i) => sum + (on ? 1 << i : 0), 0);
    this.#write(slot, ROW.rest, plate, seed, bits(damage.lamps), drawn.radius);
    this.#write(slot, ROW.wear, glass, drawn.lost & ((2 << LOOSE.length) - 1), bits(damage.flat), damage.soot);
    const { crush } = damage;
    const dented = crush && !crush.whole;
    if (dented && (crush !== drawn.crushed || crush.version !== drawn.crushVersion)) {
      drawn.crushed = crush;
      drawn.crushVersion = crush.version;
      this.#crush.write(slot, crush);
    }
    if (dented) this.#write(slot, ROW.box, crush.box.width / 2, crush.box.height, -crush.box.length / 2, crush.box.length);
    else this.#write(slot, ROW.box, 0, 1, 0, 1);
  }

  #write(slot: number, row: number, x: number, y: number, z: number, w: number): void {
    const at = (row * MAX_CARS + slot) * 4;
    this.#values[at] = x;
    this.#values[at + 1] = y;
    this.#values[at + 2] = z;
    this.#values[at + 3] = w;
  }

  /** `changed` says that the shape may differ from that of the last frame. */
  #show(instance: number, shape: Ids | undefined, matrix: Matrix4, changed: boolean): void {
    if (!shape) {
      if (changed) this.#hide(instance);
      return;
    }
    const [solid, glass] = shape;
    if (changed) {
      this.#solid.setVisibleAt(instance, solid >= 0);
      this.#glass.setVisibleAt(instance, glass >= 0);
      if (solid >= 0) this.#solid.setGeometryIdAt(instance, solid);
      if (glass >= 0) this.#glass.setGeometryIdAt(instance, glass);
    }
    if (solid >= 0) this.#solid.setMatrixAt(instance, matrix);
    if (glass >= 0) this.#glass.setMatrixAt(instance, matrix);
  }

  #hide(instance: number): void {
    this.#solid.setVisibleAt(instance, false);
    this.#glass.setVisibleAt(instance, false);
  }
}

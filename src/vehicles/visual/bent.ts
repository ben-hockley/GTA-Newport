/**
 * Moves the vertices of damaged cars, for both of their materials: the metal by the grid of `crush.ts`, and tyres
 * without air by the weight on them. The batch has moved each part to its place before this, so the way that a dent goes
 * has to be turned along with the part.
 */
import { batchIndirectIndex, cameraViewMatrix, float, Fn, If, int, ivec2, mat3, mat4, max, normalGeometry, positionGeometry, positionPrevious, select, texture3D, textureLoad, varying, vec3, vec4 } from 'three/tsl';
import { type BatchedMesh, ClampToEdgeWrapping, Data3DTexture, type DataTexture, DataUtils, HalfFloatType, LinearFilter, type Node, RGBAFormat } from 'three/webgpu';
import { CHANNELS, type Crush, GRID, POINTS } from './crush.ts';

type Float = Node<'float'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;

/** How high the middle of a wheel stands without air, as a share of its radius. */
export const FLAT = 0.8;

/** The grids of all cars, one behind the other. */
export class CrushTexture {
  readonly map: Data3DTexture;
  readonly #values: Uint16Array;
  readonly #cars: number;

  constructor(cars: number) {
    this.#cars = cars;
    this.#values = new Uint16Array(cars * POINTS * CHANNELS);
    const map = new Data3DTexture(this.#values, GRID.x, GRID.y, GRID.z * cars);
    map.name = 'Dents';
    map.format = RGBAFormat;
    map.type = HalfFloatType;
    map.minFilter = map.magFilter = LinearFilter;
    map.wrapS = map.wrapT = map.wrapR = ClampToEdgeWrapping;
    map.needsUpdate = true;
    this.map = map;
  }

  write(slot: number, { values }: Crush): void {
    const start = slot * POINTS * CHANNELS;
    for (let i = 0; i < values.length; i++) this.#values[start + i] = DataUtils.toHalfFloat(values[i] ?? 0);
    this.map.needsUpdate = true;
  }

  /** `box` is half the width, the height, the front end and the length of the car. The last number is the creases. */
  read(slot: Float, box: Vec4, place: Vec3): Vec4 {
    const across = place.x.div(box.x).mul(0.5).add(0.5).clamp(0, 1).mul(GRID.x - 1).add(0.5).div(GRID.x);
    const up = place.y.div(box.y).clamp(0, 1).mul(GRID.y - 1).add(0.5).div(GRID.y);
    const along = place.z.sub(box.z).div(box.w).clamp(0, 1).mul(GRID.z - 1).add(0.5).add(slot.mul(GRID.z)).div(GRID.z * this.#cars);
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    return texture3D(this.map, vec3(across, up, along)).level(float(0));
  }
}

export interface Bent {
  readonly position: Vec3;
  /** Since the last frame, for `src/render/pipeline/velocity.ts`. */
  readonly moved: Vec3;
  /** As the camera sees it, for the fragment shader. */
  readonly normal: Vec3;
  /** From 0 to 1, for the fragment shader. */
  readonly crease: Float;
}

interface BentCar {
  /** Its number, that of the part, and `box`, whose first number is 0 for a car without dents. */
  readonly slot: Float;
  readonly part: Float;
  readonly box: Vec4;
  /** 1 for a wheel without air, and the radius of the wheels. */
  readonly flat: Float;
  readonly radius: Float;
}

/** Metres between the places that are compared to find out how a surface has turned. */
const APART = 0.13;

export function bend(mesh: BatchedMesh, crush: CrushTexture, { slot, part, box, flat, radius }: BentCar, steer: number): Bent {
  // three reads the same picture to place the part, but keeps what it finds to itself.
  const matrices = (mesh as unknown as { readonly _matricesTexture: DataTexture })._matricesTexture;
  const at = int(batchIndirectIndex as unknown as Node<'uint'>).mul(4);
  const across = matrices.image.width;
  const column = (i: number): Vec4 => textureLoad(matrices, ivec2(at.mod(across).add(i), at.div(across)));
  const matrix = mat4(column(0), column(1), column(2), column(3));
  const turn = mat3(matrix);
  const dented = box.x.greaterThan(0).and(part.lessThan(steer));

  const position = Fn(() => {
    const place = vec3(positionGeometry).toVar();
    If(dented, () => { place.addAssign(crush.read(slot, box, positionGeometry).xyz); });
    const world = matrix.mul(vec4(place, 1)).xyz.toVar();
    If(flat.greaterThan(0.5), () => {
      const middle = column(3).xyz;
      // The rubber lies on the road, and bulges to the sides just above it.
      const low = middle.y.sub(radius.mul(FLAT));
      const under = max(low.sub(world.y), 0);
      world.y.assign(max(world.y, low));
      world.assign(world.add(turn.mul(vec3(positionGeometry.x.sign(), 0, 0)).mul(under.mul(0.5))));
    });
    return world;
  })() as Vec3;

  const normal = Fn(() => {
    const facing = vec3(normalGeometry).toVar();
    If(dented, () => {
      const here = crush.read(slot, box, positionGeometry).xyz.toVar();
      const slope = (x: number, y: number, z: number): Float => crush.read(slot, box, positionGeometry.add(vec3(x, y, z).mul(APART))).xyz.sub(here).div(APART).dot(normalGeometry);
      facing.subAssign(vec3(slope(1, 0, 0), slope(0, 1, 0), slope(0, 0, 1)));
    });
    return cameraViewMatrix.mul(vec4(turn.mul(facing.normalize()), 0)).xyz;
  })() as Vec3;

  return {
    position,
    moved: matrix.mul(vec4(positionGeometry, 1)).xyz.sub(positionPrevious),
    normal: varying(normal).normalize(),
    crease: varying(select(dented, crush.read(slot, box, positionGeometry).w, float(0)) as Float),
  };
}

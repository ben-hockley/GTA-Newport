import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  type MeshStandardNodeMaterial,
  type PerspectiveCamera,
  RedFormat,
  RGBAFormat,
  UnsignedByteType,
} from 'three/webgpu';
import { attribute, float, ivec2, normalize, normalWorldGeometry, positionWorld, texture, textureLoad, vec2, vec3 } from 'three/tsl';
import { NEAR, type TerrainData } from './format.ts';
import { createGroundMaterial, type GroundTextures } from './ground-material.ts';
import type { HeightField } from './heights.ts';
import { CHUNK_CELLS, ChunkSelector, STRIDE } from './lod.ts';
import type { Terrain } from './load.ts';

/**
 * A flat square of `cells` by `cells`, with a skirt that hangs from its edge. Positions count
 * samples of the full grid; y is 1 at the bottom of the skirt and 0 elsewhere.
 */
export function createPatch(cells: number): { positions: Float32Array; index: Uint16Array } {
  const step = CHUNK_CELLS / cells;
  const side = cells + 1;
  const positions: number[] = [];
  const index: number[] = [];
  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) positions.push(column * step, 0, row * step);
  }
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const nw = row * side + column;
      const sw = nw + side;
      // Cut from north-east to south-west, as in `HeightField` and Rapier.
      index.push(nw, sw, nw + 1, nw + 1, sw, sw + 1);
    }
  }
  // Once around the edge, with the outside on the right.
  const rim = [
    ...Array.from({ length: cells }, (_, i) => i),
    ...Array.from({ length: cells }, (_, i) => i * side + cells),
    ...Array.from({ length: cells }, (_, i) => cells * side + cells - i),
    ...Array.from({ length: cells }, (_, i) => (cells - i) * side),
  ];
  const first = positions.length / 3;
  for (const vertex of rim) positions.push(positions[vertex * 3] ?? 0, 1, positions[vertex * 3 + 2] ?? 0);
  rim.forEach((vertex, i) => {
    const next = (i + 1) % rim.length;
    const after = rim[next] ?? 0;
    index.push(vertex, after, first + i, after, first + next, first + i);
  });
  return { positions: Float32Array.from(positions), index: Uint16Array.from(index) };
}

function heightTexture({ values, shape }: HeightField): DataTexture {
  const map = new DataTexture(values, shape.columns, shape.rows, RedFormat, FloatType);
  map.needsUpdate = true;
  return map;
}

/** Red and green: the normal's x and z. Blue: river mud. Alpha: built-up ground. */
function surfaceTexture(field: HeightField, cover: TerrainData['cover']): DataTexture {
  const { columns, rows, step } = field.shape;
  const pixels = new Uint8Array(columns * rows * 4);
  for (let row = 0, i = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++, i++) {
      const x = field.sample(column - 1, row) - field.sample(column + 1, row);
      const z = field.sample(column, row - 1) - field.sample(column, row + 1);
      const length = Math.hypot(x, 2 * step, z);
      pixels[i * 4] = Math.round((x / length) * 127 + 128);
      pixels[i * 4 + 1] = Math.round((z / length) * 127 + 128);
      pixels[i * 4 + 2] = cover.mud[i] ?? 0;
      pixels[i * 4 + 3] = cover.urban[i] ?? 0;
    }
  }
  const map = new DataTexture(pixels, columns, rows, RGBAFormat, UnsignedByteType);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

/** The hills beyond the map, with a hole where the near ground is. */
export function createBackdrop({ values, shape }: HeightField): BufferGeometry {
  const { columns, rows, step, minX, minZ } = shape;
  const positions = new Float32Array(columns * rows * 3);
  const index: number[] = [];
  const west = (NEAR.minX - minX) / step;
  const north = (NEAR.minZ - minZ) / step;
  const east = west + ((NEAR.columns - 1) * NEAR.step) / step;
  const south = north + ((NEAR.rows - 1) * NEAR.step) / step;
  for (let row = 0, i = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++, i++) {
      positions.set([minX + column * step, values[i] ?? 0, minZ + row * step], i * 3);
      if (column === columns - 1 || row === rows - 1) continue;
      if (column >= west && column < east && row >= north && row < south) continue;
      index.push(i, i + columns, i + 1, i + 1, i + columns, i + columns + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Draws the ground: one draw call for each level of detail and one for the backdrop. */
export class GroundMesh {
  readonly object = new Group();
  readonly #selector: ChunkSelector;
  readonly #levels: { mesh: Mesh; geometry: InstancedBufferGeometry; chunks: InstancedBufferAttribute }[];
  readonly #owned: { dispose(): void }[] = [];

  constructor(terrain: Terrain, textures: GroundTextures) {
    const { near, far, cover } = terrain;
    this.object.name = 'terrain';
    this.#selector = new ChunkSelector(near);
    const heights = heightTexture(near);
    const surface = surfaceTexture(near, cover);
    const material = this.#nearMaterial(heights, surface, textures);
    this.#owned.push(heights, surface, material);

    this.#levels = this.#selector.lists.map(({ data }, level) => {
      const patch = createPatch(CHUNK_CELLS >> level);
      const geometry = new InstancedBufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(patch.positions, 3));
      geometry.setIndex(new BufferAttribute(patch.index, 1));
      const chunks = new InstancedBufferAttribute(data, STRIDE);
      chunks.setUsage(DynamicDrawUsage);
      geometry.setAttribute('chunk', chunks);
      geometry.instanceCount = 0;
      const mesh = new Mesh(geometry, material);
      mesh.name = `terrain-lod${String(level)}`;
      // The chunks are chosen one by one instead.
      mesh.frustumCulled = false;
      this.#add(mesh);
      return { mesh, geometry, chunks };
    });

    const backdropMaterial = createGroundMaterial(textures, {
      normal: normalize(normalWorldGeometry),
      mud: positionWorld.y.lessThan(-2.2).select(float(1), float(0)),
      urban: float(0),
      distant: true,
    });
    const backdrop = new Mesh(createBackdrop(far), backdropMaterial);
    backdrop.name = 'terrain-backdrop';
    this.#owned.push(backdropMaterial);
    this.#add(backdrop);
  }

  /** Chooses the chunks for this frame. Call when the camera has stopped moving. */
  update(camera: PerspectiveCamera): void {
    camera.updateMatrixWorld();
    this.#selector.select(camera);
    this.#levels.forEach(({ mesh, geometry, chunks }, level) => {
      const count = this.#selector.lists[level]?.count ?? 0;
      mesh.visible = count > 0;
      geometry.instanceCount = count;
      if (count === 0) return;
      chunks.clearUpdateRanges();
      chunks.addUpdateRange(0, count * STRIDE);
      chunks.needsUpdate = true;
    });
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const item of this.#owned) item.dispose();
  }

  #add(mesh: Mesh): void {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.object.add(mesh);
    this.#owned.push(mesh.geometry);
  }

  #nearMaterial(heights: DataTexture, surface: DataTexture, textures: GroundTextures): MeshStandardNodeMaterial {
    const { minX, minZ, step, columns, rows } = NEAR;
    const vertex = attribute<'vec3'>('position');
    const chunk = attribute<'vec3'>('chunk');
    const sample = vertex.xz.add(chunk.xy);
    const height = textureLoad(heights, ivec2(sample)).x;

    const uv = positionWorld.xz.sub(vec2(minX, minZ)).div(step).add(0.5).div(vec2(columns, rows));
    const texel = texture(surface, uv);
    const flat = texel.xy.mul(255).sub(128).div(127);
    const up = flat.dot(flat).oneMinus().max(0.01).sqrt();
    const material = createGroundMaterial(textures, {
      normal: normalize(vec3(flat.x, up, flat.y)),
      mud: texel.z,
      urban: texel.w,
    });
    material.positionNode = vec3(
      sample.x.mul(step).add(minX),
      height.sub(vertex.y.mul(chunk.z)),
      sample.y.mul(step).add(minZ),
    );
    return material;
  }
}


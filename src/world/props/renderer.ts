/** Draws a `PropField`: one draw call for solid parts, one for glass and one for plants, twice over. */
import {
  Float32BufferAttribute,
  Group,
  InstancedBufferGeometry,
  LinearMipmapLinearFilter,
  type Material,
  Mesh,
  OrthographicCamera,
  type PerspectiveCamera,
  RenderTarget,
  Scene,
  SRGBColorSpace,
  StorageBufferAttribute,
  Color,
  type WebGPURenderer,
} from 'three/webgpu';
import { type DrawList, OBJECT_FLOATS, type PropField } from './field.ts';
import { propNumber } from './catalogue.ts';
import { CLUSTER_INDICES, LAYERS, type PropMeshes, rangeAt } from './library.ts';
import {
  createGlassMaterial,
  createPlantMaterial,
  createPortraitMaterial,
  createSolidMaterial,
  IMPOSTOR_VIEWS,
  type PropBuffers,
  type PropTextures,
} from './material.ts';
import { frameOf, PICTURE, type TreeName, TREES } from './models/plants.ts';

/** Where trees stand to have their pictures taken: far from the town. */
const AWAY = -5000;

/** Most clusters in one draw call. */
const ROOM = { solid: 24_000, glass: 1_000, plant: 24_000 } as const;

/** One draw call: a list of which cluster to draw for which prop. */
class Batch {
  readonly mesh: Mesh;
  readonly stream: StorageBufferAttribute;
  readonly #entries: Uint32Array<ArrayBuffer>;
  readonly #geometry: InstancedBufferGeometry;
  #count = 0;

  constructor(room: number, createMaterial: (stream: StorageBufferAttribute) => Material) {
    this.#entries = new Uint32Array(room * 2);
    this.stream = new StorageBufferAttribute(this.#entries, 2);
    // The shader never reads these positions. They only say how many vertices an instance has.
    this.#geometry = new InstancedBufferGeometry();
    this.#geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(CLUSTER_INDICES * 3), 3));
    this.#geometry.instanceCount = 0;
    this.mesh = new Mesh(this.#geometry, createMaterial(this.stream));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  start(): void {
    this.#count = 0;
  }

  add(slot: number, first: number, clusters: number): void {
    const entries = this.#entries;
    // Too full: something is left out for a frame rather than stopping the game.
    if ((this.#count + clusters) * 2 > entries.length) return;
    for (let i = 0; i < clusters; i++) {
      const at = this.#count++ * 2;
      entries[at] = slot;
      entries[at + 1] = first + i;
    }
  }

  finish(): void {
    this.#geometry.instanceCount = this.#count;
    this.mesh.visible = this.#count > 0;
    if (this.#count === 0) return;
    this.stream.clearUpdateRanges();
    this.stream.addUpdateRange(0, this.#count * 2);
    this.stream.needsUpdate = true;
  }

  dispose(): void {
    this.#geometry.dispose();
    (this.mesh.material as Material).dispose();
  }
}

/** Takes the pictures of far trees: each species from eight sides. */
function takePictures(renderer: WebGPURenderer, field: PropField, meshes: PropMeshes, buffers: PropBuffers, textures: PropTextures): RenderTarget {
  const target = new RenderTarget(PICTURE.width * IMPOSTOR_VIEWS, PICTURE.height * PICTURE.rows, {
    colorSpace: SRGBColorSpace,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    anisotropy: 4,
  });
  const scene = new Scene();
  const batch = new Batch(256, (stream) => createPortraitMaterial(buffers, stream, textures));
  scene.add(batch.mesh);
  const names = Object.keys(TREES) as TreeName[];
  const group = field.add(names.map((prop) => ({ prop, x: AWAY, y: -1000, z: 0, turn: 0 })));
  buffers.objects.needsUpdate = true;

  const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear };
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(target);
  renderer.autoClear = false;
  renderer.clear();
  const viewport = target.viewport.clone();
  names.forEach((name, line) => {
    const { half, height } = frameOf(TREES[name]);
    const camera = new OrthographicCamera(-half, half, height / 2, -height / 2, 0.1, 100);
    batch.start();
    for (const layer of LAYERS.keys()) {
      const range = rangeAt(propNumber(name), 0, layer);
      batch.add(group[line] ?? 0, meshes.ranges[range] ?? 0, meshes.ranges[range + 1] ?? 0);
    }
    batch.finish();
    for (let view = 0; view < IMPOSTOR_VIEWS; view++) {
      const angle = (view / IMPOSTOR_VIEWS) * Math.PI * 2;
      camera.position.set(AWAY + Math.sin(angle) * 50, -1000 + height / 2, Math.cos(angle) * 50);
      camera.lookAt(AWAY, -1000 + height / 2, 0);
      target.viewport.set(view * PICTURE.width, line * PICTURE.height, PICTURE.width, PICTURE.height);
      renderer.render(scene, camera);
    }
  });
  target.viewport.copy(viewport);
  renderer.setRenderTarget(before.target);
  renderer.setClearColor(before.color, before.alpha);
  renderer.autoClear = before.auto;
  field.remove(group);
  batch.dispose();
  return target;
}

export class PropRenderer implements DrawList {
  readonly object = new Group();
  readonly #field: PropField;
  readonly #buffers: PropBuffers;
  readonly #pictures: RenderTarget;
  readonly #textures: PropTextures;
  /** By layer, near before far. */
  readonly #batches: Batch[] = [];

  constructor(renderer: WebGPURenderer, field: PropField, meshes: PropMeshes, textures: PropTextures) {
    this.#field = field;
    this.#textures = textures;
    const buffers = {
      vertices: new StorageBufferAttribute(meshes.vertices, 4),
      indices: new StorageBufferAttribute(meshes.indices, 1),
      objects: new StorageBufferAttribute(field.objects, 4),
    };
    this.#buffers = buffers;
    this.#pictures = takePictures(renderer, field, meshes, buffers, textures);
    this.object.name = 'props';
    for (const layer of LAYERS) {
      for (const near of [true, false]) {
        const batch = new Batch(ROOM[layer], (stream) =>
          layer === 'solid' ? createSolidMaterial(buffers, stream, textures)
          : layer === 'glass' ? createGlassMaterial(buffers, stream, textures)
          : createPlantMaterial(buffers, stream, textures, this.#pictures.texture));
        batch.mesh.name = `props-${layer}-${near ? 'near' : 'far'}`;
        batch.mesh.castShadow = near && layer !== 'glass';
        batch.mesh.receiveShadow = layer !== 'glass';
        // Rain falls through leaves: see `src/render/weather/shelter.ts`.
        batch.mesh.userData.leaky = layer === 'plant';
        if (layer === 'glass') batch.mesh.renderOrder = 5;
        this.#batches.push(batch);
        this.object.add(batch.mesh);
      }
    }
  }

  add(layer: number, near: boolean, slot: number, first: number, clusters: number): void {
    this.#batches[layer * 2 + (near ? 0 : 1)]?.add(slot, first, clusters);
  }

  /** Call once per frame, after the camera has moved. */
  update(camera: PerspectiveCamera, quality: number): void {
    const { changed } = this.#field;
    const { objects } = this.#buffers;
    if (changed.length > 0) {
      objects.clearUpdateRanges();
      // Many at once means something was loaded: send everything.
      if (changed.length < 400) for (const slot of changed) objects.addUpdateRange(slot * OBJECT_FLOATS, OBJECT_FLOATS);
      objects.needsUpdate = true;
      changed.length = 0;
    }
    for (const batch of this.#batches) batch.start();
    this.#field.collect(camera, quality, this);
    for (const batch of this.#batches) batch.finish();
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const batch of this.#batches) batch.dispose();
    this.#pictures.dispose();
    for (const texture of Object.values(this.#textures)) texture.dispose();
  }
}

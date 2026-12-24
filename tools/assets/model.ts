import { Logger, NodeIO, Primitive, Verbosity, type Document, type Mesh, type Node, type Scene } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import {
  clearNodeTransform,
  compactPrimitive,
  dedup,
  flatten,
  getBounds,
  join,
  listTextureSlots,
  meshopt,
  prune,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix4, Vector3 } from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { COLLIDER, lodName, type ModelEntry } from './schema.ts';
import { encodeImage, outputSize, type TextureUse } from './textures.ts';

/** Default share of the model's size that simplifying may move the surface by. */
const DEFAULT_ERROR = 0.05;
/** How much a change of normal or UV counts when simplifying, relative to a change of shape. */
const NORMAL_WEIGHT = 0.5;
const UV_WEIGHT = 1;

const quiet = new Logger(Verbosity.WARN);

export async function createIo(): Promise<NodeIO> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO()
    .setLogger(quiet)
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

export function sceneOf(document: Document): Scene {
  const root = document.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) throw new Error('the file has no scene');
  return scene;
}

const top = (scene: Scene, name: string): Node | undefined =>
  scene.listChildren().find((node) => node.getName() === name);

export function listLods(scene: Scene): Node[] {
  const lods: Node[] = [];
  for (let node = top(scene, lodName(0)); node; node = top(scene, lodName(lods.length))) lods.push(node);
  return lods;
}

export const colliderOf = (scene: Scene): Node | undefined => top(scene, COLLIDER);

export function countTriangles(node: Node): number {
  let triangles = 0;
  node.traverse((child) => {
    for (const primitive of child.getMesh()?.listPrimitives() ?? []) {
      const count = primitive.getIndices()?.getCount() ?? primitive.getAttribute('POSITION')?.getCount();
      triangles += (count ?? 0) / 3;
    }
  });
  return triangles;
}

/** Brings the source to metres, facing -z. */
function placeSource(scene: Scene, { scale = 1, turn = 0 }: ModelEntry): void {
  if (scale === 1 && turn === 0) return;
  const place = new Matrix4().makeRotationY((turn * Math.PI) / 180).scale(new Vector3(scale, scale, scale));
  for (const node of scene.listChildren()) {
    const matrix = new Matrix4().fromArray(node.getMatrix()).premultiply(place);
    node.setMatrix(matrix.toArray());
  }
}

/** Moves the origin to the ground under the middle of the model. */
function centreOnBase(scene: Scene): void {
  const { min, max } = getBounds(scene);
  for (const node of scene.listChildren()) {
    const [x, y, z] = node.getTranslation();
    node.setTranslation([x - (min[0] + max[0]) / 2, y - min[1], z - (min[2] + max[2]) / 2]);
  }
}

function indicesOf(primitive: Primitive): Uint32Array | undefined {
  const array = primitive.getIndices()?.getArray() as Uint8Array | Uint16Array | Uint32Array | null | undefined;
  return array ? Uint32Array.from(array) : undefined;
}

function floats(primitive: Primitive, name: string, size: number): Float32Array | undefined {
  const accessor = primitive.getAttribute(name);
  if (!accessor) return undefined;
  const out = new Float32Array(accessor.getCount() * size);
  const element: number[] = [];
  for (let i = 0; i < accessor.getCount(); i++) out.set(accessor.getElement(i, element).slice(0, size), i * size);
  return out;
}

/** A copy of `source` with at most `triangles` triangles, if `error` allows. */
function simplified(document: Document, source: Primitive, triangles: number, error: number): Primitive {
  const primitive = source.clone();
  const indices = indicesOf(source);
  const positions = floats(source, 'POSITION', 3);
  if (!positions || !indices) throw new Error('a mesh has no positions or no indices');
  if (indices.length / 3 <= triangles) return compactPrimitive(primitive);

  const vertices = positions.length / 3;
  const normals = floats(source, 'NORMAL', 3);
  const uvs = floats(source, 'TEXCOORD_0', 2);
  const attributes = new Float32Array(vertices * 5);
  for (let i = 0; i < vertices; i++) {
    if (normals) attributes.set(normals.subarray(i * 3, i * 3 + 3), i * 5);
    if (uvs) attributes.set(uvs.subarray(i * 2, i * 2 + 2), i * 5 + 3);
  }
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(
    indices,
    positions,
    3,
    attributes,
    5,
    [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT, UV_WEIGHT, UV_WEIGHT],
    null,
    triangles * 3,
    error,
    // Drops small loose parts. "Permissive" would reach lower counts, but it smears textures across UV seams.
    ['Prune'],
  );
  const buffer = document.getRoot().listBuffers()[0] ?? document.createBuffer();
  primitive.setIndices(document.createAccessor().setType('SCALAR').setArray(kept).setBuffer(buffer));
  return compactPrimitive(primitive);
}

/** Replaces the source's meshes with one node per LOD. */
async function generateLods(document: Document, scene: Scene, asset: ModelEntry): Promise<void> {
  await document.transform(flatten(), join(), weld());
  for (const node of scene.listChildren()) clearNodeTransform(node);
  const source = scene
    .listChildren()
    .flatMap((node) => node.getMesh()?.listPrimitives() ?? [])
    .filter((primitive) => primitive.getMode() === Primitive.Mode.TRIANGLES);
  const total = source.reduce((sum, primitive) => sum + (primitive.getIndices()?.getCount() ?? 0) / 3, 0);
  if (total === 0) throw new Error('the source has no triangles');

  const nodes = asset.lods.map(({ triangles, error = DEFAULT_ERROR }, level) => {
    const mesh: Mesh = document.createMesh(lodName(level));
    for (const primitive of source) {
      const share = (primitive.getIndices()?.getCount() ?? 0) / 3 / total;
      mesh.addPrimitive(simplified(document, primitive, Math.floor(triangles * share), error));
    }
    return document.createNode(lodName(level)).setMesh(mesh);
  });
  for (const node of scene.listChildren()) node.dispose();
  for (const node of nodes) scene.addChild(node);
}

/** World positions of every vertex below `node`. */
function points(node: Node): Vector3[] {
  const result: Vector3[] = [];
  node.traverse((child: Node) => {
    const matrix = new Matrix4().fromArray(child.getWorldMatrix());
    for (const primitive of child.getMesh()?.listPrimitives() ?? []) {
      const positions = floats(primitive, 'POSITION', 3) ?? new Float32Array();
      const order = indicesOf(primitive) ?? Array.from({ length: positions.length / 3 }, (_, i) => i);
      for (const i of order) result.push(new Vector3().fromArray(positions, i * 3).applyMatrix4(matrix));
    }
  });
  return result;
}

const HULL_POINTS = 48;

/** Keeps the points that stick out furthest in evenly spread directions. */
function outermost(all: Vector3[]): Vector3[] {
  const kept = new Set<Vector3>();
  for (let i = 0; i < HULL_POINTS; i++) {
    const y = 1 - (2 * i + 1) / HULL_POINTS;
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const direction = new Vector3(Math.cos(angle) * Math.sqrt(1 - y * y), y, Math.sin(angle) * Math.sqrt(1 - y * y));
    let best = all[0];
    for (const point of all) if (!best || point.dot(direction) > best.dot(direction)) best = point;
    if (best) kept.add(best);
  }
  return [...kept];
}

function addCollider(document: Document, scene: Scene, asset: ModelEntry): void {
  if (asset.collider === 'none' || colliderOf(scene)) return;
  const lods = listLods(scene);
  const first = lods[0];
  const last = lods.at(-1);
  if (!first || !last) return;

  let corners: Vector3[];
  if (asset.collider === 'mesh') {
    corners = points(last);
  } else {
    const { min, max } = getBounds(first);
    const box = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (i) =>
        new Vector3(
          (i & 1 ? max : min)[0],
          (i & 2 ? max : min)[1],
          (i & 4 ? max : min)[2],
        ),
    );
    const hull = new ConvexGeometry(asset.collider === 'box' ? box : outermost(points(first)));
    const position = hull.getAttribute('position');
    corners = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i));
  }

  const buffer = document.getRoot().listBuffers()[0] ?? document.createBuffer();
  const positions = document
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array(corners.flatMap((corner) => corner.toArray())))
    .setBuffer(buffer);
  const order = document
    .createAccessor()
    .setType('SCALAR')
    .setArray(new Uint32Array(corners.length).map((_, i) => i))
    .setBuffer(buffer);
  const primitive = document.createPrimitive().setAttribute('POSITION', positions).setIndices(order);
  scene.addChild(
    document
      .createNode(COLLIDER)
      .setMesh(document.createMesh(COLLIDER).addPrimitive(primitive))
      .setExtras({ shape: asset.collider }),
  );
}

function textureUse(slots: string[]): TextureUse {
  if (slots.some((slot) => slot.includes('normal') || slot.includes('Normal'))) return 'normal';
  if (slots.some((slot) => /baseColor|emissive|sheenColor|specularColor|diffuse/.test(slot))) return 'color';
  return 'orm';
}

async function compressTextures(document: Document, max: number, fineColor: boolean): Promise<void> {
  const textures = document.getRoot().listTextures();
  if (textures.length === 0) return;
  await Promise.all(
    textures.map(async (texture) => {
      const image = texture.getImage();
      if (!image) throw new Error(`texture ${texture.getName()} has no image`);
      const { width, height } = await sharp(image).metadata();
      const use = textureUse(listTextureSlots(texture));
      const encoded = await encodeImage(
        image,
        outputSize(width, max),
        outputSize(height, max),
        use === 'color' && fineColor ? 'fineColor' : use,
      );
      texture.setImage(encoded).setMimeType('image/ktx2').setURI('');
    }),
  );
  document.createExtension(KHRTextureBasisu).setRequired(true);
}

/** Turns a source .gltf or .glb into the finished .glb. */
export async function buildModel(asset: ModelEntry, sourceFile: string): Promise<Uint8Array> {
  const io = await createIo();
  const document = await io.read(sourceFile);
  document.setLogger(quiet);
  const scene = sceneOf(document);

  placeSource(scene, asset);
  // A script can supply its own LODs, by naming its top-level nodes LOD0, LOD1 and so on.
  if (!top(scene, lodName(0))) {
    if (asset.origin === 'base') centreOnBase(scene);
    await generateLods(document, scene, asset);
  }

  if (asset.packedOcclusion) {
    for (const material of document.getRoot().listMaterials()) {
      if (!material.getOcclusionTexture()) material.setOcclusionTexture(material.getMetallicRoughnessTexture());
    }
  }

  addCollider(document, scene, asset);
  await document.transform(dedup(), prune({ keepAttributes: asset.keepUvs ?? false }));
  await compressTextures(document, asset.textures.max, asset.fineColor ?? false);
  await document.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  document.getRoot().getAsset().generator = 'GTA Newport asset pipeline';
  return io.writeBinary(document);
}

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type BufferGeometry, type Material, Matrix3, Mesh, type Object3D, Vector3 } from 'three/webgpu';
import type { Part } from '../centre/shapes.ts';

const FILES = import.meta.glob<string>('../../../../assets/landmarks/transporter/*.glb', { query: '?url', import: 'default', eager: true });

export type PieceName = 'tower' | 'boom' | 'gondola' | 'gate' | 'west' | 'east';

export interface Model {
  /** Most detailed first. */
  levels: Part[][];
  solid: { points: Float32Array<ArrayBuffer>; index: Uint32Array<ArrayBuffer> };
}

export async function loadModel(name: PieceName): Promise<Model> {
  const url = FILES[`../../../../assets/landmarks/transporter/${name}.glb`];
  if (url === undefined) throw new Error(`There is no model for ${name}`);
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  scene.updateMatrixWorld(true);
  const levels: Part[][] = [];
  let solid: Model['solid'] | undefined;
  for (const node of scene.children) {
    const parts = partsOf(node);
    if (node.name === 'COL') {
      const [first] = parts;
      if (first) solid = { points: Float32Array.from(first.position), index: Uint32Array.from(first.index) };
    } else levels[Number(node.name.slice(3))] = parts;
  }
  if (!solid || levels.length === 0) throw new Error(`The model of ${name} has no levels or no collider`);
  return { levels, solid };
}

function partsOf(node: Object3D): Part[] {
  const parts: Part[] = [];
  const at = new Vector3();
  node.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = object.geometry as BufferGeometry;
    const turn = new Matrix3().getNormalMatrix(object.matrixWorld);
    // The file stores small whole numbers, which the node scales.
    const read = (name: 'position' | 'normal'): Float32Array => {
      if (!geometry.hasAttribute(name)) return new Float32Array();
      const from = geometry.getAttribute(name);
      const values = new Float32Array(from.count * 3);
      for (let i = 0; i < from.count; i++) {
        at.fromBufferAttribute(from, i);
        if (name === 'position') at.applyMatrix4(object.matrixWorld);
        else at.applyMatrix3(turn).normalize();
        at.toArray(values, i * 3);
      }
      return values;
    };
    const uv = new Float32Array(geometry.getAttribute('position').count * 2);
    if (geometry.hasAttribute('uv')) {
      const from = geometry.getAttribute('uv');
      // Files count v from the top of a picture, but walls are measured from the ground.
      for (let i = 0; i < from.count; i++) uv.set([from.getX(i), 1 - from.getY(i)], i * 2);
    }
    const index = geometry.getIndex();
    if (!index) throw new Error(`${node.name} has no index`);
    parts.push({ slot: (object.material as Material).name, position: read('position'), normal: read('normal'), uv, index: Uint32Array.from(index.array) });
    geometry.dispose();
  });
  return parts;
}

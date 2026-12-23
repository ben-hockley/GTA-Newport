import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type BufferGeometry, type Material, Matrix3, Mesh, Vector3 } from 'three/webgpu';
import kitUrl from '../../../assets/buildings/kit.glb?url';
import { assembleKit, faceViewer, type Kit, type KitNode, type PartMesh } from './kit.ts';

let loaded: Promise<Kit> | undefined;

/** The kit of parts. Loaded once; a failure is forgotten, so that asking again tries again. */
export function loadKit(): Promise<Kit> {
  loaded ??= load().catch((error: unknown) => {
    loaded = undefined;
    throw error;
  });
  return loaded;
}

async function load(): Promise<Kit> {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(kitUrl);
  scene.updateMatrixWorld(true);
  const nodes: KitNode[] = [];
  for (const level of scene.children) {
    for (const node of level.children) {
      const meshes: PartMesh[] = [];
      node.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const geometry = object.geometry as BufferGeometry;
        const turn = new Matrix3().getNormalMatrix(object.matrixWorld);
        const at = new Vector3();
        // The file stores small whole numbers, which could not hold the result of a transform.
        const read = (name: 'position' | 'normal'): Float32Array => {
          const from = geometry.getAttribute(name);
          const values = new Float32Array(from.count * 3);
          for (let i = 0; i < from.count; i++) {
            at.fromBufferAttribute(from, i);
            if (name === 'position') at.applyMatrix4(object.matrixWorld);
            else at.applyMatrix3(turn).normalize();
            at.toArray(values, i * 3);
          }
          return faceViewer(values);
        };
        const index = geometry.getIndex();
        if (!index) throw new Error(`${node.name} has no index`);
        meshes.push({ slot: (object.material as Material).name, position: read('position'), normal: read('normal'), index: Uint32Array.from(index.array) });
      });
      nodes.push({ name: node.name, meshes });
    }
  }
  return assembleKit(nodes);
}

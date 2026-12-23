import { fileURLToPath } from 'node:url';
import { assembleKit, faceViewer, type KitNode, type PartMesh } from '../../../src/world/buildings/kit.ts';
import { createIo, sceneOf } from '../../../tools/assets/model.ts';

/** The committed kit, read without a browser. */
async function read(): Promise<KitNode[]> {
  const io = await createIo();
  const document = await io.read(fileURLToPath(new URL('../../../assets/buildings/kit.glb', import.meta.url)));
  const nodes: KitNode[] = [];
  for (const level of sceneOf(document).listChildren()) {
    for (const node of level.listChildren()) {
      const meshes: PartMesh[] = [];
      node.traverse((child) => {
        const m = child.getWorldMatrix();
        for (const primitive of child.getMesh()?.listPrimitives() ?? []) {
          const values = (name: 'POSITION' | 'NORMAL', move: number): Float32Array => {
            const accessor = primitive.getAttribute(name);
            if (!accessor) throw new Error(`${node.getName()} has no ${name}`);
            const out = new Float32Array(accessor.getCount() * 3);
            for (let i = 0; i < accessor.getCount(); i++) {
              const [x = 0, y = 0, z = 0] = accessor.getElement(i, []);
              const at = [0, 1, 2].map((k) => (m[k] ?? 0) * x + (m[k + 4] ?? 0) * y + (m[k + 8] ?? 0) * z + (m[k + 12] ?? 0) * move);
              const length = move ? 1 : Math.hypot(...at);
              out.set(at.map((v) => v / length), i * 3);
            }
            return faceViewer(out);
          };
          const index = primitive.getIndices()?.getArray() as ArrayLike<number> | null | undefined;
          if (!index) throw new Error(`${node.getName()} has no index`);
          meshes.push({ slot: primitive.getMaterial()?.getName() ?? '', position: values('POSITION', 1), normal: values('NORMAL', 0), index });
        }
      });
      nodes.push({ name: node.getName(), meshes });
    }
  }
  return nodes;
}

export const kit = assembleKit(await read());

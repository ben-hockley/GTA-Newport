/** Reads the models of landmarks as the game does, but without a browser. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Node } from '@gltf-transform/core';
import { Matrix3, Matrix4, Vector3 } from 'three';
import type { Model } from '../../src/world/landmarks/read.ts';
import type { Part } from '../../src/world/landmarks/shapes.ts';
import { colliderOf, createIo, listLods, sceneOf } from '../assets/model.ts';

const FOLDER = 'assets/landmarks';
const io = createIo();

/** Folder and name of every model there is, such as `centre/castle`. */
export function modelNames(): Set<string> {
  if (!existsSync(FOLDER)) return new Set();
  const folders = readdirSync(FOLDER, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  return new Set(folders.flatMap(({ name }) => readdirSync(path.join(FOLDER, name)).filter((file) => file.endsWith('.glb')).map((file) => `${name}/${file.slice(0, -'.glb'.length)}`)));
}

function partsOf(node: Node): Part[] {
  const parts: Part[] = [];
  const at = new Vector3();
  node.traverse((child) => {
    const matrix = new Matrix4().fromArray(child.getWorldMatrix());
    const turn = new Matrix3().getNormalMatrix(matrix);
    for (const primitive of child.getMesh()?.listPrimitives() ?? []) {
      const [position, normal, uv, indices] = [primitive.getAttribute('POSITION'), primitive.getAttribute('NORMAL'), primitive.getAttribute('TEXCOORD_0'), primitive.getIndices()];
      if (!position || !indices) throw new Error(`${node.getName()} has no corners or no index`);
      const element: number[] = [];
      const count = position.getCount();
      const part: Part = { slot: primitive.getMaterial()?.getName() ?? '', position: new Float32Array(count * 3), normal: new Float32Array(normal ? count * 3 : 0), uv: new Float32Array(count * 2), index: Uint32Array.from({ length: indices.getCount() }, (_, i) => indices.getScalar(i)) };
      for (let i = 0; i < count; i++) {
        at.fromArray(position.getElement(i, element)).applyMatrix4(matrix).toArray(part.position, i * 3);
        if (normal) at.fromArray(normal.getElement(i, element)).applyMatrix3(turn).normalize().toArray(part.normal, i * 3);
        if (!uv) continue;
        const [u = 0, v = 0] = uv.getElement(i, element);
        // Files count v from the top of a picture, but walls are measured from the ground.
        part.uv.set([u, 1 - v], i * 2);
      }
      parts.push(part);
    }
  });
  return parts;
}

const known = new Map<string, Promise<Model>>();

export function readModelFile(model: string): Promise<Model> {
  const read = async (): Promise<Model> => {
    const scene = sceneOf(await (await io).readBinary(readFileSync(path.join(FOLDER, `${model}.glb`))));
    const [collider] = [colliderOf(scene)].flatMap((node) => (node ? partsOf(node) : []));
    if (!collider) throw new Error(`${model} has no collider`);
    return { levels: listLods(scene).map(partsOf), solid: { points: Float32Array.from(collider.position), index: Uint32Array.from(collider.index) } };
  };
  const made = known.get(model) ?? read();
  known.set(model, made);
  return made;
}

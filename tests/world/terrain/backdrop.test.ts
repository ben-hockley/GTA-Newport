import { Frustum, Matrix4, PerspectiveCamera, Vector3, WebGPUCoordinateSystem } from 'three/webgpu';
import { expect, test } from 'vitest';
import { Backdrop } from '../../../src/world/terrain/backdrop.ts';
import { FAR } from '../../../src/world/terrain/format.ts';
import { HeightField } from '../../../src/world/terrain/heights.ts';
import { terrain } from './data.ts';

const backdrop = new Backdrop(new HeightField(FAR, terrain.far));
const { geometry } = backdrop;
const index = geometry.getIndex()?.array ?? [];
const positions = geometry.getAttribute('position');
const total = index.length / 2;

function look(x: number, z: number, degrees: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 6000);
  camera.coordinateSystem = WebGPUCoordinateSystem;
  camera.updateProjectionMatrix();
  camera.position.set(x, 30, z);
  const angle = (degrees * Math.PI) / 180;
  camera.lookAt(x + Math.cos(angle), 30, z + Math.sin(angle));
  camera.updateMatrixWorld();
  return camera;
}

test('draws every distant hill in view, and leaves out most of the others', () => {
  const point = new Vector3();
  let missing = 0;
  let drawn = 0;
  const views = [0, 40, 95, 150, 178, 182, 230, 300].flatMap((angle) => [look(0, 0, angle), look(-1100, 1500, angle)]);
  for (const camera of views) {
    backdrop.update(camera);
    const { start, count } = geometry.drawRange;
    drawn += count / total / views.length;
    const seen = new Set(Array.from(index.slice(start, start + count)));
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      WebGPUCoordinateSystem,
    );
    for (let i = 0; i < total; i++) {
      const vertex = index[i] ?? 0;
      if (!seen.has(vertex) && frustum.containsPoint(point.fromBufferAttribute(positions, vertex))) missing++;
    }
  }
  expect(missing).toBe(0);
  expect(drawn).toBeLessThan(0.6);
});

test('has no slices to draw twice', () => {
  for (const angle of [0, 90, 180, 270]) {
    backdrop.update(look(0, 0, angle));
    const { start, count } = geometry.drawRange;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(total);
    expect(start + count).toBeLessThanOrEqual(index.length);
  }
});

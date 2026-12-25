/** Silhouettes of the weapons for the wheel, drawn from the models themselves. */
import { type BufferAttribute, type InterleavedBufferAttribute, Mesh, Vector3 } from 'three/webgpu';
import type { WeaponId } from '../catalogue.ts';
import { modelOf } from '../models.ts';

const WIDE = 220;
const HIGH = 110;
const INK = '#f6f4ec';

/** A fist, as there is no model of one. */
const FIST = 'M30 36c0-7 10-8 11-1 1-8 12-8 13 0 1-7 12-7 13 0 2-6 11-5 11 2v22c0 15-9 24-24 24S26 74 26 61V48c0-8 4-12 11-12h14c7 0 7 10 0 10H40v4';

export function icon(id: WeaponId): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = HIGH;
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  context.fillStyle = context.strokeStyle = INK;
  const model = modelOf(id);
  if (!model) {
    context.translate(WIDE / 2 - 54, 0);
    context.lineWidth = 5;
    context.lineJoin = context.lineCap = 'round';
    context.stroke(new Path2D(FIST));
    return canvas;
  }
  // From its right side: the barrel points to the right. Turned a little for what is thin.
  const triangles: number[] = [];
  const point = new Vector3();
  model.object.updateMatrixWorld(true);
  const back = model.object.matrixWorld.clone().invert();
  const tilt = id === 'petrol-bomb' ? 0.2 : id === 'bat' || id === 'knife' ? -0.5 : 0;
  const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
  model.object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const geometry = (child as Mesh).geometry;
    const places: BufferAttribute | InterleavedBufferAttribute = geometry.getAttribute('position');
    const count = geometry.index?.count ?? places.count;
    for (let i = 0; i < count; i++) {
      point.fromBufferAttribute(places, geometry.index?.getX(i) ?? i).applyMatrix4(child.matrixWorld).applyMatrix4(back);
      triangles.push(-point.z * cos - point.y * sin, -point.z * sin + point.y * cos);
    }
  });
  const box = { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity };
  for (let i = 0; i < triangles.length; i += 2) {
    const [x = 0, y = 0] = [triangles[i], triangles[i + 1]];
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.low = Math.min(box.low, y);
    box.high = Math.max(box.high, y);
  }
  // Small weapons are drawn larger than they are, but still look smaller than the big ones.
  const natural = 190 / Math.max(0.42, box.right - box.left);
  const scale = Math.min(natural, (WIDE - 12) / (box.right - box.left), (HIGH - 12) / (box.high - box.low));
  const x = (at: number): number => WIDE / 2 + (at - (box.left + box.right) / 2) * scale;
  const y = (at: number): number => HIGH / 2 - (at - (box.low + box.high) / 2) * scale;
  context.lineWidth = 0.8;
  context.beginPath();
  for (let i = 0; i < triangles.length; i += 6) {
    const [ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0] = triangles.slice(i, i + 6);
    // All the same way round, or they cut holes into each other.
    const flip = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0;
    context.moveTo(x(ax), y(ay));
    if (flip) context.lineTo(x(cx), y(cy));
    context.lineTo(x(bx), y(by));
    if (!flip) context.lineTo(x(cx), y(cy));
    context.closePath();
  }
  context.fill('nonzero');
  context.stroke();
  return canvas;
}

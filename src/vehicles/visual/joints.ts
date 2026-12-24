/** How doors and lids move. */
import { type Matrix4, Vector3 } from 'three/webgpu';
import type { Joint } from './catalogue.ts';

const vector = new Vector3();
const [X, Y] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0)];

/** Where a part goes on the car when it is this far open. */
export function jointMatrix(joint: Joint, open: number, right: boolean, out: Matrix4): Matrix4 {
  if (joint.kind === 'slide') {
    // Out of its hole first, then along the side.
    const side = right ? 1 : -1;
    return out.makeTranslation(side * joint.out * Math.min(1, open * 6), 0, joint.along * Math.max(0, open - 0.08) / 0.92);
  }
  const { at, axis, angle } = joint;
  out.makeRotationAxis(axis === 'x' ? X : Y, angle * open);
  vector.set(at.x, at.y, at.z).applyMatrix4(out);
  return out.setPosition(at.x - vector.x, at.y - vector.y, at.z - vector.z);
}

/** Keeps the river, and the foam on it, out of cars that are still dry inside. */
import { If, Loop, positionWorld, uniformArray, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { waterState } from './state.ts';

/** Call inside an `Fn` for the fragment. */
export function discardInsideHulls(): void {
  const { hulls, hullCount } = waterState;
  If(hullCount.greaterThan(0), () => {
    const boxes = uniformArray(hulls, 'mat4');
    Loop({ start: 0, end: hullCount, type: 'int' }, ({ i }) => {
      const inside = (boxes.element(i) as unknown as Node<'mat4'>).mul(vec4(positionWorld, 1)).xyz.abs();
      inside.x.max(inside.y).max(inside.z).lessThan(1).discard();
    });
  });
}
